/**
 * @file NotificationsPanel.tsx
 * @description Compact list of notification center items for the Fleurstales Home dashboard.
 */

import type { FC } from 'react'

/**
 * @description Priority level for a notification item.
 */
export type NotificationPriority = 'info' | 'success' | 'warning' | 'critical'

/**
 * @description Single notification descriptor.
 */
export interface NotificationItem {
  /** Notification title line. */
  title: string
  /** Optional short message body. */
  message?: string
  /** Priority used for semantic color. */
  priority: NotificationPriority
}

/**
 * @description Props for the NotificationsPanel component.
 */
export interface NotificationsPanelProps {
  /** Notification items to render, newest first. */
  items?: NotificationItem[]
  /** Optional handler to open the full Notification Center overlay. */
  onOpenCenter?: () => void
}

/**
 * @description Badge representing the priority of a notification.
 */
const PriorityBadge: FC<{ priority: NotificationPriority }> = ({
  priority,
}) => {
  const map: Record<NotificationPriority, string> = {
    info: 'bg-muted text-foreground/90 ring-border',
    success: 'bg-success/10 text-success ring-success/15',
    warning: 'bg-warning/10 text-warning ring-warning/15',
    critical: 'bg-destructive/10 text-destructive ring-destructive/15',
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ${map[priority]}`}
    >
      {priority.toUpperCase()}
    </span>
  )
}

/**
 * @description Small notification feed summary for the Home dashboard.
 */
export const NotificationsPanel: FC<NotificationsPanelProps> = ({
  items,
  onOpenCenter,
}) => {
  const effectiveItems: NotificationItem[] =
    items ??
    [
      {
        title: 'Refund approval needed · PHM-2026-0033',
        message: 'Finance to review partial refund request.',
        priority: 'warning',
      },
      {
        title: 'Low stock: White Rose (Kedamaian)',
        message: 'Quantity below configured threshold.',
        priority: 'info',
      },
      {
        title: 'Expired batch written off (Pahoman)',
        message: 'Recorded as stock_loss in ledger.',
        priority: 'success',
      },
    ]

  return (
    <section
      aria-label="Notifications"
      className="rounded-lg bg-card/80 p-3 shadow-ios-sm ring-1 ring-border/60"
    >
      <header className="mb-2 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold text-muted-foreground">
            Notifications
          </h2>
          <p className="text-xs text-muted-foreground">
            Event-driven alerts · In-app feed
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCenter}
          className="rounded-full px-2 py-1 text-xs font-medium text-muted-foreground cursor-pointer hover:bg-muted"
        >
          Open center
        </button>
      </header>

      <ul className="space-y-2">
        {effectiveItems.map((item) => (
          <li key={item.title} className="rounded-xl bg-muted/60 p-2">
            <div className="mb-0.5 flex items-center justify-between gap-2">
              <p className="flex-1 text-xs font-medium text-foreground">
                {item.title}
              </p>
              <PriorityBadge priority={item.priority} />
            </div>
            {item.message && (
              <p className="text-xs text-muted-foreground">{item.message}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}