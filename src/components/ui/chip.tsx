import * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * @file chip.tsx
 * @description The two pill variants defined in the UI cleanup brief
 * (Section 5), so components stop inventing new one-off chip/badge styles:
 *
 * - FilterChip: for scope tabs and status-group filters (Active/Completed,
 *   status groups). Outlined pill, `bg-card` when inactive, solid/tinted
 *   when active.
 * - StatusChip: tinted pill + colored dot, matching the treatment already
 *   used correctly in the Orders table. Reuse this anywhere a status is
 *   shown (Priority Actions, System Alerts, dashboard cards) instead of
 *   rectangular cards, solid icon circles, or plain unstyled text.
 */

export type ChipTone = 'primary' | 'destructive' | 'warning' | 'info' | 'success' | 'neutral'

const TONE_TINT: Record<ChipTone, string> = {
  primary: 'bg-primary/10 text-primary',
  destructive: 'bg-destructive/10 text-destructive',
  warning: 'bg-warning/10 text-warning',
  info: 'bg-info/10 text-info',
  success: 'bg-success/10 text-success',
  neutral: 'bg-muted text-muted-foreground',
}

const TONE_DOT: Record<ChipTone, string> = {
  primary: 'bg-primary',
  destructive: 'bg-destructive',
  warning: 'bg-warning',
  info: 'bg-info',
  success: 'bg-success',
  neutral: 'bg-muted-foreground/50',
}

export interface FilterChipProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
  /** Use the tinted-primary active look instead of solid foreground/white. */
  tintedWhenActive?: boolean
}

/**
 * @description Filter chip for scope tabs / status-group filters. Exactly
 * one visual style, reused everywhere instead of ad hoc pill padding.
 */
export const FilterChip = React.forwardRef<HTMLButtonElement, FilterChipProps>(
  ({ active, tintedWhenActive, className, children, ...props }, ref) => {
    const activeClasses = tintedWhenActive
      ? 'bg-primary/10 text-primary ring-1 ring-primary/20'
      : 'bg-foreground text-background shadow-ios-sm'

    return (
      <button
        ref={ref}
        type="button"
        className={cn(
          'tap-scale inline-flex items-center justify-center whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition',
          active
            ? activeClasses
            : 'border border-border bg-card text-muted-foreground hover:bg-accent',
          className,
        )}
        {...props}
      >
        {children}
      </button>
    )
  },
)
FilterChip.displayName = 'FilterChip'

export interface StatusChipProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone: ChipTone
  /** Show the small colored dot before the label (default: true). */
  showDot?: boolean
}

/**
 * @description Status badge: tinted pill + colored dot. This is the
 * treatment already used correctly in the Orders table status column —
 * reuse it everywhere else a status is displayed.
 */
export const StatusChip = React.forwardRef<HTMLSpanElement, StatusChipProps>(
  ({ tone, showDot = true, className, children, ...props }, ref) => {
    return (
      <span
        ref={ref}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium',
          TONE_TINT[tone],
          className,
        )}
        {...props}
      >
        {showDot && (
          <span className={cn('h-1.5 w-1.5 rounded-full', TONE_DOT[tone])} />
        )}
        {children}
      </span>
    )
  },
)
StatusChip.displayName = 'StatusChip'
