/**
 * @file AlertsOverview.tsx
 * @description System-wide alerts overview for the Home dashboard, grouped by
 * severity (Critical, Warning, Info). All alert computation is delegated to
 * alertsDomain so this component stays purely presentational.
 */

import type { FC } from 'react'
import { useEffect, useState } from 'react'
import { AlertCircle, AlertTriangle, Info, Wallet } from 'lucide-react'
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
 * @description Props for the AlertsOverview component.
 */
export interface AlertsOverviewProps {
  /** Active branch for branch-scoped alerts. */
  activeBranch: BranchFilter
  /** Current user role to filter relevance. */
  role: UserRole
  /** Optional handler to open the full Notification Center. */
  onOpenCenter?: () => void
}

/**
 * @description System-wide alerts overview grouped by severity, using
 * alertsDomain as the single source of business logic.
 */
export const AlertsOverview: FC<AlertsOverviewProps> = ({
  activeBranch,
  role,
  onOpenCenter,
}) => {
  const [alertsById, setAlertsById] = useState<Record<string, AlertItem>>({})

  useEffect(() => {
    // Initial snapshot from stores via domain logic.
    const initialAlerts = getSystemAlerts({
      orders: useOrdersStore.getState().orders,
      stockItems: useStockStore.getState().items,
      branch: activeBranch,
      role,
    })

    const map: Record<string, AlertItem> = {}
    initialAlerts.forEach((alert) => {
      map[alert.id] = alert
    })
    setAlertsById(map)

    // Upsert new alerts by id so duplicates do not accumulate.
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

  const allAlerts = Object.values(alertsById)

  const criticalAlerts = allAlerts.filter(
    (alert) => alert.severity === 'critical',
  )
  const warningAlerts = allAlerts.filter(
    (alert) => alert.severity === 'warning',
  )
  const infoAlerts = allAlerts.filter(
    (alert) => alert.severity === 'info',
  )

  return (
    <section
      aria-label="System alerts"
      className="rounded-xs bg-card px-4 py-4 shadow-ios-sm ring-1 ring-border/70"
    >
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-foreground text-background">
            <AlertTriangle className="h-3.5 w-3.5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-foreground sm:text-lg">
              System alerts
            </h2>
            <p className="text-sm text-muted-foreground">
              Live view for {activeBranch === 'All' ? 'all branches' : activeBranch}
            </p>
          </div>
        </div>
        {onOpenCenter && (
          <button
            type="button"
            onClick={onOpenCenter}
            className="cursor-pointer rounded-full bg-muted px-3 py-1.5 text-sm font-medium text-foreground transition hover:bg-accent"
          >
            Open center
          </button>
        )}
      </header>

      <div className="grid gap-2.5 sm:grid-cols-3">
        {/* Critical — falls back to a calm, neutral card when count is 0
            instead of sharing the same red alert treatment as a real
            problem (brief section 4: "don't render a 0-count card with
            warning/critical styling"). */}
        <div
          className={
            criticalAlerts.length > 0
              ? 'space-y-1.5 rounded-xs bg-destructive/[0.07] p-3 ring-1 ring-destructive/10'
              : 'space-y-1.5 rounded-xs bg-muted/60 p-3 ring-1 ring-border/70'
          }
        >
          <div className="flex items-center gap-1.5">
            <span
              className={
                criticalAlerts.length > 0
                  ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-destructive/15 text-destructive'
                  : 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted-foreground/15 text-muted-foreground'
              }
            >
              <AlertTriangle className="h-3 w-3" />
            </span>
            <p
              className={
                criticalAlerts.length > 0
                  ? 'text-sm font-semibold text-destructive'
                  : 'text-sm font-semibold text-muted-foreground'
              }
            >
              Critical
            </p>
            <span
              className={
                criticalAlerts.length > 0
                  ? 'text-sm font-semibold text-destructive'
                  : 'text-sm font-semibold text-muted-foreground'
              }
            >
              {criticalAlerts.length}
            </span>
          </div>
          {criticalAlerts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No critical alerts. Keep monitoring live orders.
            </p>
          ) : (
            <ul className="space-y-1">
              {criticalAlerts.slice(0, 4).map((alert) => (
                <li key={alert.id} className="text-sm text-destructive">
                  <p className="font-medium">{alert.title}</p>
                  {alert.message && (
                    <p className="text-xs text-destructive/80">
                      {alert.message}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Warning */}
        <div
          className={
            warningAlerts.length > 0
              ? 'space-y-1.5 rounded-xs bg-warning/[0.09] p-3 ring-1 ring-warning/10'
              : 'space-y-1.5 rounded-xs bg-muted/60 p-3 ring-1 ring-border/70'
          }
        >
          <div className="flex items-center gap-1.5">
            <span
              className={
                warningAlerts.length > 0
                  ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-warning/15 text-warning'
                  : 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted-foreground/15 text-muted-foreground'
              }
            >
              <AlertCircle className="h-3 w-3" />
            </span>
            <p
              className={
                warningAlerts.length > 0
                  ? 'text-sm font-semibold text-warning'
                  : 'text-sm font-semibold text-muted-foreground'
              }
            >
              Warning
            </p>
            <span
              className={
                warningAlerts.length > 0
                  ? 'text-sm font-semibold text-warning'
                  : 'text-sm font-semibold text-muted-foreground'
              }
            >
              {warningAlerts.length}
            </span>
          </div>
          {warningAlerts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No warnings right now.
            </p>
          ) : (
            <ul className="space-y-1">
              {warningAlerts.slice(0, 4).map((alert) => (
                <li key={alert.id} className="text-sm text-warning">
                  <p className="font-medium">{alert.title}</p>
                  {alert.message && (
                    <p className="text-xs text-warning/80">
                      {alert.message}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Info / payment-focus for Finance — neutral by design, this
            severity bucket never carries alarm styling either way. */}
        <div className="space-y-1.5 rounded-xs bg-muted/60 p-3 ring-1 ring-border/70">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-info/15 text-info">
              {role === 'finance' ? (
                <Wallet className="h-3 w-3" />
              ) : (
                <Info className="h-3 w-3" />
              )}
            </span>
            <p className="text-sm font-semibold text-foreground">
              {role === 'finance' ? 'Payments & info' : 'Info'}
            </p>
            <span className="text-sm font-semibold text-foreground">
              {infoAlerts.length}
            </span>
          </div>
          {infoAlerts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {role === 'finance'
                ? 'No payment-related info alerts right now.'
                : 'No informational alerts at the moment.'}
            </p>
          ) : (
            <ul className="space-y-1">
              {infoAlerts.slice(0, 4).map((alert) => (
                <li key={alert.id} className="text-sm text-foreground">
                  <p className="font-medium">{alert.title}</p>
                  {alert.message && (
                    <p className="text-xs text-muted-foreground">
                      {alert.message}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}

export default AlertsOverview
