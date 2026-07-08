/**
 * @file ordersStore.ts
 * @description Data layer for Orders.
 * Single source of truth for order records with minimal mutations only:
 * - createOrder / addOrderFromDraft (for compatibility with existing UI).
 * - updateOrderStatus
 * - assignFlorist
 * - updatePayment
 *
 * All business / grouping / priority logic must live in the domain layer
 * (see src/domain/ordersDomain.ts). UI should not compute business logic
 * directly from this store.
 */

import { create } from 'zustand'
import type {
  BranchId,
  OrderChangeRequest,
  OrderChangeRequestType,
  OrderFulfillment,
  OrderSource,
  OrderStatus,
  OrderTableRow,
  PaymentStatus,
} from '../types/orders'
import {
  emitOrderAssigned,
  emitOrderCreated,
  emitOrderDelivered,
  emitOrderStatusChanged,
  emitOrderUpdated,
  evaluateOrderPriorityAndEmitAlerts,
} from '../core/events/eventService'

/**
 * @description Input payload used when adding a new order from the intake sheet.
 * This is kept for backward compatibility with existing UI components.
 */
export interface AddOrderFromDraftInput {
  /** Branch context for the new order. */
  branch: BranchId
  /** Customer display name. */
  customerName: string
  /** How the order was created (walk-in vs admin-created). */
  orderType: 'walk_in' | 'admin_created'
  /** Delivery vs pickup fulfillment. */
  fulfillmentType: OrderFulfillment
  /** Normalized deposit amount in IDR. */
  depositAmount: number
  /** Optional internal note from the intake form. */
  notes: string | null
}

/**
 * @description Input when creating a new order in the data layer.
 * This extends the legacy AddOrderFromDraftInput with an explicit total.
 */
export interface CreateOrderInput extends AddOrderFromDraftInput {
  /** Total order value in IDR. */
  totalIdr: number
  /** Source channel for this order (defaults are inferred in UI if omitted). */
  source?: OrderSource
  /** Product / item name for this order (defaults to a generic label if omitted).
   * Only used for custom/legacy items with no catalog link — pass productId
   * instead whenever the item comes from the Catalog. */
  productName?: string
  /** Catalog product id this order line references (single source of truth
   * for name/SKU/category/price/image — see resolveOrderProductDisplay). */
  productId?: string
  /** Optional Catalog variant id (size/color) within productId. */
  variantId?: string
  /** ETA label formatted for UI. */
  etaLabel?: string
  /** ETA date in YYYY-MM-DD format for filtering. */
  etaDate?: string
  /** Optional greeting-card / gift message to include with the order. */
  giftMessage?: string
  /** Optional delivery address (delivery orders only). */
  deliveryAddress?: string
  /** Optional courier delivery instructions (delivery orders only). */
  deliveryInstructions?: string
  /** Optional promo code applied to this order. */
  promoCode?: string
}

/**
 * @description Internal store state for Orders data.
 */
