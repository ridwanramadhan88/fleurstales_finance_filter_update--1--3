/**
 * @file CustomerListItem.tsx
 * @description Presentational list item for a single customer in the CRM list.
 * All behavioural meaning (segment, activity level, value score) comes from
 * the customerDomain. This component only renders domain outputs.
 */

import type { FC } from 'react'
import { MoreVertical, Ticket, User } from 'lucide-react'
import type { CustomerProfile } from '../../store/customerStoreTypes'
import type { CustomerMetrics } from '../../domain/customerDomain'
import {
  getCustomerActivityLevel,
  getCustomerValueScore,
} from '../../domain/customerDomain'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'

/**
 * @description Props for the CustomerListItem component.
 */
export interface CustomerListItemProps {
  /** Raw customer profile. */
  customer: CustomerProfile
  /** Domain-derived metrics for this customer. */
  metrics: CustomerMetrics
  /** Called when the profile drawer should open. */
  onOpenProfile: () => void
  /** Called when staff picks "Assign promo" from the card menu. */
  onAssignPromo: () => void
}

/**
 * @description Presentational CRM customer row using domain metrics only.
 */
export const CustomerListItem: FC<CustomerListItemProps> = ({
  customer,
  metrics,
  onOpenProfile,
  onAssignPromo,
}) => {
  const activity = getCustomerActivityLevel(metrics)
  const valueScore = getCustomerValueScore(metrics)

  const segmentLabelMap = {
    vip: 'VIP',
    regular: 'Regular',
    new: 'New',
  } as const

  const segmentClassMap: Record<
    keyof typeof segmentLabelMap,
    string
  > = {
    vip: 'bg-warning/10 text-warning ring-warning/15',
    regular: 'bg-success/10 text-success ring-success/15',
    new: 'bg-muted text-foreground/90 ring-border',
  }

  const activityLabelMap = {
    active: 'Active',
    inactive: 'Inactive',
  } as const

  const activityClassMap = {
    active: 'text-success',
    inactive: 'text-muted-foreground',
  } as const

  const segment = metrics.segment
  const segmentLabel = segmentLabelMap[segment]
  const segmentClass = segmentClassMap[segment]
  const activityLabel = activityLabelMap[activity]
  const activityClass = activityClassMap[activity]

  const formatter = new Intl.NumberFormat('id-ID')

  return (
    <div className="flex w-full items-start gap-2 rounded-lg bg-card px-3 py-2 text-xs text-foreground/90 ring-1 ring-border/70 shadow-ios-sm transition hover:bg-muted/60">
      <button
        type="button"
        onClick={onOpenProfile}
        className="flex flex-1 items-start gap-2 text-left"
      >
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground text-white">
          <User className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-foreground">
              {customer.name}
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ${segmentClass}`}
            >
              {segmentLabel}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>{customer.phone}</span>
            {customer.preferredBranch && (
              <>
                <span className="h-0.5 w-0.5 rounded-full bg-muted-foreground/30" />
                <span>{customer.preferredBranch}</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-2xs text-muted-foreground">
            <span>
              {metrics.orderCount} orders · Rp{' '}
              {formatter.format(metrics.lifetimeSpend)}
            </span>
            {metrics.averageOrderValue != null && (
              <>
                <span className="h-0.5 w-0.5 rounded-full bg-muted-foreground/30" />
                <span>
                  AOV Rp {formatter.format(metrics.averageOrderValue)}
                </span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-2xs text-muted-foreground">
            <span className={activityClass}>{activityLabel}</span>
            {metrics.lastOrderDateLabel && (
              <>
                <span className="h-0.5 w-0.5 rounded-full bg-muted-foreground/30" />
                <span>Last: {metrics.lastOrderDateLabel}</span>
              </>
            )}
            <span className="ml-auto text-2xs text-muted-foreground/70">
              Value score: {valueScore}
            </span>
          </div>
        </div>
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`More actions for ${customer.name}`}
            className="tap-scale inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground/90"
          >
            <MoreVertical className="h-3.5 w-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onAssignPromo}>
            <Ticket className="h-3.5 w-3.5" />
            Assign promo
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onOpenProfile}>
            <User className="h-3.5 w-3.5" />
            View profile
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export default CustomerListItem
