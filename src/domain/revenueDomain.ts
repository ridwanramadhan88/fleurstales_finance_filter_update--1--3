/**
 * @file revenueDomain.ts
 * @description Domain layer for the Owner Revenue Dashboard.
 * All aggregation logic (totals, trends, breakdowns) lives here so the UI
 * only renders numbers it is handed — following the same
 * store → domain → UI flow used by ordersDomain / stockDomain.
 *
 * Revenue is derived entirely from existing order records (no new backend
 * fields required). Orders in `cancelled` / `failed` status are excluded
 * from every revenue figure.
 *
 * Note on scope: the current order model does not capture per-item cost or
 * line-item product names, so this layer reports revenue (not profit) and
 * "top customers" (not "top products"). Both can be added once orders carry
 * line-item data.
 */

import type {
  BranchId,
  OrderSource,
  OrderStatus,
  OrderTableRow,
  PaymentStatus,
} from '../types/orders'
import { getRevenueConfidence } from './financeOrderDomain'

/** @description Order statuses excluded from every revenue calculation. */
const REVENUE_EXCLUDED_STATUSES: OrderStatus[] = ['cancelled', 'failed']

/** @description Maps Indonesian/English short month labels to a 0-based month index. */
const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  mei: 4,
  may: 4,
  jun: 5,
  jul: 6,
  agu: 7,
  ags: 7,
  aug: 7,
  sep: 8,
  okt: 9,
  oct: 9,
  nov: 10,
  des: 11,
  dec: 11,
}

/**
 * @description Parses the human-friendly `createdAtLabel` (e.g. "12 Apr 2026 · 10:15"
 * or "03 Jul 2026 · 09.10") into a real Date. Returns null if the label can't
 * be parsed, so callers can safely skip malformed rows.
 */
export const parseOrderDate = (label: string | undefined | null): Date | null => {
  if (!label) return null

  const [datePartRaw, timePartRaw] = label.split('·').map((part) => part.trim())
  if (!datePartRaw) return null

  const tokens = datePartRaw.split(/\s+/)
  if (tokens.length < 3) return null

  const [dayStr, monthStr, yearStr] = tokens
  const month = MONTH_INDEX[monthStr.toLowerCase()]
  const day = Number.parseInt(dayStr, 10)
  const year = Number.parseInt(yearStr, 10)

  if (month === undefined || Number.isNaN(day) || Number.isNaN(year)) return null

  let hour = 0
  let minute = 0

  if (timePartRaw) {
    const normalized = timePartRaw.replace('.', ':')
    const [hourStr, minuteStr] = normalized.split(':')
    hour = Number.parseInt(hourStr, 10) || 0
    minute = Number.parseInt(minuteStr, 10) || 0
  }

  return new Date(year, month, day, hour, minute)
}

/** @description Whether an order counts toward revenue figures. */
export const isRevenueEligible = (order: OrderTableRow): boolean =>
  !REVENUE_EXCLUDED_STATUSES.includes(order.status)

/**
 * @description Filters orders to a specific branch, or returns all orders
 * when branch is omitted / set to 'all'.
 */
export const filterOrdersByBranch = (
  orders: OrderTableRow[],
  branch?: BranchId | 'all',
): OrderTableRow[] => {
  if (!branch || branch === 'all') return orders
  return orders.filter((order) => order.branch === branch)
}

/**
 * @description Resolves an "anchor now" for date-window calculations.
 * Demo data is seeded around fixed dates rather than the real device clock,
 * so trends stay meaningful regardless of when the app is actually opened:
 * we anchor on the most recent parsable order date, falling back to the
 * real current time if no dates parse.
 */
export const getAnchorNow = (orders: OrderTableRow[]): Date => {
  let latest: Date | null = null
  orders.forEach((order) => {
    const parsed = parseOrderDate(order.createdAtLabel)
    if (parsed && (!latest || parsed > latest)) {
      latest = parsed
    }
  })
  return latest ?? new Date()
}

/** @description Top-line revenue summary for a given window. */
export interface RevenueSummary {
  totalRevenueIdr: number
  orderCount: number
  averageOrderValueIdr: number
  /** Percent change vs. the immediately preceding window of equal length. Null if no prior data. */
  growthPercent: number | null
}

/**
 * @description Computes total revenue, order count, average order value, and
 * growth vs. the previous period of equal length.
 */
