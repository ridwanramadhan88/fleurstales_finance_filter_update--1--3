/**
 * @file financeOrderDomain.ts
 * @description Domain layer for per-order Finance verification — distinct
 * from financeDomain.ts (which covers the general income/expense ledger).
 *
 * Business rules encoded here:
 * - Finance (and Owner) verify orders one by one. An order is locked from
 *   direct Admin/Owner edits from the moment it finishes its fulfillment
 *   pipeline (delivered/picked_up) — not only after Finance has verified
 *   it — since it's sitting in Finance's queue the whole time either way,
 *   and an uncoordinated edit during that window would change the numbers
 *   Finance is looking at without Finance seeing the update. Only Finance
 *   can edit or void a locked order directly.
 * - Admin and Owner can only submit an edit or cancellation *request* on a
 *   locked order, with a required reason, for Finance to review.
 * - For 'cancel' requests, Finance approving voids the order directly.
 * - For 'edit' requests, Finance approving does NOT apply any changes
 *   itself — it sets `editUnlocked: true`, letting Admin/Owner make the
 *   actual edit afterward through the normal edit form (which writes
 *   straight to the order and always shows correctly in the Finance list).
 *   The order re-locks automatically the moment that edit is saved. If the
 *   order had already been finance-verified before the request, saving
 *   that edit also resets `financeVerified` back to false (see
 *   ordersStore.finalizeUnlockedEdit) — the revision may have changed the
 *   numbers Finance already signed off on, so it drops back into the
 *   pending-verification queue for Finance to re-check rather than keeping
 *   a stale approval.
 * - Revenue is "confirmed" only for finance-verified orders; everything
 *   else is "pending" revenue, no matter its payment/order status.
 *
 * This file is PURE and has no side effects: no React/UI imports, no
 * direct store mutations, fully deterministic based on inputs.
 */

import type { OrderTableRow } from '../types/orders'
import type { UserRole } from '../store/userStore'

/**
 * @description Roles allowed to verify an order (or resolve a pending
 * change request) in the Finance verification queue. Owner retains
 * oversight here even though Owner can no longer edit a locked order
 * directly — see EDIT_LOCK_OVERRIDE_ROLES below. This is a deliberate,
 * narrow exception to Owner's section-level 'view' grade on 'finance' in
 * config/permissions.ts (see the AccessLevel doc comment there) — it does
 * NOT extend to other finance mutations like ledger entries or payment
 * settings, which must still be gated by canEditSection(role, 'finance').
 */
const FINANCE_LOCK_OVERRIDE_ROLES: UserRole[] = ['finance', 'owner']

/**
 * @description Roles allowed to directly edit or void/cancel an order that
 * is currently locked (finished, and not under an active edit-unlock — see
 * isOrderLocked). Everyone else — including Owner and Admin — must go
 * through the change-request flow instead (see canSubmitChangeRequest).
 * Only Finance can act on a locked order directly.
 */
const EDIT_LOCK_OVERRIDE_ROLES: UserRole[] = ['finance']

/**
 * @description Whether a role can directly verify an order in Finance.
 */
export const canVerifyOrder = (role: UserRole): boolean =>
  FINANCE_LOCK_OVERRIDE_ROLES.includes(role)

/**
 * @description Whether a role can directly edit or void/cancel an order
 * that has already been verified by Finance. Admin and Owner must submit a
 * change request instead — see canSubmitChangeRequest.
 */
export const canEditVerifiedOrder = (role: UserRole): boolean =>
  EDIT_LOCK_OVERRIDE_ROLES.includes(role)

/**
 * @description Whether a role can submit an edit/cancellation request for
 * Finance to review. Modeled distinctly from canEditVerifiedOrder so the
 * "submit for review" capability can be granted to Admin/Owner without also
 * granting direct edit rights on locked orders.
 */
export const canSubmitChangeRequest = (role: UserRole): boolean =>
  role === 'admin' || role === 'owner'

/**
 * @description Whether a role can approve/reject a pending change request.
 * Same roles as direct verification — Finance and Owner.
 */
export const canResolveChangeRequest = (role: UserRole): boolean =>
  FINANCE_LOCK_OVERRIDE_ROLES.includes(role)