interface OrdersStoreState {
  /** All orders known to the system (mock seed + created during the session). */
  orders: OrderTableRow[]
  /** Per-branch running sequence used to generate human-friendly order numbers. */
  lastSequence: Record<BranchId, number>
  /**
   * @description Creates a new order from a structured input and returns the created row.
   */
  createOrder: (input: CreateOrderInput) => OrderTableRow
  /**
   * @description Legacy helper kept for compatibility with existing UI.
   * Uses createOrder under the hood with totalIdr=0.
   */
  addOrderFromDraft: (input: AddOrderFromDraftInput) => OrderTableRow
  /**
   * @description Updates the status of an existing order. Normally stamps
   * `completedAt` to now when `status` enters a finished state (ready /
   * delivered / picked_up). Pass `completedAtOverride` to set `completedAt`
   * to an exact value instead — used by the quick-advance Undo action to
   * restore the order's original `completedAt` rather than re-stamping it
   * to the moment Undo was clicked.
   */
  updateOrderStatus: (
    orderNumber: string,
    status: OrderStatus,
    completedAtOverride?: string,
  ) => void
  /**
   * @description Assigns or clears a florist on an order.
   */
  assignFlorist: (orderNumber: string, florist: string | undefined) => void
  /**
   * @description Updates payment status (and optionally total value) of an order.
   */
  updatePayment: (params: {
    orderNumber: string
    paymentStatus: PaymentStatus
    totalIdr?: number
  }) => void
  /**
   * @description Updates an order's fulfillment type (delivery/pickup).
   * Dedicated store method so `fulfillment` is a base-store field with a
   * single writer, same reasoning as updateOrderStatus/updatePayment — see
   * OrderDetailsPanel.handleSaveChanges for why fulfillment must not be
   * written through the runtime patch layer instead.
   */
  setOrderFulfillment: (orderNumber: string, fulfillment: OrderFulfillment) => void
  /**
   * @description Called right after Admin/Owner saves the edit an approved
   * change request unlocked. Does two things:
   * 1. Clears `editUnlocked` so the one-time unlock window closes again
   *    immediately — the order re-locks since it's still finished.
   * 2. If the order had already been finance-verified, resets
   *    `financeVerified` (and the verify metadata) back to unverified — the
   *    revision may have changed the total/status/etc, so the numbers
   *    Finance previously signed off on are no longer what's on the order.
   *    This puts the order back into the pending-verification queue (see
   *    isPendingFinanceVerification) so Finance re-verifies the revised
   *    version rather than the edit silently riding on the old approval.
   *    No-op on this second part if the order was never verified yet.
   */
  finalizeUnlockedEdit: (orderNumber: string) => void
  /**
   * @description Finance/Owner verifies an order one by one. Once verified,
   * the order is locked from direct edits/void by anyone else — see
   * financeOrderDomain.canDirectlyEditOrder. Only ever moves false → true;
   * un-verifying isn't supported (verified orders can only be changed via
   * an approved change request).
   */
  verifyOrderFinance: (orderNumber: string, actor: string) => void
  /**
   * @description Finance/Owner rejects an order in the verification queue —
   * flags it as not payable/settleable as recorded. financeVerified stays
   * false, so it never counts as confirmed revenue, and the order drops out
   * of the pending-verification queue (see isPendingFinanceVerification).
   */
  rejectOrderFinance: (orderNumber: string, actor: string, note?: string) => void
  /**
   * @description Finance/Owner marks an order for review — a soft flag for
   * "needs a closer look" without deciding verify/reject yet. The order
   * stays in the pending-verification queue either way.
   */
  markOrderForFinanceReview: (
    orderNumber: string,
    actor: string,
    note?: string,
  ) => void
  /**
   * @description Admin submits an edit or cancellation request on a locked
   * (finished) order for Finance/Owner to review. Requires a reason.
   * Overwrites any previous unresolved request on the same order. Carries
   * no proposed field changes — for 'edit' requests, approval only unlocks
   * the order for Admin/Owner to then make the actual edit (see
   * approveChangeRequest / editUnlocked).
   */
  submitChangeRequest: (params: {
    orderNumber: string
    type: OrderChangeRequestType
    reason: string
    requestedBy: string
  }) => void
  /**
   * @description Finance/Owner approves a pending change request.
   * - 'cancel': voids the order immediately.
   * - 'edit': applies no changes itself — sets `editUnlocked: true` so
   *   Admin/Owner can make the actual edit afterward through the normal
   *   edit form (OrderDetailsPanel clears the flag again once that edit is
   *   saved, so the unlock is single-use).
   * Clears the pending request either way.
   */
  approveChangeRequest: (orderNumber: string, actor: string) => void
  /**
   * @description Finance/Owner rejects a pending change request: order is
   * left exactly as-is, the request is cleared, and the rejection is logged.
   */
  rejectChangeRequest: (
    orderNumber: string,
    actor: string,
    rejectionNote?: string,
  ) => void
}

/**
 * @description Maps branch ids to the order number prefix.
 */
const BRANCH_CODE_MAP: Record<BranchId, string> = {
  Kedamaian: 'KDM',
  Pahoman: 'PHM',
}

/**
 * @description Derives an initial status for a new order based on its origin.
 */
const deriveInitialStatus = (
  orderType: 'walk_in' | 'admin_created',
): OrderStatus =>
  orderType === 'walk_in' ? 'confirmed' : 'pending_verification'

