/**
 * @file PriorityActionsPanel.tsx
 * @description High-priority operational actions section for the Home dashboard.
 * Surfaces late orders, orders due soon, pending verification orders, and low
 * stock alerts. All alert classification is delegated to alertsDomain so this
 * component remains a pure consumer.
 */

import type { FC, ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { AlertTriangle, Clock, PackageOpen, Timer } from 'lucide-react'
import { useOrdersStore } from '../../store/ordersStore'
import { useStockStore } from '../../store/stockStore'
import type { BranchFilter } from '../../types/orders'
import type { UserRole } from '../../store/userStore'
import {
  getSystemAlerts,
  type AlertItem,
} from '../../domain/alertsDomain'
import { eventBus } from '../../core/events/eventBus'

/**
 * @description Props for the PriorityActionsPanel component.
 */
export interface PriorityActionsPanelProps {
  /** Active branch context to scope branch-specific counts. */
  activeBranch: BranchFilter
  /** Current user role to adapt which actions are shown. */
  role: UserRole
  /** Optional handler to jump to Orders view. */
  onGoToOrders?: () => void
  /** Optional handler to jump to Stock view. */
  onGoToStock?: () => void
}

/**
 * @description Tone tokens for a single priority tile, mapped to the app's semantic color system.
 */
type Tone = 'destructive' | 'warning' | 'info' | 'success' | 'neutral'

const toneStyles: Record<
  Tone,
  {
    chip: string
    icon: string
    iconEmpty: string
    ring: string
    text: string
    title: string
    sub: string
    action: string
  }
> = {
  destructive: {
    chip: 'bg-destructive/[0.07]',
    icon: 'bg-destructive/10 text-destructive',
    iconEmpty: 'bg-muted text-muted-foreground',
    ring: 'ring-destructive/10',
    text: 'text-muted-foreground',
    title: 'text-foreground',
    sub: 'text-muted-foreground',
    action: 'bg-card text-foreground ring-1 ring-border hover:bg-accent',
  },
  warning: {
    chip: 'bg-warning/[0.09]',
    icon: 'bg-warning/15 text-warning',
    iconEmpty: 'bg-muted text-muted-foreground',
    ring: 'ring-warning/10',
    text: 'text-muted-foreground',
    title: 'text-foreground',
    sub: 'text-muted-foreground',
    action: 'bg-card text-foreground ring-1 ring-border hover:bg-accent',
  },
  info: {
    chip: 'bg-info/[0.07]',
    icon: 'bg-info/10 text-info',
    iconEmpty: 'bg-muted text-muted-foreground',
    ring: 'ring-info/10',
    text: 'text-muted-foreground',
    title: 'text-foreground',
    sub: 'text-muted-foreground',
    action: 'bg-card text-foreground ring-1 ring-border hover:bg-accent',
  },
  success: {
    chip: 'bg-success/[0.07]',
    icon: 'bg-success/10 text-success',
    iconEmpty: 'bg-muted text-muted-foreground',
    ring: 'ring-success/10',
    text: 'text-muted-foreground',
    title: 'text-foreground',
    sub: 'text-muted-foreground',
    action: 'bg-card text-foreground ring-1 ring-border hover:bg-accent',
  },
  neutral: {
    chip: 'bg-muted/70',
    icon: 'bg-card text-foreground',
    iconEmpty: 'bg-muted text-muted-foreground',
    ring: 'ring-border/70',
    text: 'text-muted-foreground',
    title: 'text-foreground',
    sub: 'text-muted-foreground',
    action: 'bg-card text-foreground ring-1 ring-border hover:bg-accent',
  },
}

/**
 * @description A single priority tile within the panel.
 */
const PriorityTile: FC<{
  tone: Tone
  icon: ReactNode
  title: string
  count?: number
  emptyText: string
  filledText: string
  items: AlertItem[]
  actionLabel?: string
  onAction?: () => void
}> = ({ tone, icon, title, count, emptyText, filledText, items, actionLabel, onAction }) => {
  const t = toneStyles[tone]
  const isEmpty = items.length === 0
  return (
    <article
      className={`flex min-h-[138px] flex-col justify-between rounded-xs p-3.5 ring-1 ${
        isEmpty ? 'bg-muted/50 ring-border/70' : `${t.chip} ${t.ring}`
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${
              isEmpty ? t.iconEmpty : t.icon
            }`}
          >
            {icon}
          </span>
          <h3 className={`text-xs font-semibold ${isEmpty ? 'text-muted-foreground' : t.title}`}>
            {title}
          </h3>
        </div>
        {typeof count === 'number' && (
          <span className={`text-sm font-semibold ${isEmpty ? 'text-muted-foreground' : t.title}`}>{count}</span>
        )}
      </div>
      <p className={`mt-1.5 text-sm leading-snug ${t.text}`}>
        {isEmpty ? emptyText : filledText}
      </p>
      {items.slice(0, 2).map((alert) => (
        <p key={alert.id} className={`mt-1 truncate text-sm ${t.sub}`}>
          {alert.title}
        </p>
      ))}
      {onAction && items.length > 0 && (
        <button
          type="button"
          onClick={onAction}
          className={`tap-scale mt-2.5 w-fit cursor-pointer rounded-full px-3 py-1.5 text-sm font-medium transition ${t.action}`}
        >
          {actionLabel}
        </button>
      )}
    </article>
  )
}

/**
 * @description Priority actions panel highlighting what needs attention now.
 * Uses alertsDomain as the single source of business logic for alert
 * classification. This component only wires data from stores and renders.
 */
export const PriorityActionsPanel: FC<PriorityActionsPanelProps> = ({
  activeBranch,
  role,
  onGoToOrders,
  onGoToStock,
}) => {
  const [alertsById, setAlertsById] = useState<Record<string, AlertItem>>({})

  useEffect(() => {
    // Initial snapshot from stores and domain logic.
    const snapshot = getSystemAlerts({
      orders: useOrdersStore.getState().orders,
      stockItems: useStockStore.getState().items,
      branch: activeBranch,
      role,
    })

    const map: Record<string, AlertItem> = {}
    snapshot.forEach((alert) => {
      map[alert.id] = alert
    })
    setAlertsById(map)

    const offAlert = eventBus.on('alert.generated', (payload) => {
      setAlertsById((previous) => ({
        ...previous,
        [payload.alert.id]: payload.alert,
      }))
    })

    return () => {
      offAlert()
    }
  }, [activeBranch, role])

  const alerts = Object.values(alertsById)

  const lateAlerts = alerts.filter(
    (alert) => alert.kind === 'order_late',
  )
  const dueSoonAlerts = alerts.filter(
    (alert) => alert.kind === 'order_due_soon',
  )
  const pendingVerificationAlerts = alerts.filter(
    (alert) => alert.kind === 'order_pending_verification',
  )
  const stockAlertsForBranch = alerts.filter(
    (alert) =>
      alert.kind === 'stock_low' || alert.kind === 'stock_expired',
  )

  const showLowStock =
    role === 'admin' || role === 'owner' || role === 'employee'

  return (
    <section
      aria-label="Priority actions"
      className="rounded-xs bg-card px-4 py-4 shadow-ios-sm ring-1 ring-border/70"
    >
      <header className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-foreground sm:text-lg">
            Priority actions
          </h2>
          <p className="text-sm text-muted-foreground">
            Focus on what needs attention right now for {activeBranch === 'All' ? 'all branches' : activeBranch}.
          </p>
        </div>
        {onGoToOrders && (
          <button
            type="button"
            onClick={onGoToOrders}
            className="tap-scale hidden cursor-pointer rounded-full bg-primary px-3.5 py-1.5 text-sm font-semibold text-primary-foreground shadow-[0_8px_18px_-10px_hsl(var(--primary)/0.7)] transition hover:bg-primary/90 sm:inline-flex"
          >
            Open Orders
          </button>
        )}
      </header>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <PriorityTile
          tone="destructive"
          icon={<AlertTriangle className="h-3.5 w-3.5" />}
          title="Late orders"
          count={lateAlerts.length}
          emptyText="No late orders at the moment."
          filledText="Resolve delivery issues or update customers as needed."
          items={lateAlerts}
          actionLabel="View in Orders"
          onAction={onGoToOrders}
        />

        <PriorityTile
          tone="warning"
          icon={<Timer className="h-3.5 w-3.5" />}
          title="Due soon (2h)"
          count={dueSoonAlerts.length}
          emptyText="No orders due in the next 2 hours."
          filledText="Prepare these orders first to avoid delays."
          items={dueSoonAlerts}
          actionLabel="Prioritize in Orders"
          onAction={onGoToOrders}
        />

        <PriorityTile
          tone="info"
          icon={<Clock className="h-3.5 w-3.5" />}
          title="Pending verification"
          count={pendingVerificationAlerts.length}
          emptyText="No orders waiting for verification."
          filledText="Check payments / details so florists can start processing."
          items={pendingVerificationAlerts}
          actionLabel="Verify now"
          onAction={onGoToOrders}
        />

        {showLowStock ? (
          <PriorityTile
            tone="warning"
            icon={<PackageOpen className="h-3.5 w-3.5" />}
            title="Low stock alerts"
            count={stockAlertsForBranch.length}
            emptyText="No low stock alerts for this branch."
            filledText="Review stock and plan transfers or purchases."
            items={stockAlertsForBranch}
            actionLabel="Open Stock"
            onAction={onGoToStock}
          />
        ) : (
          <article className="flex min-h-[138px] flex-col justify-between rounded-xs bg-muted/70 p-3.5 ring-1 ring-border/70">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-card text-muted-foreground">
                <AlertTriangle className="h-3.5 w-3.5" />
              </span>
              <h3 className="text-xs font-semibold text-foreground">
                Operations focus
              </h3>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              This role focuses on finance / HR alerts. Stock-level details are
              available from Admin and Owner dashboards.
            </p>
          </article>
        )}
      </div>
    </section>
  )
}

export default PriorityActionsPanel
