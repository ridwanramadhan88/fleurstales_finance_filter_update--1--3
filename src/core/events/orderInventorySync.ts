/**
 * @file orderInventorySync.ts
 * @description Cross-module orchestration: when an order is created for a
 * Catalog-linked product, automatically deduct the linked Stock item(s) —
 * "Order Confirmed → Reduce Inventory → Update Stock → Trigger Low Stock
 * Alert → Dashboard Refresh" from the architecture brief (section 6).
 *
 * This is the one place that is allowed to reach across Orders → Catalog →
 * Stock, specifically so those three stores never need to import each other
 * directly. It subscribes to the event bus (emitted by ordersStore on every
 * `createOrder`) rather than being called inline from the Orders store,
 * keeping the data layers decoupled per the brief's "future backend
 * compatibility" section.
 *
 * `initOrderInventorySync()` must be called once at app startup (see
 * src/main.tsx) to register the subscription.
 */

import { eventBus } from './eventBus'
import { useCatalogStore } from '../../store/catalogStore'
import { useStockStore } from '../../store/stockStore'
import type { OrderTableRow } from '../../types/orders'

/**
 * @description Resolves the Stock item ids (and quantity — always 1 per
 * order today, since Orders don't yet model per-line quantities) that
 * should be deducted for a given order, using its Catalog link.
 * Returns an empty array for custom/legacy orders with no catalog link, or
 * when the linked product has no linkedStockItemIds configured.
 */
const resolveDeductionsForOrder = (
  order: OrderTableRow,
): { itemId: string; quantity: number }[] => {
  if (!order.productId) return []

  const product = useCatalogStore
    .getState()
    .products.find((item) => item.id === order.productId)
  if (!product?.linkedStockItemIds?.length) return []

  // Stock items are branch-specific (e.g. "hand-bouquet-phm" only exists
  // for Pahoman); only deduct the linked item(s) that actually belong to
  // the order's branch so a Kedamaian order never touches Pahoman's count.
  const stockItems = useStockStore.getState().items
  return product.linkedStockItemIds
    .filter((itemId) => {
      const stockItem = stockItems.find((item) => item.id === itemId)
      return stockItem && stockItem.branch === order.branch
    })
    .map((itemId) => ({ itemId, quantity: 1 }))
}

/**
 * @description Handles a single order.created event: resolves and applies
 * the stock deduction for it, if any.
 */
const handleOrderCreated = ({ order }: { order: OrderTableRow }): void => {
  const deductions = resolveDeductionsForOrder(order)
  if (deductions.length === 0) return

  useStockStore.getState().deductStockForSale({
    deductions,
    reason: `Order ${order.orderNumber}`,
  })
}

let isInitialized = false

/**
 * @description Registers the order.created → stock deduction subscription.
 * Safe to call more than once (e.g. React StrictMode double-invoke) —
 * subsequent calls are no-ops.
 */
export const initOrderInventorySync = (): void => {
  if (isInitialized) return
  isInitialized = true
  eventBus.on('order.created', handleOrderCreated)
}
