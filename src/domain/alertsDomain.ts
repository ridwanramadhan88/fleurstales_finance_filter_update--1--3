/**
 * @file alertsDomain.ts
 * @description Domain layer for cross-module alerts (Orders, Stock, HR).
 * Contains only pure functions that:
 * - Classify orders into late / due soon / normal using Orders domain.
 * - Derive low-stock and expired-stock alerts using Stock domain.
 * - Aggregate system-wide alerts based on role and branch.
 *
 * No UI logic and no store mutations are allowed here.
 */

import type { BranchId, OrderTableRow, PaymentStatus } from '../types/orders'
import type { StockItem } from '../store/stockStoreTypes'
import type { UserRole } from '../store/userStore'
import { getOrderPriority } from './ordersDomain'
import { getLowStockItems, getExpiredStock } from './stockDomain'

/**
 * @description Severity buckets for alerts.
 */
export type AlertSeverity = 'critical' | 'warning' | 'info'

/**
 * @description Normalised alert kind identifiers used across modules.
 */
export type AlertKind =
  | 'order_late'
  | 'order_due_soon'
  | 'order_pending_verification'
  | 'payment_issue'
  | 'stock_low'
  | 'stock_expired'
  | 'hr_absence'
  | 'hr_birthday'

/**
 * @description Single alert item used by UI components.
 * UI should treat this as a business event and only render title/message.
 */
export interface AlertItem {
  /** Stable id for React rendering. */
  id: string
  /** Short human-readable title. */
  title: string
  /** Optional supporting message. */
  message?: string
  /** Severity bucket. */
  severity: AlertSeverity
  /** Normalised alert kind. */
  kind: AlertKind
}

/**
 * @description Buckets for time-based order alerts.
 */
export interface OrderAlertBuckets {
  /** Orders considered late (deadline passed). */
  late: OrderTableRow[]
  /** Orders considered at risk / due soon (within the next time window). */
  dueSoon: OrderTableRow[]
}

/**
 * @description Buckets for stock-based alerts.
 */
export interface StockAlertBuckets {
  /** Items where available quantity is at/below threshold. */
  lowStock: StockItem[]
  /** Items that are already expired. */
  expiredStock: StockItem[]
}

/**
 * @description Derives time-based alert buckets for a list of orders using Orders domain priority.
 * - late: getOrderPriority(order) === 'late'
 * - dueSoon: getOrderPriority(order) === 'due_soon'
 * - normal orders are ignored here.
 */
export const getOrderAlerts = (orders: OrderTableRow[]): OrderAlertBuckets => {
  const late: OrderTableRow[] = []
  const dueSoon: OrderTableRow[] = []

  orders.forEach((order) => {
    const priority = getOrderPriority(order)
    if (priority === 'late') {
      late.push(order)
    } else if (priority === 'due_soon') {
      dueSoon.push(order)
    }
  })

  return { late, dueSoon }
}

/**
 * @description Derives low-stock and expired-stock alert buckets from stock items.
 * Uses stockDomain helpers for low-stock and expiry detection.
 */
export const getStockAlerts = (items: StockItem[]): StockAlertBuckets => {
  const lowStock = getLowStockItems(items)
  const expiredStock = getExpiredStock(items)

  return {
    lowStock,
    expiredStock,
  }
}

/**
 * @description Maps payment status to alert severity for payment-related alerts.
 * Returns null when no alert should be raised for the given status.
 */
const paymentStatusToSeverity = (
  status: PaymentStatus,
): AlertSeverity | null => {
  if (status === 'unpaid') return 'warning'
  if (status === 'partial') return 'info'
  if (status === 'refund_pending') return 'warning'
  // paid and refunded are not treated as alerts.
  return null
}

/**
 * @description Builds order-related AlertItems for a specific branch and role.
 * Uses Orders domain priority and payment status rules.
 */
