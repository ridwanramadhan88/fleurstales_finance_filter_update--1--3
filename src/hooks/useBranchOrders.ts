/**
 * @file useBranchOrders.ts
 * @description Single source of truth for "what orders belong to this branch
 * right now". Reads live from ordersStore (the only place Orders data is
 * seeded from) and applies any runtime patches, then scopes to a branch.
 *
 * This exists so that every screen reading order data (Orders tab header
 * chips, OrdersTableView, dashboard widgets) derives from the same list and
 * can't drift apart — see brief sections 1.1–1.3.
 */

import { useMemo } from 'react'
import { useOrdersStore } from '../store/ordersStore'
import { useOrderRuntimeStore } from '../store/orderRuntimeStore'
import { getOrderPriority } from '../domain/ordersDomain'
import type { BranchFilter, OrderTableRow } from '../types/orders'

/**
 * @description Statuses that make up the "Active" scope (mirrors
 * filterOrdersByScope in OrdersTableView).
 */
const ACTIVE_STATUSES = new Set([
  'pending_verification',
  'confirmed',
  'processing',
  'ready',
  'delivering',
])

/**
 * @description Statuses that make up the "Completed" scope.
 */
const COMPLETED_STATUSES = new Set([
  'delivered',
  'picked_up',
  'cancelled',
  'failed',
])

/**
 * @description Returns the de-duplicated, patch-applied list of all orders
 * for a given branch (no scope/status/search filtering applied).
 */
export const useBranchOrders = (branch: BranchFilter): OrderTableRow[] => {
  const localOrders = useOrdersStore((state) => state.orders)
  const patches = useOrderRuntimeStore((state) => state.patches)

  return useMemo(() => {
    return localOrders
      .map((order) => {
        const patch = patches[order.orderNumber]
        return patch ? { ...order, ...patch } : order
      })
      .filter((order) => branch === 'All' || order.branch === branch)
  }, [localOrders, patches, branch])
}

/**
 * @description Summary counts for the Orders tab header chips, derived from
 * the exact same branch-scoped order list OrdersTableView renders — so the
 * header can never disagree with the list below it again (bug 1.2).
 *
 * "Needs attention" = pending verification + failed + late (deadline passed),
 * per the brief's explicit definition since no such logic existed before.
 */
export interface BranchOrderCounts {
  active: number
  completed: number
  needsAttention: number
}

export const useBranchOrderCounts = (branch: BranchFilter): BranchOrderCounts => {
  const orders = useBranchOrders(branch)

  return useMemo(() => {
    let active = 0
    let completed = 0
    let needsAttention = 0

    orders.forEach((order) => {
      if (ACTIVE_STATUSES.has(order.status)) active += 1
      if (COMPLETED_STATUSES.has(order.status)) completed += 1

      const isLate = getOrderPriority(order) === 'late'
      if (
        order.status === 'pending_verification' ||
        order.status === 'failed' ||
        isLate
      ) {
        needsAttention += 1
      }
    })

    return { active, completed, needsAttention }
  }, [orders])
}
