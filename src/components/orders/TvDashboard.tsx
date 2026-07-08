/**
 * @file TvDashboard.tsx
 * @description Read-only TV Dashboard for live operational monitoring on a
 * wall-mounted display (designed for a 32" screen viewed from a few meters
 * away, running throughout the working day). Desktop-only, admin/owner-only
 * entry point. Uses the same data source as the Orders table + detail view
 * (mock orders + local orders + runtime patches).
 *
 * Design goals for this board specifically (distinct from the desktop Orders
 * table, which is read up close on a laptop):
 * - Same visual language as the rest of the app (semantic tokens, StatusChip,
 *   STATUS_ICONS) instead of a separate one-off dark theme, so it doesn't
 *   feel like a different product bolted on.
 * - Respects the app's light/dark setting instead of being permanently dark —
 *   some kitchens/counters are bright, some are dim; staff should be able to
 *   pick whichever is easier to read.
 * - Low color use: status is carried by icon + label (colorless), matching
 *   the Orders table's own philosophy of "color is reserved for urgency."
 *   Only late/at-risk orders get a color, so it actually draws the eye
 *   instead of competing with three other loud colors on screen.
 * - Large type and generous spacing throughout — this is read from a few
 *   meters away, not held in a hand.
 * - Shows the assigned florist on every card — the board exists so admins
 *   and florists can both track an order at a glance, and the previous
 *   version never showed who an order was assigned to.
 *
 * Layout:
 * - Top bar: branch label, live/sync indicator, clock, theme toggle, close.
 * - "Needs attention" strip: late + at-risk orders in one place (only shown
 *   when there's something to show, so a clean queue means a clean screen).
 * - Workflow columns: Confirmed, Processing, Ready for pickup, Delivering.
 *   (Ready for pickup and Delivering are separate lanes for the two
 *   fulfillment types — a pickup order never passes through Delivering.)
 */

import type { FC } from 'react'
import { useEffect, useState } from 'react'
import { AlertTriangle, MapPin, Radio, Truck, X } from 'lucide-react'
import { useOrdersStore } from '../../store/ordersStore'
import { useOrderRuntimeStore } from '../../store/orderRuntimeStore'
import type { OrderTableRow } from '../../types/orders'
import {
  STATUS_ICONS,
  STATUS_LABELS,
  URGENCY_CHIP,
  getDisplayEtaLabel,
  getOrderUrgency,
} from './ordersTableShared'
import { StatusChip } from '../ui/chip'
import { useTheme } from '../../hooks/useTheme'
import { ThemeToggle } from '../ui/theme-toggle'

/**
 * @description Props for the TvDashboard overlay.
 */
export interface TvDashboardProps {
  /** Called when the TV Dashboard should be closed. */
  onClose: () => void
}

/**
 * @description One workflow lane's static config — status filter + heading.
 * Declared once instead of four near-identical inline blocks so adding or
 * reordering a lane is a one-line change.
 */
interface WorkflowLane {
  title: string
  statuses: OrderTableRow['status'][]
}

const WORKFLOW_LANES: WorkflowLane[] = [
  { title: 'Confirmed', statuses: ['pending_verification', 'confirmed'] },
  { title: 'Processing', statuses: ['processing'] },
  { title: 'Ready for pickup', statuses: ['ready'] },
  { title: 'Delivering', statuses: ['delivering'] },
]

const idrFormatter = new Intl.NumberFormat('id-ID')

/** @description Formats a raw IDR number as "Rp 1.234.000". */
const formatIdr = (value: number): string => `Rp ${idrFormatter.format(Math.round(value))}`

/**
 * @description TV Dashboard overlay component.
 * Read-only: no editing, only live reflection of current order data.
 */
