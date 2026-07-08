/**
 * @file ActiveOrdersList.tsx
 * @description Branch-aware list of orders, with support for Today / In
 * Progress / Completed views.
 *
 * Reads from the same single source of truth as every other Orders-aware
 * surface (Orders tab, Revenue, Finance, TV Dashboard): useOrdersStore,
 * with runtime patches applied on top, exactly like OrdersTableView does.
 * This used to render a hardcoded MOCK_ACTIVE_ORDERS list that never
 * reflected real order creation/status changes/verification — see bug 1.1
 * in the UI cleanup brief, which fixed every other tab's branch scoping but
 * left this widget on fake data. Fixed now to match.
 */

import type { FC } from 'react'
import { useMemo } from 'react'
import type { BranchFilter, OrderTableRow } from '../../types/orders'
import { Clock, MapPin, Package, ShoppingBag, Truck, User } from 'lucide-react'
import { useOrdersStore } from '../../store/ordersStore'
import { useOrderRuntimeStore } from '../../store/orderRuntimeStore'
import {
  getActiveOrders,
  getCompletedOrders,
  getDeliveryOrders,
} from '../../domain/ordersDomain'
import {
  PAYMENT_CHIP_TONE,
  PAYMENT_STATUS_LABELS,
  STATUS_ICONS,
  STATUS_LABELS,
} from '../orders/ordersTableShared'
import { StatusChip } from '../ui/chip'

/**
 * @description View modes for the ActiveOrdersList component.
 * - today: all orders for the branch
 * - inProgress: orders in the "active" or "delivery" status groups (not yet
 *   completed or cancelled/failed) — see ordersDomain.getOrderStatusGroup
 * - completed: orders in the "completed" status group (delivered/picked up)
 */
export type ActiveOrdersViewMode = 'today' | 'inProgress' | 'completed'

/**
 * @description Props for the ActiveOrdersList component.
 */
export interface ActiveOrdersListProps {
  /** Currently active branch context. */
  activeBranch: BranchFilter
  /** Optional view mode, defaults to 'today'. */
  viewMode?: ActiveOrdersViewMode
}

/**
 * @description Derives list copy (title, subtitle, empty state) from the view mode.
 */
const getCopyForViewMode = (
  viewMode: ActiveOrdersViewMode,
  branch: BranchFilter,
) => {
  const branchLabel = branch === 'All' ? 'all branches' : branch
  if (viewMode === 'inProgress') {
    return {
      title: 'In progress',
      subtitle: `Orders currently being prepared or delivered for ${branchLabel}.`,
      emptyTitle: 'No orders in progress right now.',
      emptyHint: 'New or completed orders will appear here when relevant.',
      countSuffix: 'in progress',
    }
  }

  if (viewMode === 'completed') {
    return {
      title: 'Completed orders',
      subtitle: `Delivered or picked-up orders for ${branchLabel}.`,
      emptyTitle: 'No completed orders yet today.',
      emptyHint: 'Delivered/picked-up orders will appear here for quick review.',
      countSuffix: 'completed',
    }
  }

  return {
    title: 'Today’s orders',
    subtitle: `Live view for ${branchLabel} today.`,
    emptyTitle: 'No orders for this branch right now.',
    emptyHint: 'New orders will appear here as they are created.',
    countSuffix: 'orders',
  }
}

/**
 * @description Branch-aware list of orders with compact Apple-style cards and view-mode filtering.
 */
export const ActiveOrdersList: FC<ActiveOrdersListProps> = ({
  activeBranch,
  viewMode = 'today',
}) => {
  const storeOrders = useOrdersStore((state) => state.orders)
  const patches = useOrderRuntimeStore((state) => state.patches)

  // Apply any runtime patches on top of the store's orders, same as
  // OrdersTableView, so this widget never disagrees with the Orders tab
  // about an order's current state.
  const allOrders: OrderTableRow[] = useMemo(
    () =>
      storeOrders.map((order) => {
        const patch = patches[order.orderNumber]
        return patch ? { ...order, ...patch } : order
      }),
    [storeOrders, patches],
  )

  const branchOrders = useMemo(
    () =>
      allOrders.filter(
        (order) => activeBranch === 'All' || order.branch === activeBranch,
      ),
    [allOrders, activeBranch],
  )

  const displayedOrders: OrderTableRow[] = useMemo(() => {
    if (viewMode === 'inProgress') {
      return [...getActiveOrders(branchOrders), ...getDeliveryOrders(branchOrders)]
    }
    if (viewMode === 'completed') {
      return getCompletedOrders(branchOrders)
    }
    return branchOrders
  }, [branchOrders, viewMode])

  const copy = getCopyForViewMode(viewMode, activeBranch)

  return (
    <section className="p-0">
      <header className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/15">
            <ShoppingBag className="h-3.5 w-3.5" />
          </span>
          <div>
            <h2 className="text-xs font-semibold text-muted-foreground">
              {copy.title}
            </h2>
            <p className="text-xs text-muted-foreground">{copy.subtitle}</p>
          </div>
        </div>
        <span className="rounded-full bg-card/90 px-2 py-0.5 text-2xs text-muted-foreground ring-1 ring-border">
          {displayedOrders.length} {copy.countSuffix}
        </span>
      </header>

      {displayedOrders.length === 0 ? (
        <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Package className="h-3.5 w-3.5 text-muted-foreground/70" />
            <p>{copy.emptyTitle}</p>
          </div>
          <span className="text-2xs text-muted-foreground/70">
            {copy.emptyHint}
          </span>
        </div>
      ) : (
        <ul className="space-y-2">
          {displayedOrders.map((order) => {
            const StatusIcon = STATUS_ICONS[order.status]
            return (
              <li
                key={order.orderNumber}
                className="flex items-start justify-between gap-3 rounded-lg bg-card px-3 py-2 text-xs text-foreground/90 ring-1 ring-border/60"
              >
                <div className="flex flex-1 items-start gap-2">
                  <span className="mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-card text-muted-foreground ring-1 ring-border">
                    {order.fulfillment === 'delivery' ? (
                      <Truck className="h-3.5 w-3.5" />
                    ) : (
                      <MapPin className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-xs font-semibold text-foreground">
                        {order.orderNumber}
                      </span>
                      {/* Status is intentionally colorless (icon + label) —
                          color is reserved for payment state below, matching
                          the rest of the app's chip conventions. */}
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-2xs font-medium text-muted-foreground">
                        <StatusIcon className="h-3 w-3" />
                        {STATUS_LABELS[order.status]}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <User className="h-3 w-3 text-muted-foreground/70" />
                        {order.customerName}
                      </span>
                      {order.etaLabel && (
                        <span className="inline-flex items-center gap-1 text-muted-foreground">
                          <Clock className="h-3 w-3 text-muted-foreground/70" />
                          {order.etaLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 text-2xs">
                      <span className="capitalize text-muted-foreground">
                        {order.fulfillment}
                      </span>
                      <span className="mx-1 h-0.5 w-0.5 rounded-full bg-muted-foreground/30" />
                      <StatusChip tone={PAYMENT_CHIP_TONE[order.paymentStatus]}>
                        {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                      </StatusChip>
                    </div>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
