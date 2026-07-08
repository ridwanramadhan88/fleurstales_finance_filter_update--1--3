/**
 * @file LiveOperationsStrip.tsx
 * @description Compact real-time order flow strip for the Home dashboard.
 * Shows counts of active, processing, delivering, and completed-today orders
 * using the same runtime order data as OrdersTableView and TvDashboard.
 */

import type { FC } from 'react'
import { Activity, CheckCircle2, Loader2, Truck } from 'lucide-react'
import type { BranchFilter, OrderStatus } from '../../types/orders'
import { useBranchOrders } from '../../hooks/useBranchOrders'

/**
 * @description Props for the LiveOperationsStrip component.
 */
export interface LiveOperationsStripProps {
  /** Active branch context for order counts. */
  activeBranch: BranchFilter
}

/**
 * @description Attempts to parse the createdAt label into a Date for "today" checks.
 * Expects formats like "12 Apr 2026 · 10:15". Returns null if parsing fails.
 */
const parseCreatedAtToDate = (label: string): Date | null => {
  const [datePart] = label.split('·')
  const trimmed = datePart.trim()
  if (!trimmed) return null
  const parsed = new Date(trimmed)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/**
 * @description Fast helper to check if a date is today.
 */
const isToday = (date: Date): boolean => {
  const now = new Date()
  return (
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear()
  )
}

/**
 * @description Live operations strip summarizing order flow for today.
 */
export const LiveOperationsStrip: FC<LiveOperationsStripProps> = ({
  activeBranch,
}) => {
  const orders = useBranchOrders(activeBranch)

  const activeStatuses: OrderStatus[] = [
    'pending_verification',
    'confirmed',
    'processing',
    'delivering',
  ]

  const activeOrders = orders.filter((order) =>
    activeStatuses.includes(order.status),
  )
  const processingOrders = orders.filter(
    (order) => order.status === 'processing',
  )
  const deliveringOrders = orders.filter(
    (order) => order.status === 'delivering',
  )
  const completedTodayOrders = orders.filter((order) => {
    if (order.status !== 'delivered') return false
    const date = parseCreatedAtToDate(order.createdAtLabel)
    return date ? isToday(date) : false
  })

  return (
    <section
      aria-label="Live operations flow"
      className="rounded-lg bg-card px-3 py-3 shadow-ios-sm ring-1 ring-border/60 sm:px-4"
    >
      <header className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-white">
            <Activity className="h-3.5 w-3.5" />
          </span>
          <div>
            <h2 className="text-xs font-semibold text-muted-foreground">
              Live operations · Today
            </h2>
            <p className="text-xs text-muted-foreground">
              Real-time flow for {activeBranch === 'All' ? 'all branches' : activeBranch}. Counts update with every change.
            </p>
          </div>
        </div>
      </header>

      <div className="grid gap-2 sm:grid-cols-4">
        <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-2">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-white">
              <Activity className="h-3.5 w-3.5" />
            </span>
            <div>
              <p className="text-xs font-medium text-foreground/90">
                Active
              </p>
              <p className="text-2xs text-muted-foreground">
                Pending, confirmed, in motion
              </p>
            </div>
          </div>
          <span className="text-sm font-semibold text-foreground">
            {activeOrders.length}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-info/10 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-info text-white">
              <Loader2 className="h-3.5 w-3.5" />
            </span>
            <div>
              <p className="text-xs font-medium text-info">
                Processing
              </p>
              <p className="text-2xs text-info">
                In production at florist table
              </p>
            </div>
          </div>
          <span className="text-sm font-semibold text-info">
            {processingOrders.length}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-chart-5/10 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-chart-5 text-white">
              <Truck className="h-3.5 w-3.5" />
            </span>
            <div>
              <p className="text-xs font-medium text-chart-5">
                Delivering
              </p>
              <p className="text-2xs text-chart-5">
                Out for delivery
              </p>
            </div>
          </div>
          <span className="text-sm font-semibold text-chart-5">
            {deliveringOrders.length}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-success/10 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-success text-white">
              <CheckCircle2 className="h-3.5 w-3.5" />
            </span>
            <div>
              <p className="text-xs font-medium text-success">
                Completed today
              </p>
              <p className="text-2xs text-success">
                Delivered orders with today&apos;s date
              </p>
            </div>
          </div>
          <span className="text-sm font-semibold text-success">
            {completedTodayOrders.length}
          </span>
        </div>
      </div>
    </section>
  )
}

export default LiveOperationsStrip