/**
 * @description Order statuses that represent a completed order — the
 * fulfillment pipeline has been fully advanced by Admin/Owner (delivered
 * for delivery orders, picked up for pickup orders). Finance only takes
 * verify/reject action on orders once they reach this state: verifying an
 * order that's still in progress would mean confirming revenue before the
 * order (and its final total) is actually settled.
 */
const FINISHED_ORDER_STATUSES: OrderTableRow['status'][] = ['delivered', 'picked_up']

/**
 * @description Whether an order has finished its fulfillment pipeline
 * (delivered / picked up) and is therefore eligible to enter Finance's
 * order verification queue. Cancelled/failed orders are excluded — they
 * carry no revenue to verify — as are any orders still in progress.
 */
export const isOrderFinished = (order: OrderTableRow): boolean =>
  FINISHED_ORDER_STATUSES.includes(order.status)

/**
 * @description Whether the given order is currently locked from direct
 * Admin/Owner edits.
 *
 * The lock now triggers the moment an order finishes its fulfillment
 * pipeline (delivered / picked_up) — *not* only once Finance has verified
 * it. Reasoning: once an order is sitting in Finance's verification queue,
 * an uncoordinated Admin edit changes the very numbers Finance is looking
 * at without Finance ever seeing the update (this was bug: "admin edits a
 * finished-but-not-yet-verified order and the change never reaches the
 * Finance list"). Locking at "finished" instead of "verified" closes that
 * gap — Admin must go through the change-request flow the whole time the
 * order is sitting in that queue, verified or not.
 *
 * `editUnlocked` is a one-time exemption: once Finance approves an 'edit'
 * change request, this order is treated as unlocked so Admin can make the
 * actual edit — see canDirectlyEditOrder.
 */
export const isOrderLocked = (order: OrderTableRow): boolean =>
  isOrderFinished(order) && !order.editUnlocked

/**
 * @description Determines whether `role` may directly edit or void this
 * specific order right now (not accounting for other unrelated guards like
 * terminal status). Orders that haven't finished their fulfillment pipeline
 * yet can be edited by anyone with normal Orders edit access — this
 * function only enforces the finished-order lock. Once locked,
 * `order.editUnlocked` (set by an approved edit request) is the only way
 * back in for Admin/Owner short of being Finance.
 */
export const canDirectlyEditOrder = (
  order: OrderTableRow,
  role: UserRole,
): boolean => {
  if (!isOrderLocked(order)) return true
  return canEditVerifiedOrder(role)
}

/** @description Whether an order currently has an unresolved change request. */
export const hasPendingChangeRequest = (order: OrderTableRow): boolean =>
  Boolean(order.pendingChangeRequest)

/**
 * @description Whether an order is currently eligible for first-time
 * Finance verification: it must be finished (delivered/picked up), not
 * already verified, and not already rejected. Orders marked for review stay
 * in this bucket too — "review" is a soft flag, not a terminal decision, so
 * the order keeps showing up until Finance verifies or rejects it. This is

 * the single source of truth for what populates the "Order list (finished)"
 * verification queue.
 */
export const isPendingFinanceVerification = (order: OrderTableRow): boolean =>
  isOrderFinished(order) &&
  !order.financeVerified &&
  order.financeVerificationStatus !== 'rejected'

/**
 * @description Whether an order has been flagged by Finance for a closer
 * look later, without a verify/reject decision yet.
 */
export const isMarkedForFinanceReview = (order: OrderTableRow): boolean =>
  order.financeVerificationStatus === 'review'

/**
 * @description Whether Finance has rejected this order outright.
 */
export const isRejectedByFinance = (order: OrderTableRow): boolean =>
  order.financeVerificationStatus === 'rejected'

/**
 * @description Revenue confidence bucket for a single order, driven purely
 * by finance verification — independent of order/payment status. Used by
 * revenueDomain to split "confirmed" vs "pending" revenue.
 */
export type RevenueConfidence = 'confirmed' | 'pending'

/**
 * @description Classifies an order's revenue as 'confirmed' (Finance has
 * verified it) or 'pending' (not yet verified — awaiting review).
 */
export const getRevenueConfidence = (order: OrderTableRow): RevenueConfidence =>
  order.financeVerified ? 'confirmed' : 'pending'