export const getRevenueSummary = (
  orders: OrderTableRow[],
  options?: { branch?: BranchId | 'all'; windowDays?: number },
): RevenueSummary => {
  const windowDays = options?.windowDays ?? 30
  const scoped = filterOrdersByBranch(orders, options?.branch).filter(isRevenueEligible)
  const anchorNow = getAnchorNow(orders)

  const cutoff = new Date(anchorNow)
  cutoff.setDate(cutoff.getDate() - windowDays)
  const prevCutoff = new Date(cutoff)
  prevCutoff.setDate(prevCutoff.getDate() - windowDays)

  let totalRevenueIdr = 0
  let orderCount = 0
  let previousTotal = 0

  scoped.forEach((order) => {
    const date = parseOrderDate(order.createdAtLabel)
    if (!date) return
    if (date > cutoff && date <= anchorNow) {
      totalRevenueIdr += order.totalIdr
      orderCount += 1
    } else if (date > prevCutoff && date <= cutoff) {
      previousTotal += order.totalIdr
    }
  })

  const averageOrderValueIdr = orderCount > 0 ? Math.round(totalRevenueIdr / orderCount) : 0
  const growthPercent =
    previousTotal > 0 ? ((totalRevenueIdr - previousTotal) / previousTotal) * 100 : null

  return { totalRevenueIdr, orderCount, averageOrderValueIdr, growthPercent }
}

/**
 * @description Split of revenue between "confirmed" (Finance has verified
 * the order) and "pending" (not yet verified — could still change or be
 * reversed). Cancelled/failed orders are excluded from both, same as every
 * other revenue figure.
 */
export interface ConfirmedVsPendingRevenue {
  confirmedRevenueIdr: number
  confirmedOrderCount: number
  pendingRevenueIdr: number
  pendingOrderCount: number
}

/**
 * @description Computes confirmed vs pending revenue for a set of orders.
 * "Confirmed" means Finance has verified the order (order.financeVerified);
 * everything else — regardless of payment or fulfillment status — is
 * "pending" until Finance reviews it.
 */
export const getConfirmedVsPendingRevenue = (
  orders: OrderTableRow[],
  options?: { branch?: BranchId | 'all' },
): ConfirmedVsPendingRevenue => {
  const scoped = filterOrdersByBranch(orders, options?.branch).filter(isRevenueEligible)

  let confirmedRevenueIdr = 0
  let confirmedOrderCount = 0
  let pendingRevenueIdr = 0
  let pendingOrderCount = 0

  scoped.forEach((order) => {
    if (getRevenueConfidence(order) === 'confirmed') {
      confirmedRevenueIdr += order.totalIdr
      confirmedOrderCount += 1
    } else {
      pendingRevenueIdr += order.totalIdr
      pendingOrderCount += 1
    }
  })

  return {
    confirmedRevenueIdr,
    confirmedOrderCount,
    pendingRevenueIdr,
    pendingOrderCount,
  }
}

/** @description Revenue attributed to a single branch. */
export interface BranchRevenue {
  branch: BranchId
  totalIdr: number
  orderCount: number
}

/** @description Revenue grouped by branch, across all time in the given order set. */
export const getRevenueByBranch = (orders: OrderTableRow[]): BranchRevenue[] => {
  const totals = new Map<BranchId, { totalIdr: number; orderCount: number }>()

  orders.filter(isRevenueEligible).forEach((order) => {
    const entry = totals.get(order.branch) ?? { totalIdr: 0, orderCount: 0 }
    entry.totalIdr += order.totalIdr
    entry.orderCount += 1
    totals.set(order.branch, entry)
  })

  return Array.from(totals.entries()).map(([branch, value]) => ({ branch, ...value }))
}

/** @description A single point on the revenue trend chart. */
export interface RevenueTrendPoint {
  label: string
  totalIdr: number
  orderCount: number
}

/**
 * @description Builds a daily revenue trend for the trailing `days` window
 * (anchored on the most recent order date, see getAnchorNow).
 */
export const getRevenueTrend = (
  orders: OrderTableRow[],
  options?: { branch?: BranchId | 'all'; days?: number },
): RevenueTrendPoint[] => {
  const days = options?.days ?? 14
  const scoped = filterOrdersByBranch(orders, options?.branch).filter(isRevenueEligible)
  const anchorNow = getAnchorNow(orders)
  const anchorMidnight = new Date(anchorNow)
  anchorMidnight.setHours(0, 0, 0, 0)

  const buckets: RevenueTrendPoint[] = []
  for (let i = days - 1; i >= 0; i -= 1) {
    const day = new Date(anchorMidnight)
    day.setDate(day.getDate() - i)
    buckets.push({
      label: day.toLocaleDateString('en-US', { day: '2-digit', month: 'short' }),
      totalIdr: 0,
      orderCount: 0,
    })
  }

  scoped.forEach((order) => {
    const date = parseOrderDate(order.createdAtLabel)
    if (!date) return
    const dayMidnight = new Date(date)
    dayMidnight.setHours(0, 0, 0, 0)
    const diffDays = Math.round((anchorMidnight.getTime() - dayMidnight.getTime()) / 86_400_000)
    if (diffDays < 0 || diffDays >= days) return
    const bucketIndex = days - 1 - diffDays
    buckets[bucketIndex].totalIdr += order.totalIdr
    buckets[bucketIndex].orderCount += 1
  })

  return buckets
}

