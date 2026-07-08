/**
 * @file overview-card.tsx
 * @description Single shared "overview stat card" used by every summary grid
 * in the app (Dashboard, Stock, Finance, HR, Revenue). Each of these used to
 * have its own near-duplicate implementation with slightly different
 * padding, container styles, and helper-text treatment; this is the one
 * source of truth so any visual tweak only needs to happen here.
 *
 * Cards are optionally clickable (pass `onClick`) — used to jump straight to
 * a filtered list/table from the overview, e.g. Stock's "Low stock items"
 * card opening the Low stock filter.
 */

import type { FC, ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '../../lib/utils'

export type OverviewCardTone = 'default' | 'success' | 'warning' | 'danger'

const TONE_TEXT: Record<OverviewCardTone, string> = {
  default: 'text-muted-foreground',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-destructive',
}

export interface OverviewStatCardProps {
  /** Upper label, e.g. "Total orders" or "Low stock items". */
  label: string
  /** Main value (number, currency, etc). */
  value: ReactNode
  /** Supporting caption below the value. */
  helper?: ReactNode
  /** Tone applied to the helper text (and the chevron affordance). */
  tone?: OverviewCardTone
  /** Optional classes to resize the value text (e.g. long currency strings). */
  valueClassName?: string
  /** Makes the card clickable — e.g. to jump to a filtered list. */
  onClick?: () => void
  className?: string
}

/**
 * @description The one overview stat-card look used everywhere. Optionally
 * clickable — shows a chevron affordance and responds to Enter/Space when it is.
 */
export const OverviewStatCard: FC<OverviewStatCardProps> = ({
  label,
  value,
  helper,
  tone = 'default',
  valueClassName,
  onClick,
  className,
}) => {
  return (
    <article
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onClick()
              }
            }
          : undefined
      }
      className={cn(
        'flex h-full flex-col justify-between gap-2 rounded-lg bg-card px-4 py-3.5 text-left shadow-ios-sm ring-1 ring-border/70 transition',
        onClick && 'tap-scale cursor-pointer hover:bg-accent/60',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-1.5">
        <p className="text-2xs font-semibold text-muted-foreground/70">
          {label}
        </p>
        {onClick && (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/40" />
        )}
      </div>
      <div className="space-y-0.5">
        <p
          className={
            valueClassName ??
            'text-2xl font-semibold leading-tight tracking-tight text-foreground'
          }
        >
          {value}
        </p>
        {helper && (
          <p className={cn('text-xs font-medium leading-snug', TONE_TEXT[tone])}>
            {helper}
          </p>
        )}
      </div>
    </article>
  )
}

/**
 * @description Standard 2-up/4-up responsive grid wrapper for a row of
 * OverviewStatCards, shared so every tab's overview breaks the same way.
 */
export const OverviewStatGrid: FC<{ children: ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <div
    className={cn(
      'grid grid-cols-2 gap-3 min-[420px]:gap-4 sm:grid-cols-4',
      className,
    )}
  >
    {children}
  </div>
)

export default OverviewStatCard