const buildOrderAlertItems = ({
  orders,
  branch,
  role,
}: {
  orders: OrderTableRow[]
  branch?: BranchId | 'All'
  role: UserRole
}): AlertItem[] => {
  const scoped = branch && branch !== 'All'
    ? orders.filter((order) => order.branch === branch)
    : orders

  const alerts: AlertItem[] = []

  scoped.forEach((order) => {
    const priority = getOrderPriority(order)

    // Critical: late orders for operational roles (admin / owner / employee).
    if (
      (role === 'admin' || role === 'owner' || role === 'employee') &&
      priority === 'late'
    ) {
      alerts.push({
        id: `order-late-${order.orderNumber}`,
        kind: 'order_late',
        severity: 'critical',
        title: `Order ${order.orderNumber} is late`,
        message: `${order.customerName} · ${
          order.etaLabel ?? 'ETA not set'
        }`,
      })
    }

    // Warning: orders due soon (within next 2 hours).
    if (priority === 'due_soon') {
      alerts.push({
        id: `order-due-${order.orderNumber}`,
        kind: 'order_due_soon',
        severity: 'warning',
        title: `Order ${order.orderNumber} due soon`,
        message: `${order.customerName} · ${
          order.etaLabel ?? 'ETA not set'
        }`,
      })
    }

    // Pending verification: warning for Admin / Owner / Finance.
    if (order.status === 'pending_verification') {
      if (role === 'admin' || role === 'owner' || role === 'finance') {
        alerts.push({
          id: `order-pending-${order.orderNumber}`,
          kind: 'order_pending_verification',
          severity: 'warning',
          title: `Pending verification · ${order.orderNumber}`,
          message: `${order.customerName} · waiting for confirmation/payment`,
        })
      }
    }

    // Payment issues: alerts for Finance / Admin / Owner.
    const paymentSeverity = paymentStatusToSeverity(order.paymentStatus)
    if (
      paymentSeverity &&
      (role === 'finance' || role === 'admin' || role === 'owner')
    ) {
      alerts.push({
        id: `order-payment-${order.orderNumber}`,
        kind: 'payment_issue',
        severity: paymentSeverity,
        title: `Payment issue · ${order.orderNumber}`,
        message: `${order.customerName} · Payment status: ${order.paymentStatus.replace(
          '_',
          ' ',
        )}`,
      })
    }
  })

  return alerts
}

/**
 * @description Builds stock-related AlertItems (low stock / expired) for a branch.
 * Uses Stock domain helpers for low-stock and expiry detection.
 */
const buildStockAlertItems = ({
  items,
  branch,
}: {
  items: StockItem[]
  branch?: BranchId | 'All'
}): AlertItem[] => {
  const scoped = branch && branch !== 'All'
    ? items.filter((item) => item.branch === branch)
    : items

  const { lowStock, expiredStock } = getStockAlerts(scoped)

  const alerts: AlertItem[] = []

  expiredStock.forEach((item) => {
    alerts.push({
      id: `stock-expired-${item.id}`,
      kind: 'stock_expired',
      severity: 'critical',
      title: `Expired stock · ${item.name}`,
      message: `${item.branch} · ${item.availableQty} ${item.unit} available`,
    })
  })

  lowStock.forEach((item) => {
    alerts.push({
      id: `stock-low-${item.id}`,
      kind: 'stock_low',
      severity: 'warning',
      title: `Low stock · ${item.name}`,
      message: `${item.branch} · ${item.availableQty} ${item.unit} available`,
    })
  })

  return alerts
}

/**
 * @description Static HR-focused alerts used when the user role is HR.
 * These do not depend on orders or stock and are kept here as pure data.
 */
const HR_ALERTS: AlertItem[] = [
  {
    id: 'hr-absence',
    kind: 'hr_absence',
    severity: 'warning',
    title: 'Missing check-in detected',
    message: '1 staff member has not checked in for morning shift.',
  },
  {
    id: 'hr-birthday',
    kind: 'hr_birthday',
    severity: 'info',
    title: 'Team birthday today',
    message: 'Consider a small gesture or discount for staff.',
  },
]

/**
 * @description Input context for aggregating system alerts.
 */
export interface SystemAlertsContext {
  /** All orders known to the system (raw rows). */
  orders: OrderTableRow[]
  /** All stock items known to the system. */
  stockItems: StockItem[]
  /** Optional branch filter for branch-scoped alerts. */
  branch?: BranchId | 'All'
  /** Current user role to adapt which alerts are relevant. */
  role: UserRole
}

/**
 * @description Aggregates cross-module alerts (orders + stock + HR/system)
 * into a single flat list of AlertItems.
 *
 * Rules:
 * - HR role: returns HR-specific alerts only.
 * - Other roles: combine order alerts and stock alerts using the same
 *   business rules as Orders and Stock domains.
 *
 * The function is pure and never mutates store or UI state.
 */
export const getSystemAlerts = (context: SystemAlertsContext): AlertItem[] => {
  const { orders, stockItems, branch, role } = context

  if (role === 'hr') {
    // HR sees HR-focused alerts; order/stock alerts are not surfaced here.
    return HR_ALERTS
  }

  const orderAlerts = buildOrderAlertItems({ orders, branch, role })
  const stockAlerts = buildStockAlertItems({ items: stockItems, branch })

  return [...orderAlerts, ...stockAlerts]
}