/** @description Revenue attributed to a single customer. */
export interface CustomerRevenueEntry {
  customerName: string
  totalIdr: number
  orderCount: number
}

/**
 * @description Ranks customers by total revenue (descending), capped at `limit`.
 */
export const getTopCustomers = (
  orders: OrderTableRow[],
  limit = 5,
): CustomerRevenueEntry[] => {
  const totals = new Map<string, { totalIdr: number; orderCount: number }>()

  orders.filter(isRevenueEligible).forEach((order) => {
    const entry = totals.get(order.customerName) ?? { totalIdr: 0, orderCount: 0 }
    entry.totalIdr += order.totalIdr
    entry.orderCount += 1
    totals.set(order.customerName, entry)
  })

  return Array.from(totals.entries())
    .map(([customerName, value]) => ({ customerName, ...value }))
    .sort((a, b) => b.totalIdr - a.totalIdr)
    .slice(0, limit)
}

/** @description Revenue grouped by payment status. */
export interface PaymentStatusBreakdownEntry {
  status: PaymentStatus
  totalIdr: number
  count: number
}

/** @description Groups revenue and order counts by payment status. */
export const getPaymentStatusBreakdown = (
  orders: OrderTableRow[],
): PaymentStatusBreakdownEntry[] => {
  const totals = new Map<PaymentStatus, { totalIdr: number; count: number }>()

  orders.filter(isRevenueEligible).forEach((order) => {
    const entry = totals.get(order.paymentStatus) ?? { totalIdr: 0, count: 0 }
    entry.totalIdr += order.totalIdr
    entry.count += 1
    totals.set(order.paymentStatus, entry)
  })

  return Array.from(totals.entries()).map(([status, value]) => ({ status, ...value }))
}

/** @description Today-vs-yesterday summary used by the main Dashboard overview cards. */
export interface TodaySummary {
  ordersToday: number
  ordersYesterday: number
  ordersDeltaVsYesterday: number
  revenueTodayIdr: number
  revenueYesterdayIdr: number
  revenueGrowthPercent: number | null
}

/**
 * @description Computes "today" vs "yesterday" order count and revenue,
 * anchored on the most recent order date (see getAnchorNow) so the demo
 * stays meaningful regardless of the real device clock.
 */
export const getTodaySummary = (
  orders: OrderTableRow[],
  options?: { branch?: BranchId | 'all' },
): TodaySummary => {
  const scoped = filterOrdersByBranch(orders, options?.branch)
  const anchorNow = getAnchorNow(orders)

  const todayStart = new Date(anchorNow)
  todayStart.setHours(0, 0, 0, 0)
  const todayEnd = new Date(todayStart)
  todayEnd.setDate(todayEnd.getDate() + 1)
  const yesterdayStart = new Date(todayStart)
  yesterdayStart.setDate(yesterdayStart.getDate() - 1)

  let ordersToday = 0
  let ordersYesterday = 0
  let revenueTodayIdr = 0
  let revenueYesterdayIdr = 0

  scoped.forEach((order) => {
    const date = parseOrderDate(order.createdAtLabel)
    if (!date) return

    const inToday = date >= todayStart && date < todayEnd
    const inYesterday = date >= yesterdayStart && date < todayStart

    if (inToday) {
      ordersToday += 1
      if (isRevenueEligible(order)) revenueTodayIdr += order.totalIdr
    } else if (inYesterday) {
      ordersYesterday += 1
      if (isRevenueEligible(order)) revenueYesterdayIdr += order.totalIdr
    }
  })

  const revenueGrowthPercent =
    revenueYesterdayIdr > 0
      ? ((revenueTodayIdr - revenueYesterdayIdr) / revenueYesterdayIdr) * 100
      : null

  return {
    ordersToday,
    ordersYesterday,
    ordersDeltaVsYesterday: ordersToday - ordersYesterday,
    revenueTodayIdr,
    revenueYesterdayIdr,
    revenueGrowthPercent,
  }
}

/** @description Revenue grouped by intake source (WhatsApp, walk-in, customer app). */
export interface SourceBreakdownEntry {
  source: OrderSource
  totalIdr: number
  count: number
}

/** @description Groups revenue and order counts by intake source. */
export const getSourceBreakdown = (orders: OrderTableRow[]): SourceBreakdownEntry[] => {
  const totals = new Map<OrderSource, { totalIdr: number; count: number }>()

  orders.filter(isRevenueEligible).forEach((order) => {
    const entry = totals.get(order.source) ?? { totalIdr: 0, count: 0 }
    entry.totalIdr += order.totalIdr
    entry.count += 1
    totals.set(order.source, entry)
  })

  return Array.from(totals.entries()).map(([source, value]) => ({ source, ...value }))
}