/**
 * @description Derives a payment status from the deposit and total amount.
 */
const derivePaymentStatus = (
  depositAmount: number,
  totalIdr: number,
): PaymentStatus => {
  if (totalIdr <= 0) {
    return depositAmount <= 0 ? 'unpaid' : 'partial'
  }
  if (depositAmount <= 0) return 'unpaid'
  if (depositAmount < totalIdr) return 'partial'
  return 'paid'
}

/**
 * @description Formats a creation timestamp label in a compact Indonesian style.
 */
const formatCreatedAtLabel = (date: Date): string => {
  const formatter = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  // Replace the comma with a separator dot to match the design.
  return formatter.format(date).replace(',', ' ·')
}

/**
 * @description Initial demo orders used across Orders, Dashboard, and CRM.
 * In a real app this would come from the backend.
 */
const INITIAL_ORDERS: OrderTableRow[] = [
  {
    orderNumber: 'KDM-2026-0142',
    customerName: 'Ibu Sari Wulandari',
    productName: 'Anniversary Bouquet',
    productId: 'flower_box_premium',
    source: 'walk_in',
    fulfillment: 'delivery',
    status: 'processing',
    florist: 'Dina',
    totalIdr: 450_000,
    branch: 'Kedamaian',
    paymentStatus: 'partial',
    createdAtLabel: '03 Jul 2026 · 09.10',
    etaLabel: 'Today · 11.30',
    etaDate: '2026-07-04',
    internalNote: 'Anniversary bouquet, prefers white roses.',
  },
  {
    orderNumber: 'KDM-2026-0143',
    customerName: 'Nadia Kusuma',
    productName: 'Premium Rose Arrangement',
    source: 'whatsapp',
    fulfillment: 'delivery',
    status: 'delivering',
    florist: 'Rudi',
    totalIdr: 750_000,
    branch: 'Kedamaian',
    paymentStatus: 'paid',
    createdAtLabel: '03 Jul 2026 · 08.40',
    etaLabel: 'Today · 10.00',
    etaDate: '2026-07-04',
    internalNote: 'Premium arrangement, evening delivery okay.',
  },
  {
    orderNumber: 'KDM-2026-0144',
    customerName: 'Walk-in customer',
    productName: 'Simple Bouquet',
    productId: 'hand_bouquet_classic',
    source: 'walk_in',
    fulfillment: 'pickup',
    status: 'confirmed',
    florist: undefined,
    totalIdr: 250_000,
    branch: 'Kedamaian',
    paymentStatus: 'unpaid',
    createdAtLabel: '03 Jul 2026 · 07.55',
    etaLabel: 'Today · 12.00',
    etaDate: '2026-07-04',
    internalNote: 'Simple bouquet.',
  },
  {
    orderNumber: 'PHM-2026-0099',
    customerName: 'Bpk. Andra Yusuf',
    productName: 'Standing Flower Set',
    source: 'whatsapp',
    fulfillment: 'delivery',
    status: 'pending_verification',
    florist: undefined,
    totalIdr: 1_200_000,
    branch: 'Pahoman',
    paymentStatus: 'unpaid',
    createdAtLabel: '02 Jul 2026 · 16.20',
    etaLabel: 'Tomorrow · 10.00',
    etaDate: '2026-07-05',
    internalNote: 'Office event, 3 standing flowers.',
  },
  {
    orderNumber: 'PHM-2026-0100',
    customerName: 'Citra Ayu',
    productName: 'Birthday Bouquet',
    source: 'customer_app',
    fulfillment: 'pickup',
    status: 'delivered',
    florist: 'Maya',
    totalIdr: 320_000,
    branch: 'Pahoman',
    paymentStatus: 'paid',
    createdAtLabel: '01 Jul 2026 · 14.05',
    etaLabel: '01 Jul 2026 · 16.00',
    etaDate: '2026-07-01',
    internalNote: 'Birthday bouquet.',
  },
  {
    orderNumber: 'KDM-2026-0141',
    customerName: 'Ibu Melati',
    productName: 'Sympathy Bouquet',
    source: 'whatsapp',
    fulfillment: 'delivery',
    status: 'cancelled',
    florist: undefined,
    totalIdr: 380_000,
    branch: 'Kedamaian',
    paymentStatus: 'refund_pending',
    createdAtLabel: '30 Jun 2026 · 11.20',
    etaLabel: '30 Jun 2026 · 15.00',
    etaDate: '2026-06-30',
    internalNote: 'Customer cancelled, refund in progress.',
  },
  // The six orders below were merged in from a second, independent mock
  // dataset (src/data/mockOrdersData.ts) that duplicated Orders' source of
  // truth and — worse — reused two of these same order numbers with
  // different data (KDM-2026-0142 / KDM-2026-0141 above), which several
  // dashboards were concatenating without dedup and silently double-
  // counting. That file has been removed; this store is now the only place
  // Orders data is seeded from.
  {
    orderNumber: 'PHM-2026-0098',
    customerName: 'Bpk. Andra Yusuf',
    productName: 'Sunflower Basket',
    source: 'walk_in',
    fulfillment: 'pickup',
    status: 'processing',
    florist: 'Rina',
    totalIdr: 190_000,
    branch: 'Pahoman',
    paymentStatus: 'paid',
    createdAtLabel: '04 Jul 2026 · 09.40',
    etaLabel: 'Today · 16.00',
    internalNote: 'Customer will arrive early if rain stops.',
  },
  {
    orderNumber: 'PHM-2026-0096',
    customerName: 'Ibu Wulan Ramadhani',
    productName: 'Table Arrangement',
    source: 'whatsapp',
    fulfillment: 'pickup',
    status: 'ready',
    florist: 'Rina',
    totalIdr: 210_000,
    branch: 'Pahoman',
    paymentStatus: 'unpaid',
    createdAtLabel: '02 Jul 2026 · 08.10',
    etaLabel: 'Today · 09.30',
    internalNote:
      'Bouquet ready and waiting at the counter · customer running late.',
  },
  {
    orderNumber: 'KDM-2026-0140',
    customerName: 'Bpk. Farhan',
    productName: 'Graduation Bouquet',
    source: 'walk_in',
    fulfillment: 'delivery',
    status: 'delivered',
    florist: 'Dewi',
    totalIdr: 275_000,
    branch: 'Kedamaian',
    paymentStatus: 'paid',
    createdAtLabel: '30 Jun 2026 · 16.20',
    etaLabel: 'Delivered · 18.45',
  },
  {
    orderNumber: 'PHM-2026-0097',
    customerName: 'Ibu Melati',
    productName: 'Birthday Arrangement',
    source: 'customer_app',
    fulfillment: 'delivery',
    status: 'pending_verification',
    florist: undefined,
    totalIdr: 520_000,
    branch: 'Pahoman',
    paymentStatus: 'unpaid',
    createdAtLabel: '01 Jul 2026 · 08.55',
    etaLabel: 'Requested · 19.00',
    internalNote: 'Verify payment and delivery address via WhatsApp.',
  },
  {
    orderNumber: 'PHM-2026-0095',
    customerName: 'Citra Ayu',
    productName: 'Get Well Soon Bouquet',
    source: 'whatsapp',
    fulfillment: 'pickup',
    status: 'cancelled',
    florist: undefined,
    totalIdr: 160_000,
    branch: 'Pahoman',
    paymentStatus: 'refund_pending',
    createdAtLabel: '26 Jun 2026 · 15.10',
    etaLabel: 'Was · 17.00',
    internalNote: 'Customer cancelled · refund request sent to Finance.',
  },
  {
    orderNumber: 'KDM-2026-0138',
    customerName: 'Bpk. Reza',
    productName: 'Condolence Wreath',
    source: 'whatsapp',
    fulfillment: 'delivery',
    status: 'failed',
    florist: 'Dewi',
    totalIdr: 300_000,
    branch: 'Kedamaian',
    paymentStatus: 'refund_pending',
    createdAtLabel: '23 Jun 2026 · 13.25',
    etaLabel: 'Attempted · 19.30',
    internalNote: 'Recipient unreachable · decide refund vs write-off.',
  },
]