export const TvDashboard: FC<TvDashboardProps> = ({ onClose }) => {
  const { theme, toggleTheme } = useTheme()

  const [nowLabel, setNowLabel] = useState<string>(() =>
    new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    }),
  )

  // Update the clock every 30 seconds (sufficient for a wall monitor).
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowLabel(
        new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      )
    }, 30_000)
    return () => window.clearInterval(id)
  }, [])

  const localOrders = useOrdersStore((state) => state.orders)
  const patches = useOrderRuntimeStore((state) => state.patches)

  // ordersStore is the single source of truth for Orders (seed + session).
  const baseOrders: OrderTableRow[] = localOrders

  // Apply runtime patches to derive effective orders.
  const allOrders: OrderTableRow[] = baseOrders.map((order) => {
    const patch = patches[order.orderNumber]
    return patch ? { ...order, ...patch } : order
  })

  // Filter only operationally relevant orders (exclude cancelled/failed).
  const activeOrders = allOrders.filter(
    (order) => !['cancelled', 'failed'].includes(order.status),
  )

  // Orders that need attention right now — late or due soon — surfaced in
  // one combined strip instead of two separate colored panels, so there's
  // exactly one place on screen where color means "look here."
  const attentionOrders = activeOrders.filter((order) =>
    ['late', 'dueSoon'].includes(getOrderUrgency(order)),
  )

  const renderCard = (order: OrderTableRow) => {
    const StatusIcon = STATUS_ICONS[order.status]
    const urgency = getOrderUrgency(order)
    const etaLabel = getDisplayEtaLabel(order)

    return (
      <div
        key={order.orderNumber}
        className="rounded-lg border border-border bg-card px-4 py-3 shadow-ios-sm"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="truncate text-lg font-semibold text-foreground">
            {order.customerName}
          </p>
          <StatusChip
            tone={URGENCY_CHIP[urgency].tone}
            className="shrink-0 px-2.5 py-1 text-sm"
          >
            {etaLabel ?? URGENCY_CHIP[urgency].label}
          </StatusChip>
        </div>

        <p className="mt-1 truncate text-base text-muted-foreground">
          {order.productName ?? order.orderNumber}
        </p>

        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-sm text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <StatusIcon className="h-4 w-4 shrink-0" />
            <span className="truncate">{STATUS_LABELS[order.status]}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5">
            {order.fulfillment === 'delivery' ? (
              <Truck className="h-4 w-4 shrink-0" />
            ) : (
              <MapPin className="h-4 w-4 shrink-0" />
            )}
            {order.florist ?? 'Unassigned'}
          </span>
        </div>
      </div>
    )
  }

  const renderLane = (lane: WorkflowLane) => {
    const orders = activeOrders.filter((order) =>
      lane.statuses.includes(order.status),
    )

    return (
      <div key={lane.title} className="flex flex-1 flex-col overflow-hidden">
        <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
          {lane.title}
          <span className="rounded-full bg-muted px-2 py-0.5 text-sm font-medium text-muted-foreground">
            {orders.length}
          </span>
        </h2>
        <div className="flex h-full flex-col gap-2.5 overflow-y-auto pr-1">
          {orders.length === 0 ? (
            <p className="text-base text-muted-foreground/70">
              No orders here.
            </p>
          ) : (
            orders.map(renderCard)
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-background text-foreground">
      {/* Top bar */}
      <header className="flex items-center justify-between border-b border-border bg-card px-6 py-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-sm font-semibold text-white">
            <Radio className="h-3.5 w-3.5" />
            Live
          </span>
          <p className="text-lg font-semibold tracking-tight text-foreground">
            Fleurstales · All branches
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-lg font-medium text-muted-foreground">
            {nowLabel}
          </span>
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground shadow-ios-sm ring-1 ring-border transition cursor-pointer hover:bg-accent hover:text-foreground"
            aria-label="Close TV dashboard"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Needs attention — the one place color is used to draw the eye.
          Hidden entirely when the queue is clean, so a calm shift means a
          calm screen instead of two permanently-visible colored panels. */}
      {attentionOrders.length > 0 && (
        <section className="border-b border-warning/30 bg-warning/10 px-6 py-3">
          <div className="mb-2 flex items-center gap-2 text-warning">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <p className="text-base font-semibold">
              Needs attention · {attentionOrders.length}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {attentionOrders.map((order) => (
              <div
                key={order.orderNumber}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-base text-foreground"
              >
                <span className="font-medium">{order.customerName}</span>
                <StatusChip
                  tone={URGENCY_CHIP[getOrderUrgency(order)].tone}
                  className="px-2 py-0.5 text-sm"
                >
                  {getDisplayEtaLabel(order) ??
                    URGENCY_CHIP[getOrderUrgency(order)].label}
                </StatusChip>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Workflow columns */}
      <main className="flex flex-1 gap-6 overflow-hidden px-6 py-5">
        {WORKFLOW_LANES.map(renderLane)}
      </main>

      {/* Footer summary — quick read on total order value in flight,
          without needing color or extra panels to say it. */}
      <footer className="flex items-center justify-between border-t border-border bg-card px-6 py-3 text-base text-muted-foreground">
        <span>{activeOrders.length} active orders</span>
        <span>
          {formatIdr(
            activeOrders.reduce((sum, order) => sum + order.totalIdr, 0),
          )}{' '}
          in flight
        </span>
      </footer>
    </div>
  )
}
