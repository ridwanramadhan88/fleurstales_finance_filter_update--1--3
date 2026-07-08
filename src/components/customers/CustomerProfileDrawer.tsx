/**
 * @file CustomerProfileDrawer.tsx
 * @description Detailed CRM drawer for a single customer profile.
 * All behavioural meaning (segment, activity, value) is derived in
 * customerDomain. This component only displays domain outputs and
 * raw order history.
 */

import type { FC } from 'react'
import {
  Ticket,
  X,
  Wallet,
  ShoppingBag,
  TrendingUp,
  MapPin,
} from 'lucide-react'
import type { CustomerProfile } from '../../store/customerStoreTypes'
import type { CustomerMetrics } from '../../domain/customerDomain'
import { getCustomerValueScore } from '../../domain/customerDomain'
import type { OrderTableRow, OrderStatus } from '../../types/orders'
import { StatusChip, type ChipTone } from '../ui/chip'

/**
 * @description Props for the CustomerProfileDrawer component.
 */
export interface CustomerProfileDrawerProps {
  /** Raw customer profile. */
  customer: CustomerProfile
  /** Domain metrics for this customer. */
  metrics: CustomerMetrics
  /** Orders linked to this customer (pre-joined in parent). */
  orders: OrderTableRow[]
  /** Called when drawer should close. */
  onClose: () => void
  /** Called when staff wants to assign a promo to this customer. */
  onAssignPromo: () => void
}

/** Tone + label per order status, for the order history list. */
const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: ChipTone }> = {
  pending_verification: { label: 'Pending', tone: 'neutral' },
  confirmed: { label: 'Confirmed', tone: 'info' },
  processing: { label: 'Processing', tone: 'primary' },
  ready: { label: 'Ready', tone: 'success' },
  delivering: { label: 'Delivering', tone: 'info' },
  delivered: { label: 'Delivered', tone: 'success' },
  picked_up: { label: 'Picked up', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'destructive' },
  failed: { label: 'Failed', tone: 'destructive' },
}

/** Segment badge tone, matching the tint already used for VIP/etc. elsewhere. */
const SEGMENT_META = {
  vip: { label: 'VIP customer', tone: 'warning' as ChipTone },
  regular: { label: 'Regular customer', tone: 'neutral' as ChipTone },
  new: { label: 'New customer', tone: 'info' as ChipTone },
}

/**
 * @description Customer profile drawer showing metrics and order history.
 */
export const CustomerProfileDrawer: FC<CustomerProfileDrawerProps> = ({
  customer,
  metrics,
  orders,
  onClose,
  onAssignPromo,
}) => {
  const valueScore = getCustomerValueScore(metrics)

  const formatter = new Intl.NumberFormat('id-ID')

  const segment = SEGMENT_META[metrics.segment]

  const initial = customer.name.trim().charAt(0).toUpperCase() || '?'

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/32 backdrop-blur-[2px] sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Customer ${customer.name} profile`}
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up relative flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-[24px] bg-card p-4 text-foreground/90 shadow-ios-lg ring-1 ring-border/70 sm:max-h-[80vh] sm:rounded-3xl sm:p-5"
      >
        {/* Header: avatar + identity on the left, activity/close on the
            right — mirrors the customer list row treatment (initial avatar)
            so this reads as the same customer, not a disconnected panel. */}
        <header className="mb-3 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary ring-1 ring-primary/15">
              {initial}
            </span>
            <div className="min-w-0 space-y-1.5">
              <p className="text-2xs font-semibold text-muted-foreground/70">
                Customer
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                  {customer.name}
                </h2>
                <StatusChip tone={segment.tone} showDot={false} className="px-2 py-0.5 text-2xs">
                  {segment.label}
                </StatusChip>
              </div>
              <p className="text-sm text-muted-foreground">
                {customer.phone}
                {customer.email ? ` · ${customer.email}` : ''}
              </p>
              <p className="text-xs text-muted-foreground/70">
                Value score {valueScore}/100
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-border transition hover:bg-muted hover:text-foreground/90"
            aria-label="Close customer profile"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Scrollable body: stats, notes, order history. Kept as one scroll
            region (min-h-0 so it actually shrinks within the flex column)
            rather than three separately-scrolling boxes, and the footer
            lives outside it entirely so it can never overlap content. */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-0.5 pb-1 pt-0.5">
          <section className="grid grid-cols-2 gap-3 rounded-lg bg-card px-3 py-3 ring-1 ring-border/70">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Wallet className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-2xs font-semibold text-muted-foreground/70">
                  Lifetime spend
                </p>
                <p className="text-sm font-semibold text-foreground">
                  Rp {formatter.format(metrics.lifetimeSpend)}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <ShoppingBag className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-2xs font-semibold text-muted-foreground/70">
                  Orders
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {metrics.orderCount}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <TrendingUp className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-2xs font-semibold text-muted-foreground/70">
                  Avg order value
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {metrics.averageOrderValue != null
                    ? `Rp ${formatter.format(metrics.averageOrderValue)}`
                    : '—'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-2xs font-semibold text-muted-foreground/70">
                  Preferred branch
                </p>
                <p className="truncate text-sm font-semibold text-foreground">
                  {metrics.mostUsedBranch ?? customer.preferredBranch ?? '—'}
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-1.5 rounded-lg bg-muted px-3 py-2.5">
            <p className="text-2xs font-semibold text-muted-foreground/70">
              Notes & tags
            </p>
            <div className="space-y-1.5">
              {customer.tags && customer.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {customer.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center rounded-full bg-card px-2.5 py-1 text-2xs font-medium text-foreground/90 ring-1 ring-border/70"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              <p className="text-sm text-foreground/90">
                {customer.notes ?? 'No internal notes yet.'}
              </p>
            </div>
          </section>

          <section className="space-y-1.5 rounded-lg bg-muted px-3 py-2.5">
            <p className="text-2xs font-semibold text-muted-foreground/70">
              Order history
            </p>
            {orders.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No orders linked to this customer yet.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {orders.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status]
                  return (
                    <li
                      key={order.orderNumber}
                      className="flex items-center justify-between gap-2 rounded-lg bg-card px-3 py-2 ring-1 ring-border/70"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {order.orderNumber}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {order.createdAtLabel} · {order.branch}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <p className="text-sm font-semibold text-foreground">
                          Rp {formatter.format(order.totalIdr)}
                        </p>
                        <StatusChip tone={statusMeta.tone} className="px-2 py-0.5 text-2xs">
                          {statusMeta.label}
                        </StatusChip>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Actions: outside the scrollable body so it always sits below all
            content as a fixed dialog footer, never overlapping the last
            scrolled row. */}
        <footer className="shrink-0 isolate -mx-4 -mb-4 mt-2 flex flex-row flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-4 py-3 shadow-[0_-1px_0_rgba(0,0,0,0.02)] sm:-mx-5 sm:-mb-5 sm:rounded-b-3xl sm:px-5">
          <div className="flex items-center gap-2" />
          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full px-4 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground sm:min-h-10 sm:text-xs"
            >
              Close
            </button>
            <button
              type="button"
              onClick={onAssignPromo}
              className="tap-scale inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-6 text-sm font-medium text-white shadow-ios-sm hover:bg-primary/90 sm:min-h-10 sm:text-xs"
            >
              <Ticket className="h-3.5 w-3.5" />
              Assign promo
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}

export default CustomerProfileDrawer