/**
 * @description Derives initial lastSequence per branch from a list of orders.
 */
const deriveInitialSequences = (
  orders: OrderTableRow[],
): Record<BranchId, number> => {
  const base: Record<BranchId, number> = {
    Kedamaian: 0,
    Pahoman: 0,
  }

  orders.forEach((order) => {
    const parts = order.orderNumber.split('-')
    const maybeSeq = parts[parts.length - 1]
    const parsed = Number.parseInt(maybeSeq, 10)
    if (!Number.isFinite(parsed)) return

    const current = base[order.branch] ?? 0
    if (parsed > current) {
      base[order.branch] = parsed
    }
  })

  return base
}

/**
 * @description Orders data store implementation.
 * Emits business events via the event service for every mutation.
 */
export const useOrdersStore = create<OrdersStoreState>((set, get) => ({
  orders: INITIAL_ORDERS,
  lastSequence: deriveInitialSequences(INITIAL_ORDERS),

  createOrder: (input: CreateOrderInput) => {
    const now = new Date()
    const currentSequences = get().lastSequence
    const currentSeq = currentSequences[input.branch] ?? 0
    const nextSeq = currentSeq + 1

    const prefix = BRANCH_CODE_MAP[input.branch]
    const orderNumber = `${prefix}-${now.getFullYear()}-${nextSeq
      .toString()
      .padStart(4, '0')}`

    const status = deriveInitialStatus(input.orderType)
    const paymentStatus = derivePaymentStatus(
      input.depositAmount,
      input.totalIdr,
    )

    const newOrder: OrderTableRow = {
      orderNumber,
      customerName: input.customerName,
      productName: input.productName?.trim() || 'Custom order',
      productId: input.productId,
      variantId: input.variantId,
      source:
        input.source ??
        (input.orderType === 'walk_in' ? 'walk_in' : 'whatsapp'),
      fulfillment: input.fulfillmentType,
      status,
      florist: undefined,
      totalIdr: input.totalIdr,
      branch: input.branch,
      paymentStatus,
      createdAtLabel: formatCreatedAtLabel(now),
      etaLabel: input.etaLabel,
      etaDate: input.etaDate,
      internalNote: input.notes ?? undefined,
      giftMessage: input.giftMessage,
      deliveryAddress: input.deliveryAddress,
      deliveryInstructions: input.deliveryInstructions,
      promoCode: input.promoCode,
    }

    set(() => ({
      orders: [newOrder, ...get().orders],
      lastSequence: {
        ...currentSequences,
        [input.branch]: nextSeq,
      },
    }))

    // Emit events after state mutation.
    emitOrderCreated(newOrder)
    evaluateOrderPriorityAndEmitAlerts(newOrder)

    return newOrder
  },

  addOrderFromDraft: (input: AddOrderFromDraftInput) =>
    get().createOrder({
      ...input,
      totalIdr: 0,
    }),

  updateOrderStatus: (orderNumber, status, completedAtOverride) => {
    let previousStatus: OrderStatus | null = null
    let updatedOrder: OrderTableRow | null = null

    // "Finished" from the customer's point of view: ready for pickup,
    // delivered, or picked up. Stamp the real clock time the moment staff
    // advances into one of these so the order list can show when it
    // actually happened instead of the original ETA slot — unless a caller
    // (e.g. quick-advance Undo) passed an explicit completedAtOverride to
    // restore instead of re-stamping.
    const FINISHED_STATUSES: OrderStatus[] = ['ready', 'delivered', 'picked_up']

    set((state) => {
      const orders = state.orders.map((order) => {
        if (order.orderNumber !== orderNumber) {
          return order
        }
        previousStatus = order.status
        updatedOrder = {
          ...order,
          status,
          completedAt:
            completedAtOverride !== undefined
              ? completedAtOverride
              : FINISHED_STATUSES.includes(status)
                ? new Date().toISOString()
                : order.completedAt,
        }
        return updatedOrder
      })

      return { orders }
    })

    if (updatedOrder && previousStatus) {
      emitOrderStatusChanged(updatedOrder, previousStatus, status)
      emitOrderUpdated(updatedOrder, 'Status updated')

      if (status === 'delivered') {
        emitOrderDelivered(updatedOrder)
      }

      evaluateOrderPriorityAndEmitAlerts(updatedOrder)
    }
  },

  assignFlorist: (orderNumber, florist) => {
    let previousFlorist: string | undefined
    let updatedOrder: OrderTableRow | null = null

    set((state) => {
      const orders = state.orders.map((order) => {
        if (order.orderNumber !== orderNumber) {
          return order
        }
        previousFlorist = order.florist
        updatedOrder = { ...order, florist }
        return updatedOrder
      })

      return { orders }
    })

    if (updatedOrder) {
      emitOrderAssigned(updatedOrder, previousFlorist, florist)
      emitOrderUpdated(updatedOrder, 'Florist assignment updated')
    }
  },

  updatePayment: ({ orderNumber, paymentStatus, totalIdr }) => {
    let updatedOrder: OrderTableRow | null = null

    set((state) => {
      const orders = state.orders.map((order) => {
        if (order.orderNumber !== orderNumber) {
          return order
        }
        const nextOrder: OrderTableRow = {
          ...order,
          paymentStatus,
          totalIdr:
            typeof totalIdr === 'number' ? totalIdr : order.totalIdr,
        }
        updatedOrder = nextOrder
        return nextOrder
      })

      return { orders }
    })

    if (updatedOrder) {
      emitOrderUpdated(updatedOrder, 'Payment updated')
      evaluateOrderPriorityAndEmitAlerts(updatedOrder)
    }
  },

  setOrderFulfillment: (orderNumber, fulfillment) => {
    let updatedOrder: OrderTableRow | null = null

    set((state) => {
      const orders = state.orders.map((order) => {
        if (order.orderNumber !== orderNumber || order.fulfillment === fulfillment) {
          return order
        }
        updatedOrder = { ...order, fulfillment }
        return updatedOrder
      })

      return { orders }
    })

    if (updatedOrder) {
      emitOrderUpdated(updatedOrder, 'Fulfillment type updated')
    }
  },

  finalizeUnlockedEdit: (orderNumber) => {
    let updatedOrder: OrderTableRow | null = null
    let wasVerified = false

    set((state) => {
      const orders = state.orders.map((order) => {
        if (order.orderNumber !== orderNumber || !order.editUnlocked) {
          return order
        }
        wasVerified = Boolean(order.financeVerified)
        updatedOrder = {
          ...order,
          editUnlocked: false,
          // Revision may have changed the numbers Finance already signed
          // off on — send it back through verification rather than let the
          // edit ride on the stale approval.
          ...(wasVerified
            ? {
                financeVerified: false,
                financeVerifiedBy: undefined,
                financeVerifiedAt: undefined,
                financeVerificationStatus: undefined,
                financeVerificationNote: undefined,
              }
            : null),
        }
        return updatedOrder
      })

      return { orders }
    })

    if (updatedOrder && wasVerified) {
      emitOrderUpdated(
        updatedOrder,
        'Revised after edit approval — sent back for Finance re-verification',
      )
    }
  },

  verifyOrderFinance: (orderNumber, actor) => {
    let updatedOrder: OrderTableRow | null = null

    set((state) => {
      const orders = state.orders.map((order) => {
        if (order.orderNumber !== orderNumber || order.financeVerified) {
          return order
        }
        updatedOrder = {
          ...order,
          financeVerified: true,
          financeVerifiedBy: actor,
          financeVerifiedAt: new Date().toISOString(),
          financeVerificationStatus: undefined,
          financeVerificationNote: undefined,
        }
        return updatedOrder
      })

      return { orders }
    })

    if (updatedOrder) {
      emitOrderUpdated(updatedOrder, `Verified by Finance · ${actor}`)
    }
  },

  rejectOrderFinance: (orderNumber, actor, note) => {
    let updatedOrder: OrderTableRow | null = null

    set((state) => {
      const orders = state.orders.map((order) => {
        if (order.orderNumber !== orderNumber || order.financeVerified) {
          return order
        }
        updatedOrder = {
          ...order,
          financeVerificationStatus: 'rejected',
          financeVerificationNote: note,
          financeVerificationActor: actor,
          financeVerificationAt: new Date().toISOString(),
        }
        return updatedOrder
      })

      return { orders }
    })

    if (updatedOrder) {
      emitOrderUpdated(
        updatedOrder,
        `Rejected by Finance · ${actor}${note ? `: ${note}` : ''}`,
      )
    }
  },

  markOrderForFinanceReview: (orderNumber, actor, note) => {
    let updatedOrder: OrderTableRow | null = null

    set((state) => {
      const orders = state.orders.map((order) => {
        if (order.orderNumber !== orderNumber || order.financeVerified) {
          return order
        }
        updatedOrder = {
          ...order,
          financeVerificationStatus: 'review',
          financeVerificationNote: note,
          financeVerificationActor: actor,
          financeVerificationAt: new Date().toISOString(),
        }
        return updatedOrder
      })

      return { orders }
    })

    if (updatedOrder) {
      emitOrderUpdated(
        updatedOrder,
        `Marked for review by Finance · ${actor}${note ? `: ${note}` : ''}`,
      )
    }
  },

  submitChangeRequest: ({ orderNumber, type, reason, requestedBy }) => {
    let updatedOrder: OrderTableRow | null = null
    const request: OrderChangeRequest = {
      id: `chg_${orderNumber}_${Date.now()}`,
      type,
      reason,
      requestedBy,
      requestedAt: new Date().toISOString(),
    }

    set((state) => {
      const orders = state.orders.map((order) => {
        if (order.orderNumber !== orderNumber) {
          return order
        }
        updatedOrder = { ...order, pendingChangeRequest: request }
        return updatedOrder
      })

      return { orders }
    })

    if (updatedOrder) {
      const label = type === 'cancel' ? 'Cancellation' : 'Edit'
      emitOrderUpdated(
        updatedOrder,
        `${label} request submitted by ${requestedBy}: ${reason}`,
      )
    }
  },

  approveChangeRequest: (orderNumber, actor) => {
    let updatedOrder: OrderTableRow | null = null
    let request: OrderChangeRequest | undefined

    set((state) => {
      const orders = state.orders.map((order) => {
        if (order.orderNumber !== orderNumber || !order.pendingChangeRequest) {
          return order
        }
        request = order.pendingChangeRequest

        if (request.type === 'cancel') {
          updatedOrder = {
            ...order,
            status: 'cancelled' as OrderStatus,
            pendingChangeRequest: undefined,
          }
        } else {
          // 'edit': no field changes applied here — just lift the lock so
          // Admin/Owner can make the actual edit through the normal edit
          // form. OrderDetailsPanel.handleSaveChanges clears editUnlocked
          // again once that edit is saved.
          updatedOrder = {
            ...order,
            editUnlocked: true,
            pendingChangeRequest: undefined,
          }
        }
        return updatedOrder
      })

      return { orders }
    })

    if (updatedOrder && request) {
      if (request.type === 'cancel') {
        emitOrderUpdated(
          updatedOrder,
          `Cancellation request approved by ${actor} (requested by ${request.requestedBy})`,
        )
        evaluateOrderPriorityAndEmitAlerts(updatedOrder)
      } else {
        emitOrderUpdated(
          updatedOrder,
          `Edit request approved by ${actor} (requested by ${request.requestedBy}) — unlocked for editing`,
        )
      }
    }
  },

  rejectChangeRequest: (orderNumber, actor, rejectionNote) => {
    let updatedOrder: OrderTableRow | null = null
    let request: OrderChangeRequest | undefined

    set((state) => {
      const orders = state.orders.map((order) => {
        if (order.orderNumber !== orderNumber || !order.pendingChangeRequest) {
          return order
        }
        request = order.pendingChangeRequest
        updatedOrder = { ...order, pendingChangeRequest: undefined }
        return updatedOrder
      })

      return { orders }
    })

    if (updatedOrder && request) {
      const label = request.type === 'cancel' ? 'Cancellation' : 'Edit'
      emitOrderUpdated(
        updatedOrder,
        `${label} request rejected by ${actor}${
          rejectionNote ? `: ${rejectionNote}` : ''
        } (requested by ${request.requestedBy})`,
      )
    }
  },
}))