/**
 * @file ordersDomain.ts
 * @description Domain layer for Orders.
 * Contains all business logic and derivations built on top of raw orders:
 * - Lifecycle bucketing (active / delivery / completed / exception).
 * - Priority / urgency (late / due soon / normal).
 * - Grouping and filtering helpers.
 *
 * UI must consume domain helpers instead of re-implementing business logic.
 * Data always flows: ordersStore (data) → ordersDomain (logic) → UI.
 */

import type {
  BranchId,
  OrderSource,
  OrderStatus,
  OrderTableRow,
  PaymentStatus,
} from '../types/orders'
import type { Priority } from './shared/priority'

/**
 * @description Derived urgency buckets for operational prioritisation in legacy logic.
 * Retained for backwards-compatibility with existing modules.
 */
export type OrderUrgency = 'late' | 'dueSoon' | 'onTrack' | 'unscheduled'

/**
 * @description High-level lifecycle buckets for orders.
 */
export type OrderLifecycleBucket = 'active' | 'completed' | 'exception'

/**
 * @description High-level status groups used by the new architecture.
 * Mirrors the provided specification:
 * - active:   pending_verification, confirmed, processing
 * - delivery: ready, delivering
 * - completed: delivered, picked_up
 * - exception: cancelled, failed
 */
export type OrderStatusGroup = 'active' | 'delivery' | 'completed' | 'exception'

/**
 * @description Parameters for generic order filtering.
 */
export interface OrderFilterParams {
  /** Optional branch filter. */
  branch?: BranchId
  /** Optional set of included statuses. */
  statuses?: OrderStatus[]
  /** Optional payment filter. */
  paymentStatuses?: PaymentStatus[]
  /** Optional set of included sources. */
  sources?: OrderSource[]
  /** Optional free-text search on number + customer name. */
  searchQuery?: string
}

/**
 * @description Returns a lifecycle bucket for a single order (legacy grouping).
 */
export const getLifecycleBucketForOrder = (
  order: OrderTableRow,
): OrderLifecycleBucket => {
  if (order.status === 'delivered') return 'completed'
  if (order.status === 'cancelled' || order.status === 'failed')
    return 'exception'
  return 'active'
}

/**
 * @description Lightweight heuristic to derive urgency for an order (legacy).
 * This is intentionally simple for the demo: it prefers explicit "late" hints
 * in the ETA label, then falls back to status.
 */
export const getOrderUrgency = (order: OrderTableRow): OrderUrgency => {
  // Cancelled / failed orders are not actively tracked.
  if (order.status === 'cancelled' || order.status === 'failed') {
    return 'unscheduled'
  }

  // Resolved statuses are done regardless of what the ETA clock says — a
  // passed ETA no longer signals a problem once staff has already acted.
  if (
    order.status === 'ready' ||
    order.status === 'delivered' ||
    order.status === 'picked_up'
  ) {
    return 'onTrack'
  }

  if (order.etaLabel) {
    const lower = order.etaLabel.toLowerCase()
    if (
      lower.includes('late') ||
      lower.includes('telat') ||
      lower.includes('terlambat')
    ) {
      return 'late'
    }
  }

  if (!order.etaLabel) {
    return 'unscheduled'
  }

  // Delivering orders are treated as due soon; others default to on track.
  if (order.status === 'delivering') {
    return 'dueSoon'
  }

  return 'onTrack'
}

/**
 * @description Groups orders by lifecycle bucket (legacy buckets).
 */
export const splitOrdersByLifecycle = (orders: OrderTableRow[]): {
  active: OrderTableRow[]
  completed: OrderTableRow[]
  exceptions: OrderTableRow[]
} => {
  const active: OrderTableRow[] = []
  const completed: OrderTableRow[] = []
  const exceptions: OrderTableRow[] = []

  orders.forEach((order) => {
    const bucket = getLifecycleBucketForOrder(order)
    if (bucket === 'active') active.push(order)
    else if (bucket === 'completed') completed.push(order)
    else exceptions.push(order)
  })

  return { active, completed, exceptions }
}

/**
 * @description Groups orders by exact status.
 */
export const groupOrdersByStatus = (
  orders: OrderTableRow[],
): Record<OrderStatus, OrderTableRow[]> => {
  const result: Record<OrderStatus, OrderTableRow[]> = {
    pending_verification: [],
    confirmed: [],
    processing: [],
    ready: [],
    delivering: [],
    delivered: [],
    picked_up: [],
    cancelled: [],
    failed: [],
  }

  orders.forEach((order) => {
    result[order.status].push(order)
  })

  return result
}

/**
 * @description Filters orders according to the provided business rules.
 */
export const filterOrders = (
  orders: OrderTableRow[],
  params: OrderFilterParams,
): OrderTableRow[] => {
  const { branch, statuses, paymentStatuses, sources, searchQuery } = params

  const query = searchQuery?.trim().toLowerCase() ?? ''

  return orders.filter((order) => {
    if (branch && order.branch !== branch) return false

    if (statuses && statuses.length > 0 && !statuses.includes(order.status)) {
      return false
    }

    if (
      paymentStatuses &&
      paymentStatuses.length > 0 &&
      !paymentStatuses.includes(order.paymentStatus)
    ) {
      return false
    }

    if (sources && sources.length > 0 && !sources.includes(order.source)) {
      return false
    }

    if (!query) return true

    const haystack = `${order.orderNumber} ${order.customerName}`
      .toLowerCase()
      .trim()

    return haystack.includes(query)
  })
}

