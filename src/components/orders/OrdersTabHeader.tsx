/**
 * @file OrdersTabHeader.tsx
 * @description Header for the Orders tab: title (varies by sub-tab), status
 * count chips, and the "New order" button (edit-permission gated).
 */

import type { FC } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../ui/button'
import { StatusChip } from '../ui/chip'
import type { OrdersSubTabId } from './OrdersSubTabs'

const TITLE_BY_SUB_TAB: Record<OrdersSubTabId, string> = {
  today: "Today's Order",
  future: 'Future Orders',
  custom: "Custom Date's Order",
}

export interface OrderCounts {
  active: number
  completed: number
  needsAttention: number
}

export interface OrdersTabHeaderProps {
  activeOrdersSubTab: OrdersSubTabId
  orderCounts: OrderCounts
  canCreateOrder: boolean
  onNewOrder: () => void
}

export const OrdersTabHeader: FC<OrdersTabHeaderProps> = ({
  activeOrdersSubTab,
  orderCounts,
  canCreateOrder,
  onNewOrder,
}) => (
  <header className="flex items-center justify-between gap-3 pb-1 sm:pb-2">
    <div className="space-y-1">
      <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-foreground">
        {TITLE_BY_SUB_TAB[activeOrdersSubTab]}
      </h1>
      <div className="flex flex-wrap gap-1.5">
        <StatusChip tone="neutral" showDot={false}>
          Active: {orderCounts.active}
        </StatusChip>
        <StatusChip tone="neutral" showDot={false}>
          Completed: {orderCounts.completed}
        </StatusChip>
      </div>
    </div>

    {canCreateOrder && (
      <Button type="button" size="lg" onClick={onNewOrder}>
        <Plus className="h-3.5 w-3.5" />
        <span>New order</span>
      </Button>
    )}
  </header>
)
