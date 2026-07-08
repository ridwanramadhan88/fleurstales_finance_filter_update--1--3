/**
 * @file NotificationCenter.tsx
 * @description Full-screen (mobile) / centered (desktop) notification center
 * overlay listing recent notifications in a calm, readable layout.
 */

import type { FC } from 'react'
import { useState } from 'react'
import { X } from 'lucide-react'
import type {
  NotificationItem,
  NotificationPriority,
} from '../dashboard/NotificationsPanel'
import { StatusChip, type ChipTone } from '../ui/chip'
import { useDismissableModal } from '../../hooks/useDismissableModal'

/**
 * @description Props for the NotificationCenter overlay component.
 */
export interface NotificationCenterProps {
  /** Controls visibility of the notification center overlay. */
  open: boolean
  /** Handler called when the user closes the notification center. */
  onClose: () => void
  /** Optional notification items; falls back to a default sample list. */
  items?: NotificationItem[]
}

/**
 * @description Semantic metadata for each notification priority.
 * Tones map onto the shared StatusChip component (tinted pill + dot) so
 * priority pills match the treatment used everywhere else in the app,
 * instead of the bespoke ring/tint classes this file used previously.
 */
const PRIORITY_META: Record<
  NotificationPriority,
  { label: string; tone: ChipTone }
> = {
  info: { label: 'Info', tone: 'info' },
  success: { label: 'Success', tone: 'success' },
  warning: { label: 'Warning', tone: 'warning' },
  critical: { label: 'Critical', tone: 'destructive' },
}

/**
 * @description Default sample notifications used when no items prop is supplied.
 */
const DEFAULT_ITEMS: NotificationItem[] = [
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

/**
 * @description Full Notification Center overlay with a mobile-first layout.
 */
export const NotificationCenter: FC<NotificationCenterProps> = ({
  open,
  onClose,
  items,
}) => {
  const effectiveItems = items ?? DEFAULT_ITEMS

  const [readTitles, setReadTitles] = useState<Set<string>>(new Set())

  useDismissableModal(open, onClose)

  if (!open) return null

  const allRead =
    effectiveItems.length > 0 &&
    effectiveItems.every((item) => readTitles.has(item.title))

  const handleMarkAllAsRead = () => {
    setReadTitles(new Set(effectiveItems.map((item) => item.title)))
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/32 px-4 pt-4 sm:pb-4 backdrop-blur-[2px] sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Notification Center"
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up flex w-full max-w-md max-h-[90vh] flex-col rounded-t-[24px] sm:rounded-3xl bg-card p-4 shadow-ios-lg ring-1 ring-border/70 sm:max-h-[80vh] sm:p-5"
      >
        <header className="mb-3 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-2xs font-semibold text-muted-foreground/70">
              Notifications
            </p>
            <h1 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
              Notification Center
            </h1>
            <p className="text-xs text-muted-foreground">
              Event-driven alerts across orders, stock, and finance.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-border transition cursor-pointer hover:bg-muted hover:text-foreground/90"
            aria-label="Close notifications"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto pt-1">
          {effectiveItems.length === 0 ? (
            <div className="rounded-lg bg-muted px-3 py-3 text-center text-sm text-muted-foreground">
              You&apos;re all caught up. No notifications right now.
            </div>
          ) : (
            <ul className="space-y-2">
              {effectiveItems.map((item) => {
                const meta = PRIORITY_META[item.priority]
                const isRead = readTitles.has(item.title)
                return (
                  <li
                    key={item.title}
                    className={`rounded-lg bg-card px-3 py-2 text-sm text-foreground ring-1 ring-border transition-opacity ${
                      isRead ? 'opacity-60' : ''
                    }`}
                  >
                    {/* sm:flex-row + sm:items-center keeps title/message and the
                        priority chip on a single line on desktop instead of
                        wrapping to two rows even when there's room to spare. */}
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground sm:truncate">
                          {item.title}
                        </p>
                        {item.message && (
                          <p className="text-xs text-muted-foreground sm:truncate">
                            {item.message}
                          </p>
                        )}
                      </div>
                      <StatusChip tone={meta.tone} className="shrink-0 self-start sm:self-center">
                        {meta.label}
                      </StatusChip>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground transition cursor-pointer hover:bg-muted sm:text-xs"
          >
            Close
          </button>
          {/* Demoted to a text link, not a solid pill: this action doesn't
              submit or navigate like "Close" does, so it shouldn't compete
              with it for visual weight. Now wired to a real handler instead
              of doing nothing. */}
          <button
            type="button"
            onClick={handleMarkAllAsRead}
            disabled={allRead}
            className="rounded-full px-3 py-1.5 text-sm font-medium text-primary underline-offset-2 transition cursor-pointer hover:underline disabled:cursor-default disabled:text-muted-foreground/60 disabled:no-underline sm:text-xs"
          >
            {allRead ? 'All caught up' : 'Mark all as read'}
          </button>
        </div>
      </div>
    </div>
  )
}