/**
 * @description Returns the most frequently used branch in a set of orders.
 */
export const getMostUsedBranchFromOrders = (
  orders: OrderTableRow[],
): BranchId | null => {
  const counters: Record<BranchId, number> = {
    Kedamaian: 0,
    Pahoman: 0,
  }

  orders.forEach((order) => {
    counters[order.branch] += 1
  })

  if (counters.Kedamaian === 0 && counters.Pahoman === 0) return null
  if (counters.Kedamaian >= counters.Pahoman) return 'Kedamaian'
  return 'Pahoman'
}

/**
 * @description Aggregated revenue metrics from a set of orders.
 */
export const getRevenueSummaryFromOrders = (
  orders: OrderTableRow[],
): {
  totalRevenue: number
  orderCount: number
  averageOrderValue: number | null
} => {
  const orderCount = orders.length
  const totalRevenue = orders.reduce((sum, order) => sum + order.totalIdr, 0)
  const averageOrderValue =
    orderCount > 0 ? Math.round(totalRevenue / orderCount) : null

  return {
    totalRevenue,
    orderCount,
    averageOrderValue,
  }
}

/**
 * @description Internal helper to derive a Date from an ETA-like label.
 * Interprets the first "HH:MM" pattern in the label as a time today.
 */
const getEtaDateFromLabel = (etaLabel?: string | null): Date | null => {
  if (!etaLabel) return null

  const match = etaLabel.match(/(\d{1,2}):(\d{2})/)
  if (!match) return null

  const hours = Number(match[1])
  const minutes = Number(match[2])

  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    return null
  }

  const eta = new Date()
  eta.setHours(hours, minutes, 0, 0)
  return eta
}

/**
 * @description Returns the high-level status group for an order.
 * Specification:
 * - active:   pending_verification, confirmed, processing
 * - delivery: ready, delivering
 * - completed: delivered, picked_up
 * - exception: cancelled, failed
 *
 * Unknown statuses default to "exception" to avoid hiding edge cases.
 */
export const getOrderStatusGroup = (
  order: OrderTableRow,
): OrderStatusGroup => {
  const status = order.status

  if (
    status === 'pending_verification' ||
    status === 'confirmed' ||
    status === 'processing'
  ) {
    return 'active'
  }

  if (status === 'delivering' || status === 'ready') {
    return 'delivery'
  }

  if (status === 'delivered' || status === 'picked_up') {
    return 'completed'
  }

  // Cancelled, failed, and any unexpected statuses are treated as exceptions.
  return 'exception'
}

/**
 * @description Returns the priority for an order based on time:
 * - late: ETA is in the past.
 * - due_soon: ETA is within the next 2 hours.
 * - normal: no ETA, further in the future, or the order has already reached
 *   a resolved state (ready / delivering-complete / delivered / picked_up /
 *   cancelled / failed) where a passed ETA no longer signals a problem.
 *
 * This function is pure and does not mutate any state.
 */
export const getOrderPriority = (order: OrderTableRow): Priority => {
  // Once an order is ready, delivered, picked up, cancelled, or failed, the
  // clock stops mattering: staff already acted (or the order was voided), so
  // a passed ETA shouldn't keep surfacing it as "late".
  if (
    order.status === 'ready' ||
    order.status === 'delivered' ||
    order.status === 'picked_up' ||
    order.status === 'cancelled' ||
    order.status === 'failed'
  ) {
    return 'normal'
  }

  const eta = getEtaDateFromLabel(order.etaLabel ?? null)
  if (!eta) {
    return 'normal'
  }

  const now = new Date()
  const diffMs = eta.getTime() - now.getTime()

  if (diffMs < 0) {
    return 'late'
  }

  const twoHoursMs = 2 * 60 * 60 * 1000
  if (diffMs <= twoHoursMs) {
    return 'due_soon'
  }

  return 'normal'
}

/**
 * @description Returns all orders belonging to the "active" group.
 * Uses getOrderStatusGroup so rules stay centralized.
 */
export const getActiveOrders = (orders: OrderTableRow[]): OrderTableRow[] =>
  orders.filter((order) => getOrderStatusGroup(order) === 'active')

/**
 * @description Returns all orders belonging to the "delivery" group.
 */
export const getDeliveryOrders = (orders: OrderTableRow[]): OrderTableRow[] =>
  orders.filter((order) => getOrderStatusGroup(order) === 'delivery')

/**
 * @description Returns all orders belonging to the "completed" group.
 */
export const getCompletedOrders = (orders: OrderTableRow[]): OrderTableRow[] =>
  orders.filter((order) => getOrderStatusGroup(order) === 'completed')

/**
 * @description Returns all orders belonging to the "exception" group.
 */
export const getExceptionOrders = (orders: OrderTableRow[]): OrderTableRow[] =>
  orders.filter((order) => getOrderStatusGroup(order) === 'exception')