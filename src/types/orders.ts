/**
 * @file orders.ts
 * @description Shared order-related types used across Orders UI components and stores.
 */

/**
 * @description Supported branch identifiers in the system.
 */
export type BranchId = 'Kedamaian' | 'Pahoman'

/**
 * @description The value driven by the global branch switcher (top bar +
 * sidebar). Extends BranchId with 'All', meaning "don't filter by branch —
 * show data across every branch". Anywhere data is actually scoped to one
 * real branch (e.g. creating a new order), narrow this back to BranchId.
 */
export type BranchFilter = BranchId | 'All'

/**
 * @description All selectable values for the global branch switcher, in
 * display order. Single source of truth so the sidebar and top bar dropdown
 * can't drift out of sync with each other.
 */
export const BRANCH_FILTER_OPTIONS: BranchFilter[] = ['All', 'Kedamaian', 'Pahoman']

/**
 * @description Source of the order (intake channel).
 */
export type OrderSource = 'whatsapp' | 'walk_in' | 'customer_app'

/**
 * @description Fulfillment type for the order.
 */
export type OrderFulfillment = 'delivery' | 'pickup'

/**
 * @description Core order status values used in the table and details views.
 */
export type OrderStatus =
  | 'pending_verification'
  | 'confirmed'
  | 'processing'
  | 'ready'
  | 'delivering'
  | 'delivered'
  | 'picked_up'
  | 'cancelled'
  | 'failed'

/**
 * @description Payment status for the order.
 */
export type PaymentStatus =
  | 'unpaid'
  | 'partial'
  | 'paid'
  | 'refund_pending'
  | 'refunded'

/**
 * @description Shared shape of an order row used in tables, cards, and the details panel.
 */
export interface OrderTableRow {
  /** Human-readable order number. */
  orderNumber: string
  /** Display customer name. */
  customerName: string
  /** Product / item name for this order (e.g. bouquet type). Used only as a
   * fallback label for custom/legacy items with no catalog link — when
   * `productId` is set, always resolve display name/price/category from
   * Catalog via `resolveOrderProductDisplay` instead of reading this field. */
  productName?: string
  /** Catalog product this order line references. Single source of truth for
   * name, SKU, category, price, and image — see resolveOrderProductDisplay. */
  productId?: string
  /** Optional Catalog variant id (size/color) within productId. */
  variantId?: string
  /** Intake source channel. */
  source: OrderSource
  /** Fulfillment type for this order. */
  fulfillment: OrderFulfillment
  /** Current lifecycle status. */
  status: OrderStatus
  /** Optional florist assigned to the order. */
  florist?: string
  /** Order total in IDR (numeric). */
  totalIdr: number
  /** Logical branch this order belongs to. */
  branch: BranchId
  /** Payment status of the order. */
  paymentStatus: PaymentStatus
  /** Human-friendly creation timestamp label. */
  createdAtLabel: string
  /** Optional ETA / delivery slot label. */
  etaLabel?: string
  /** Optional ETA date string in YYYY-MM-DD format for filtering. */
  etaDate?: string
  /** Optional free-form internal note used in the details view. */
  internalNote?: string
  /** Optional greeting-card / gift message to include with the order. */
  giftMessage?: string
  /** Optional delivery address (delivery orders only). */
  deliveryAddress?: string
  /** Optional courier delivery instructions (delivery orders only). */
  deliveryInstructions?: string
  /** Optional promo code applied to this order (from customer's CRM record or manual entry). */
  promoCode?: string
  /** ISO timestamp recorded the moment the order was advanced into a
   * finished state (ready / delivered / picked_up). Used to show the actual
   * completion time on the order list instead of the original ETA, and to
   * tell whether that completion happened after the original ETA (late). */
  completedAt?: string
  /** Whether Finance has verified this order. Once true, the order is
   * locked: only Finance/Owner can edit or void it directly, and revenue
   * only counts this order as "confirmed" (see revenueDomain). Admin can
   * still request an edit/cancellation for review (see pendingChangeRequest). */
  financeVerified?: boolean
  /** Display name of the Finance/Owner user who verified this order. */
  financeVerifiedBy?: string
  /** ISO timestamp of when this order was verified by Finance. */
  financeVerifiedAt?: string
  /** Outcome of Finance's review when it's anything other than a plain
   * verify: 'rejected' means Finance flagged the order as not payable as
   * recorded (financeVerified stays false); 'review' means Finance flagged
   * it for a closer look later without deciding yet (financeVerified stays
   * false). Undefined + financeVerified=false means still awaiting a first
   * decision. Undefined + financeVerified=true means verified normally. */
  financeVerificationStatus?: 'rejected' | 'review'
  /** Optional note Finance left when rejecting or marking this order for
   * review — shown alongside the status in the verification queue. */
  financeVerificationNote?: string
  /** Display name of the Finance/Owner user who last set
   * financeVerificationStatus (rejected / marked for review). */
  financeVerificationActor?: string
  /** ISO timestamp of the last reject / mark-for-review action. */
  financeVerificationAt?: string
  /** An outstanding edit or cancellation request awaiting Finance/Owner
   * review. Applies to any finished order (delivered/picked_up) — the order
   * is locked from direct Admin/Owner edits the moment it finishes its
   * fulfillment pipeline, not just once Finance has verified it. Undefined
   * means there is no pending request. */
  pendingChangeRequest?: OrderChangeRequest
  /** Set when Finance/Owner approves an 'edit' change request: temporarily
   * lifts the finished-order lock so Admin/Owner can go make the actual
   * edit through the normal edit form. Cleared automatically the moment
   * that edit is saved (see OrderDetailsPanel.handleSaveChanges), so the
   * order re-locks immediately after — this window is single-use, not a
   * standing exemption. Undefined/false means the normal lock rule applies. */
  editUnlocked?: boolean
}

/**
 * @description The kind of change an Admin is requesting on an already
 * finance-verified order.
 */
export type OrderChangeRequestType = 'edit' | 'cancel'

/**
 * @description A change request submitted by Admin for Finance/Owner review,
 * required because a finished order can't be edited directly by Admin.
 * 'edit' requests carry no proposed field changes — approving one only
 * unlocks the order for editing (see OrderTableRow.editUnlocked); the
 * actual edit happens afterward, through the normal edit form, so it's
 * always the live values that get saved rather than a diff captured at
 * request time. 'cancel' requests are still applied directly on approval.
 */
export interface OrderChangeRequest {
  /** Unique id for this request. */
  id: string
  /** Whether this is a request to edit, or a cancellation/void request. */
  type: OrderChangeRequestType
  /** Reason given by Admin for the request — required, shown to Finance/Owner. */
  reason: string
  /** Display name of the Admin who submitted the request. */
  requestedBy: string
  /** ISO timestamp the request was submitted. */
  requestedAt: string
}
