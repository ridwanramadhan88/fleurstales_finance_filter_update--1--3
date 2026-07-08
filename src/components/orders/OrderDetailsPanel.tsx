/**
 * @file OrderDetailsPanel.tsx
 * @description Order details drawer (the "Admin Control Center" for a single
 * order): critical summary, fulfillment/payment/notes editing, and the
 * activity timeline. Split out of OrdersTableView.tsx, which had grown to
 * include both the table/card list AND this ~900-line panel in one file.
 * Rendered by OrdersTableView when a row/card is clicked; shares label maps
 * and helpers with it via ordersTableShared.tsx, and writes through the same
 * runtime store so the TV Dashboard stays in sync.
 */

import type { FC } from 'react'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  CheckCheck,
  Clock,
  Copy,
  MapPin,
  MessageCircle,
  MoreVertical,
  Pencil,
  ShieldCheck,
  Smartphone,
  Truck,
  User,
  X,
  XCircle,
} from 'lucide-react'
import type {
  OrderFulfillment,
  OrderSource,
  OrderStatus,
  OrderTableRow,
  PaymentStatus,
} from '../../types/orders'
import {
  useOrderRuntimeStore,
  type OrderActivityEvent,
} from '../../store/orderRuntimeStore'
import { useOrdersStore } from '../../store/ordersStore'
import { useCatalogStore } from '../../store/catalogStore'
import { useCustomerStore } from '../../store/customerStore'
import { resolveOrderProductDisplay } from '../../domain/catalogDomain'
import { useUserStore } from '../../store/userStore'
import { canEditSection } from '../../config/permissions'
import {
  canDirectlyEditOrder,
  canResolveChangeRequest,
  canSubmitChangeRequest,
  canVerifyOrder,
  isOrderLocked,
  isPendingFinanceVerification,
} from '../../domain/financeOrderDomain'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select'
import { StatusChip } from '../ui/chip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'
import { useDismissableModal } from '../../hooks/useDismissableModal'
import { FloristAssignDialog } from './FloristAssignDialog'
import { DatePickerField, TimeSelectField } from '../ui/date-time-field'
import { toast } from '../../hooks/use-toast'
import {
  STATUS_LABELS,
  STATUS_ICONS,
  STATUS_STAGE_STYLE,
  SOURCE_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_CHIP_TONE,
  URGENCY_CHIP,
  getOrderStatusOptionsForFulfillment,
  ORDER_SOURCE_OPTIONS,
  FULFILLMENT_OPTIONS,
  PAYMENT_STATUS_OPTIONS,
  getNextStatus,
  advanceOrderStatus,
  pickRandomFlorist,
  getOrderUrgency,
  formatOrderEtaLabel,
  getDisplayEtaLabel,
  formatIdrText,
  EMPTY_ACTIVITIES,
  parseOrderDateString,
  getOrderTimeString,
  isFutureOrder,
  buildReadyForPickupMessage,
  buildWhatsAppLink,
  QUICK_ACTION_BUTTON_STYLE,
  getQuickActionLabel,
  isPaymentOverdue,
  STATUS_GROUP_FROM_STATUS,
} from './ordersTableShared'

/**
 * @description Local editable draft for order details inside the detail panel.
 */
interface OrderEditDraft {
  customerName: string
  productName: string
  florist: string
  source: OrderSource
  fulfillment: OrderFulfillment
  status: OrderStatus
  paymentStatus: PaymentStatus
  totalIdrText: string
  etaDate: string
  etaTime: string
  internalNote: string
  giftMessage: string
}

/**
 * @description Builds a local editable draft from a full order row.
 */
const buildDraftFromOrder = (order: OrderTableRow): OrderEditDraft => ({
  customerName: order.customerName,
  productName: order.productName ?? '',
  florist: order.florist ?? '',
  source: order.source,
  fulfillment: order.fulfillment,
  status: order.status,
  paymentStatus: order.paymentStatus,
  totalIdrText: order.totalIdr.toString(),
  etaDate: parseOrderDateString(order) ?? '',
  etaTime: getOrderTimeString(order),
  internalNote: order.internalNote ?? '',
  giftMessage: order.giftMessage ?? '',
})

/**
 * @description Lightweight panel for showing and editing full order details when a row/card is clicked.
 * Acts as the Admin Control Center for a single order:
 * - Critical summary (ID, status, urgency, customer).
 * - Fulfillment, payment, and operational notes.
 * - Activity timeline with timestamp and actor.
 * All updates go through the shared runtime store so the TV Dashboard stays in sync.
 */
export const OrderDetailsPanel: FC<{
  order: OrderTableRow
  onClose: () => void
  formatter: Intl.NumberFormat
}> = ({ order, onClose, formatter }) => {
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState<OrderEditDraft>(() =>
    buildDraftFromOrder(order),
  )
  // Post-advance action modal: shown right after a status click that needs a
  // follow-up (Ready → send WhatsApp pickup notice, Delivering → copy the
  // delivery address for the courier).
  const [actionModal, setActionModal] = useState<'ready' | 'delivering' | null>(null)
  const [addressCopied, setAddressCopied] = useState(false)
  // Florist assignment gate shown before "Next status" actually advances the
  // order — mirrors the same prompt used by the table/card quick-advance
  // buttons in OrdersTableView, so both entry points behave identically.
  const [showFloristPrompt, setShowFloristPrompt] = useState(false)

  const catalogProducts = useCatalogStore((state) => state.products)
  const productDisplay = resolveOrderProductDisplay(catalogProducts, order)
  const customers = useCustomerStore((state) => state.customers)
  const customerPhone = useMemo(
    () => customers.find((customer) => customer.name === order.customerName)?.phone,
    [customers, order.customerName],
  )

  const updateOrder = useOrderRuntimeStore((state) => state.updateOrder)
  const activities = useOrderRuntimeStore(
    (state) => state.activities[order.orderNumber] ?? EMPTY_ACTIVITIES,
  )
  const addActivity = useOrderRuntimeStore((state) => state.addActivity)
  const updateOrderStatus = useOrdersStore((state) => state.updateOrderStatus)
  const currentUserName = useUserStore((state) => state.name)
  const userRole = useUserStore((state) => state.role)
  const hasOrdersEditAccess = canEditSection(userRole, 'orders')

  // Finance lock: once an order is finished (delivered/picked_up) — not
  // only once it's finance-verified — only Finance can edit or void it
  // directly. Admin/Owner (and anyone else with ordinary Orders edit
  // access) must submit a change request instead — see below.
  const locked = isOrderLocked(order)
  const canEdit = hasOrdersEditAccess && canDirectlyEditOrder(order, userRole)
  const canVerify = canVerifyOrder(userRole)
  // Whether Finance/Owner can verify THIS order right now: separate from
  // `locked`, because an order is locked for editing as soon as it's
  // finished — well before it's verified. Gating the Verify action on
  // `locked` would mean it's never available (finished-but-unverified
  // orders are always locked), so this checks the actual verification
  // eligibility instead (finished, not yet verified, not rejected).
  const canVerifyThisOrder = canVerify && isPendingFinanceVerification(order)
  const canRequestChange = locked && !canEdit && canSubmitChangeRequest(userRole)
  const canResolveRequest = canResolveChangeRequest(userRole)
  const hasPendingRequest = Boolean(order.pendingChangeRequest)

  const [isRequestModalOpen, setIsRequestModalOpen] = useState<
    'edit' | 'cancel' | null
  >(null)
  const [requestReason, setRequestReason] = useState('')
  const [rejectionNote, setRejectionNote] = useState('')
  const [isRejecting, setIsRejecting] = useState(false)

  /**
   * @description Syncs local draft when a different order is opened.
   */
  useEffect(() => {
    setIsEditing(false)
    setDraft(buildDraftFromOrder(order))
  }, [order.orderNumber])

  const nextStatus = getNextStatus(order)
  const isOrderFuture = isFutureOrder(order)
  const urgency = getOrderUrgency(order)
  const StatusIcon = STATUS_ICONS[order.status]

  /**
   * @description Whether this order can still be cancelled. Orders that are
   * already terminal (cancelled, failed, delivered, or picked up) shouldn't
   * offer a cancel action — there's nothing left to cancel.
   */
  const isCancellable = !['cancelled', 'failed', 'delivered', 'picked_up'].includes(
    order.status,
  )

  /**
   * @description One-tap cancel available directly from the details panel
   * header, so staff don't have to enter edit mode just to mark an order
   * cancelled. Asks for confirmation first since it's destructive, then
   * reuses the same undo-able toast pattern as the quick-advance actions.
   */
  const handleCancelOrder = () => {
    // Defense in depth: the button is hidden when !canEdit, but guard the
    // mutation path itself too.
    if (!canEdit) return
    if (order.status === 'cancelled') return
    const confirmed = window.confirm(
      `Cancel order for ${order.customerName}? This can be undone from the toast right after.`,
    )
    if (!confirmed) return

    advanceOrderStatus({
      order,
      nextStatus: 'cancelled',
      updateOrderStatus,
      addActivity,
      actorName: currentUserName,
      quick: false,
    })
  }

  /**
   * @description Finance/Owner verifies this order. The order was already
   * locked from direct Admin/Owner edits the moment it finished its
   * fulfillment pipeline (see isOrderLocked) — verifying doesn't change
   * that, it just confirms the revenue as settled.
   */
  const handleVerifyOrder = () => {
    // Defense in depth: the button/menu item is hidden unless
    // canVerifyThisOrder, but guard the mutation path itself too.
    if (!canVerifyThisOrder) return
    useOrdersStore.getState().verifyOrderFinance(order.orderNumber, currentUserName)
    addActivity(order.orderNumber, {
      kind: 'system',
      description: `Order verified by Finance · ${currentUserName}`,
      actor: currentUserName,
    })
    toast({
      title: `${order.orderNumber} verified`,
      description: 'Revenue confirmed. Edits and voids still require Finance.',
    })
  }

  /**
   * @description Finance/Owner approves the pending change request:
   * applies the proposed edits, or cancels the order if it was a
   * cancellation request.
   */
  const handleApproveRequest = () => {
    // Defense in depth: the button is only rendered for canResolveRequest.
    if (!canResolveRequest || !order.pendingChangeRequest) return
    const request = order.pendingChangeRequest
    useOrdersStore.getState().approveChangeRequest(order.orderNumber, currentUserName)
    addActivity(order.orderNumber, {
      kind: 'system',
      description: `${
        request.type === 'cancel' ? 'Cancellation' : 'Edit'
      } request approved by ${currentUserName}`,
      actor: currentUserName,
    })
    toast({
      title: 'Request approved',
      description:
        request.type === 'cancel'
          ? 'Order has been cancelled.'
          : 'Changes have been applied to the order.',
    })
  }

  /**
   * @description Finance/Owner rejects the pending change request: order is
   * left untouched.
   */
  const handleRejectRequest = () => {
    // Defense in depth: the button is only rendered for canResolveRequest.
    if (!canResolveRequest || !order.pendingChangeRequest) return
    useOrdersStore
      .getState()
      .rejectChangeRequest(order.orderNumber, currentUserName, rejectionNote.trim() || undefined)
    addActivity(order.orderNumber, {
      kind: 'system',
      description: `Request rejected by ${currentUserName}${
        rejectionNote.trim() ? `: ${rejectionNote.trim()}` : ''
      }`,
      actor: currentUserName,
    })
    toast({
      title: 'Request rejected',
      description: 'The order was not changed.',
    })
    setIsRejecting(false)
    setRejectionNote('')
  }

  // This panel is only mounted while an order is selected, so it's always
  // "open" for as long as it exists — Escape should close it right away.
  useDismissableModal(true, onClose)

  /**
   * @description Handles field changes inside the edit form.
   */
  const handleDraftChange = <K extends keyof OrderEditDraft>(
    field: K,
    value: OrderEditDraft[K],
  ) => {
    setDraft((previous) => ({
      ...previous,
      [field]: value,
    }))
  }

  /**
   * @description Normalizes a user-entered IDR-like string into a numeric value.
   */
  const parseIdr = (raw: string, fallback: number): number => {
    const numeric = raw.replace(/[^\d]/g, '')
    if (!numeric) return fallback
    const parsed = Number.parseInt(numeric, 10)
    if (Number.isNaN(parsed)) return fallback
    return parsed
  }

  /**
   * @description Admin submits an edit or cancellation request on a
   * finance-verified order. A reason is required; Finance/Owner reviews it
   * separately (see handleApproveRequest / handleRejectRequest above).
   */
  const handleSubmitChangeRequest = () => {
    // Defense in depth: this modal is only opened via buttons gated on
    // canRequestChange.
    if (!canRequestChange || !isRequestModalOpen || !requestReason.trim()) return

    useOrdersStore.getState().submitChangeRequest({
      orderNumber: order.orderNumber,
      type: isRequestModalOpen,
      reason: requestReason.trim(),
      requestedBy: currentUserName,
    })

    addActivity(order.orderNumber, {
      kind: 'system',
      description: `${
        isRequestModalOpen === 'cancel' ? 'Cancellation' : 'Edit'
      } request submitted by ${currentUserName}: ${requestReason.trim()}`,
      actor: currentUserName,
    })

    toast({
      title: 'Request submitted',
      description: 'Finance/Owner will review this request.',
    })

    setIsRequestModalOpen(null)
    setRequestReason('')
    setIsEditing(false)
  }

  /**
   * @description Saves edited fields back into the main Orders store (for domain logic
   * and other views) and uses the runtime store only for UI-only fields.
   */
  const handleSaveChanges = () => {
    // Defense in depth: the Save button is hidden for locked orders, but
    // guard the mutation path itself too.
    if (!canEdit) return
    const total = parseIdr(draft.totalIdrText, order.totalIdr)
    const etaLabel = formatOrderEtaLabel(
      draft.fulfillment,
      draft.etaDate,
      draft.etaTime,
    )

    const ordersApi = useOrdersStore.getState()

    const statusChanged = draft.status !== order.status
    const floristChanged = draft.florist !== (order.florist ?? '')
    const paymentStatusChanged = draft.paymentStatus !== order.paymentStatus
    const totalChanged = total !== order.totalIdr
    const fulfillmentChanged = draft.fulfillment !== order.fulfillment

    // Push core changes into the main Orders store so all dashboards see updates.
    if (statusChanged) {
      ordersApi.updateOrderStatus(order.orderNumber, draft.status)
    }

    if (floristChanged) {
      ordersApi.assignFlorist(
        order.orderNumber,
        draft.florist.trim() ? draft.florist.trim() : undefined,
      )
    }

    if (paymentStatusChanged || totalChanged) {
      ordersApi.updatePayment({
        orderNumber: order.orderNumber,
        paymentStatus: draft.paymentStatus,
        totalIdr: totalChanged ? total : undefined,
      })
    }

    if (fulfillmentChanged) {
      ordersApi.setOrderFulfillment(order.orderNumber, draft.fulfillment)
    }

    // If this order was locked and only editable right now because Finance
    // approved an edit request, close that one-time window the moment this
    // save lands — the order re-locks immediately after (still finished).
    // If it had already been finance-verified, this also resets that
    // verification so the revised order goes back through Finance's queue
    // instead of silently keeping the old sign-off on possibly-changed
    // numbers (see finalizeUnlockedEdit).
    const wasVerifiedBeforeSave = Boolean(order.editUnlocked && order.financeVerified)
    if (order.editUnlocked) {
      ordersApi.finalizeUnlockedEdit(order.orderNumber)
    }

    // Runtime patch layer is used for fields not yet modeled by dedicated store methods
    // (e.g. etaLabel, internalNote, or interim edits). Deliberately excludes
    // status/paymentStatus/totalIdr/fulfillment — those already went through
    // their own store methods above (updateOrderStatus / updatePayment /
    // setOrderFulfillment), which are the source of truth in ordersStore.
    // Duplicating them into a runtime patch here would freeze that value in
    // `patches` forever (patches are never cleared, only merged over the
    // base order on every render), silently overriding any later, fresher
    // change made through any other path (quick-advance, Undo, another
    // save) — which is what was causing orders marked delivered/picked up
    // to never reflect the new status everywhere, including dropping out
    // of the Finance verification queue.
    const patch: Partial<OrderTableRow> = {
      customerName: draft.customerName.trim() || order.customerName,
      productName: productDisplay.isLinkedToCatalog
        ? order.productName
        : draft.productName.trim() || undefined,
      florist: draft.florist.trim() || undefined,
      source: draft.source,
      etaDate: draft.etaDate || undefined,
      etaLabel,
      internalNote: draft.internalNote.trim() || undefined,
      giftMessage: draft.giftMessage.trim() || undefined,
    }

    updateOrder(order.orderNumber, patch)

    const changeMessages: string[] = []

    if (statusChanged) {
      changeMessages.push(
        `Status → ${STATUS_LABELS[draft.status]} (was ${STATUS_LABELS[order.status]})`,
      )
    }
    if (paymentStatusChanged) {
      changeMessages.push(
        `Payment → ${PAYMENT_STATUS_LABELS[draft.paymentStatus]} (was ${
          PAYMENT_STATUS_LABELS[order.paymentStatus]
        })`,
      )
    }
    if (floristChanged) {
      changeMessages.push(
        draft.florist
          ? `Florist assigned → ${draft.florist}`
          : 'Florist unassigned',
      )
    }
    if (fulfillmentChanged) {
      changeMessages.push(
        `Fulfillment → ${draft.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}`,
      )
    }

    if (changeMessages.length > 0) {
      addActivity(order.orderNumber, {
        kind: 'status',
        description: changeMessages.join(' · '),
        actor: currentUserName,
      })
    }

    if (wasVerifiedBeforeSave) {
      addActivity(order.orderNumber, {
        kind: 'system',
        description: 'Revision saved — sent back to Finance for re-verification',
        actor: currentUserName,
      })
      toast({
        title: 'Sent back for re-verification',
        description:
          'This order was already verified, so your revision needs Finance to verify it again.',
      })
    }

    // Saving closes the whole panel (not just edit mode) — staff expect
    // "Save changes" to finish the task and return them to the list.
    onClose()
  }

  /**
   * @description Moving an order into Processing is the point where actual
   * florist work begins, so that's the one transition that pauses to ask
   * who's handling it. Every other status change (Confirmed, Ready,
   * Delivering, etc.) already has a florist on the order by then and just
   * advances immediately — the prompt was previously shown on every step,
   * which meant re-confirming the same florist over and over for no reason.
   */
  const handleMoveToNextStatus = () => {
    // Defense in depth: the button is hidden when !canEdit, but guard the
    // mutation path itself too — same pattern as handleSaveChanges and
    // handleCancelOrder above.
    if (!canEdit) return
    if (!nextStatus) return
    if (nextStatus === 'processing') {
      setShowFloristPrompt(true)
      return
    }
    handleConfirmFloristAdvance(order.florist || pickRandomFlorist())
  }

  /**
   * @description Assigns the chosen florist, then moves the order to its
   * next lifecycle status and logs an activity event.
   */
  const handleConfirmFloristAdvance = (florist: string) => {
    if (!nextStatus) return
    setShowFloristPrompt(false)

    useOrdersStore.getState().assignFlorist(order.orderNumber, florist)

    advanceOrderStatus({
      order: { ...order, florist },
      nextStatus,
      updateOrderStatus,
      addActivity,
      actorName: currentUserName,
      quick: true,
    })

    if (nextStatus === 'ready' && order.fulfillment === 'pickup') {
      // "Ready" only means "ready for customer pickup" on pickup orders —
      // for delivery orders it just means "packed and ready for the
      // courier", so there's no customer-facing WhatsApp notice here; the
      // customer touchpoint for delivery happens later, at Delivering.
      setAddressCopied(false)
      setActionModal('ready')
    } else if (nextStatus === 'delivering') {
      setAddressCopied(false)
      setActionModal('delivering')
    }
  }

  /**
   * @description Formats an activity timestamp for timeline display.
   */
  const formatActivityTime = (event: OrderActivityEvent): string => {
    const date = new Date(event.at)
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  // Horizontal top stepper: same pipeline as the vertical Activity timeline
  // below, condensed into an icon-per-stage row so the order's overall
  // progress reads at a glance without scrolling.
  const isTerminalIssue = order.status === 'cancelled' || order.status === 'failed'
  const horizontalOptions = getOrderStatusOptionsForFulfillment(
    order.fulfillment,
    isOrderFuture,
  ).filter((option) => option.id !== 'cancelled' && option.id !== 'failed')
  const horizontalCurrentIndex = isTerminalIssue
    ? horizontalOptions.length
    : horizontalOptions.findIndex((option) => option.id === order.status)

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/32 backdrop-blur-[2px] sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Order ${order.orderNumber} details`}
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[24px] bg-card p-4 shadow-ios-lg ring-1 ring-border/70 sm:max-h-[84vh] sm:rounded-3xl sm:p-5"
      >
        {/* Critical summary */}
        <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-2xs font-semibold text-muted-foreground/70">
              Order
            </p>
            {!isEditing ? (
              <h2 className="flex items-center gap-2 text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl">
                {order.customerName}
                {STATUS_GROUP_FROM_STATUS[order.status] === 'new' && (
                  <span className="inline-flex shrink-0 items-center rounded-full bg-primary/10 px-2 py-0.5 text-2xs font-semibold uppercase tracking-wide text-primary">
                    New
                  </span>
                )}
              </h2>
            ) : (
              <input
                type="text"
                value={draft.customerName}
                onChange={(event) =>
                  handleDraftChange('customerName', event.target.value)
                }
                className="h-9 w-full max-w-xs rounded-sm border border-border bg-background px-3 text-lg font-semibold text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                placeholder="Customer name"
              />
            )}
            <p className="text-sm font-semibold text-foreground sm:text-base">
              {productDisplay.name}
            </p>
            <p className="text-2xs text-muted-foreground/60">
              {order.orderNumber}
            </p>
            <p className="text-xs text-muted-foreground sm:text-sm">
              {order.branch} · {order.createdAtLabel}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {/* Time-until-delivery/pickup indicator: always colored
                (red under 1h/overdue, yellow under 2h, blue beyond that) so
                it's the one thing here meant to draw the eye. */}
            <StatusChip
              tone={URGENCY_CHIP[urgency].tone}
              className="hidden shrink-0 whitespace-nowrap sm:inline-flex"
            >
              {getDisplayEtaLabel(order) ?? URGENCY_CHIP[urgency].label}
            </StatusChip>

            {/* Mobile: a compact three-dot menu instead of two full-text
                pills, which otherwise ate so much width that the title
                block next to them was squeezed into an ugly, awkwardly
                wrapped column. Desktop has room, so it keeps the explicit
                buttons. */}
            {!isEditing && (canEdit || canVerify || canRequestChange) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-border transition hover:bg-muted hover:text-foreground/90 sm:hidden"
                    aria-label="More order actions"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {canVerifyThisOrder && (
                    <DropdownMenuItem onClick={handleVerifyOrder}>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Verify order
                    </DropdownMenuItem>
                  )}
                  {canEdit && (
                    <DropdownMenuItem onClick={() => setIsEditing(true)}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit details
                    </DropdownMenuItem>
                  )}
                  {canEdit && isCancellable && (
                    <DropdownMenuItem
                      onClick={handleCancelOrder}
                      className="text-destructive focus:text-destructive"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel order
                    </DropdownMenuItem>
                  )}
                  {canRequestChange && !hasPendingRequest && (
                    <DropdownMenuItem onClick={() => setIsRequestModalOpen('edit')}>
                      <Pencil className="h-3.5 w-3.5" />
                      Request edit
                    </DropdownMenuItem>
                  )}
                  {canRequestChange && isCancellable && !hasPendingRequest && (
                    <DropdownMenuItem
                      onClick={() => setIsRequestModalOpen('cancel')}
                      className="text-destructive focus:text-destructive"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Request cancellation
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {/* Desktop: explicit labeled buttons, hidden on mobile in favor
                of the three-dot menu above. Both hidden entirely for
                view-only roles (e.g. Finance) rather than just disabled,
                consistent with how Finance/HR tabs handle their own
                view-only rendering. */}
            {canVerifyThisOrder && (
              <button
                type="button"
                onClick={handleVerifyOrder}
                className="hidden shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-success/30 bg-success/10 px-3 py-1.5 text-xs font-medium text-success shadow-ios-sm transition hover:bg-success/20 sm:inline-flex"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                Verify order
              </button>
            )}
            {order.financeVerified && (
              <span className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-success/10 px-3 py-1.5 text-xs font-medium text-success ring-1 ring-success/20 sm:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                Verified{order.financeVerifiedBy ? ` · ${order.financeVerifiedBy}` : ''}
              </span>
            )}
            {locked && !order.financeVerified && (
              <span className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-warning/10 px-3 py-1.5 text-xs font-medium text-warning ring-1 ring-warning/20 sm:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                Awaiting Finance
              </span>
            )}
            {!isEditing && canEdit && isCancellable && (
              <button
                type="button"
                onClick={handleCancelOrder}
                className="hidden shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-destructive/30 bg-destructive/5 px-3 py-1.5 text-xs font-medium text-destructive shadow-ios-sm transition hover:bg-destructive/10 sm:inline-flex"
              >
                <XCircle className="h-3.5 w-3.5 shrink-0" />
                Cancel order
              </button>
            )}
            {!isEditing && canEdit && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="hidden shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-white shadow-ios-sm transition hover:bg-foreground/90 sm:inline-flex"
              >
                <Pencil className="h-3.5 w-3.5 shrink-0" />
                Edit details
              </button>
            )}
            {!isEditing && canRequestChange && isCancellable && !hasPendingRequest && (
              <button
                type="button"
                onClick={() => setIsRequestModalOpen('cancel')}
                className="hidden shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-destructive/30 bg-destructive/5 px-3 py-1.5 text-xs font-medium text-destructive shadow-ios-sm transition hover:bg-destructive/10 sm:inline-flex"
              >
                <XCircle className="h-3.5 w-3.5 shrink-0" />
                Request cancellation
              </button>
            )}
            {!isEditing && canRequestChange && !hasPendingRequest && (
              <button
                type="button"
                onClick={() => setIsRequestModalOpen('edit')}
                className="hidden shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-white shadow-ios-sm transition hover:bg-foreground/90 sm:inline-flex"
              >
                <Pencil className="h-3.5 w-3.5 shrink-0" />
                Request edit
              </button>
            )}
            {!isEditing && !canEdit && !canRequestChange && !canVerify && (
              <span className="hidden shrink-0 whitespace-nowrap rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground ring-1 ring-border/60 sm:inline-flex">
                View only
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-border transition hover:bg-muted hover:text-foreground/90"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Pending change request banner: shown to Finance/Owner when Admin
            has submitted an edit or cancellation request on this
            (already-verified) order, awaiting approve/reject. */}
        {order.pendingChangeRequest && canResolveRequest && (
          <div className="mb-3 space-y-2 rounded-lg border border-warning/30 bg-warning/10 px-3.5 py-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground">
                  {order.pendingChangeRequest.type === 'cancel'
                    ? 'Cancellation request'
                    : 'Edit request'}{' '}
                  from {order.pendingChangeRequest.requestedBy}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Reason: {order.pendingChangeRequest.reason}
                </p>
              </div>
            </div>
            {isRejecting ? (
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={rejectionNote}
                  onChange={(event) => setRejectionNote(event.target.value)}
                  placeholder="Optional note for rejecting this request"
                  className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRejecting(false)
                      setRejectionNote('')
                    }}
                    className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleRejectRequest}
                    className="cursor-pointer rounded-full bg-destructive px-3 py-1.5 text-xs font-medium text-white shadow-ios-sm hover:bg-destructive/90"
                  >
                    Confirm reject
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRejecting(true)}
                  className="cursor-pointer rounded-full border border-destructive/30 bg-destructive/5 px-3 py-1.5 text-xs font-medium text-destructive shadow-ios-sm hover:bg-destructive/10"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={handleApproveRequest}
                  className="cursor-pointer rounded-full bg-success px-3 py-1.5 text-xs font-medium text-white shadow-ios-sm hover:bg-success/90"
                >
                  Approve
                </button>
              </div>
            )}
          </div>
        )}

        {/* Shown to Admin (or anyone without resolve rights) while their own
            request is awaiting Finance/Owner review — order stays locked
            from further direct edits until it's resolved. */}
        {order.pendingChangeRequest && !canResolveRequest && (
          <div className="mb-3 rounded-lg bg-muted/70 px-3.5 py-2.5 text-xs text-muted-foreground ring-1 ring-border/60">
            {order.pendingChangeRequest.type === 'cancel'
              ? 'Cancellation'
              : 'Edit'}{' '}
            request submitted — awaiting Finance/Owner review.
          </div>
        )}

        {/* Request-reason modal: Admin fills a required reason before
            submitting an edit/cancellation request on a finished order. */}
        {isRequestModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setIsRequestModalOpen(null)}
          >
            <div
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-sm space-y-3 rounded-2xl bg-card p-4 shadow-ios-lg ring-1 ring-border/60"
            >
              <h3 className="text-sm font-semibold text-foreground">
                {isRequestModalOpen === 'cancel'
                  ? 'Request cancellation'
                  : 'Request edit'}
              </h3>
              <p className="text-xs text-muted-foreground">
                This order is finished and locked. Your request will be sent
                to Finance/Owner for review.{' '}
                {isRequestModalOpen === 'cancel'
                  ? 'If approved, the order is cancelled right away.'
                  : "If approved, you'll be able to make the edit yourself — nothing changes until you save it."}
              </p>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground/90">
                  Reason (required)
                </label>
                <textarea
                  value={requestReason}
                  onChange={(event) => setRequestReason(event.target.value)}
                  rows={3}
                  placeholder="Explain why this order needs to change or be cancelled…"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsRequestModalOpen(null)
                    setRequestReason('')
                  }}
                  className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!requestReason.trim()}
                  onClick={handleSubmitChangeRequest}
                  className="cursor-pointer rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-white shadow-ios-sm hover:bg-foreground/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Submit request
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Horizontal status stepper: icon per stage across the top, current
            stage highlighted with its stage color + a soft pulse so it's
            immediately obvious where this order stands right now. Sized down
            on mobile (smaller icons/gaps) so more stages fit before
            scrolling, with extra right padding + a fade hint so a partially
            visible last stage reads as "scroll for more" instead of a
            clipped/broken layout. */}
        {!isTerminalIssue && (
          <div className="relative mb-3 rounded-lg bg-muted/50 ring-1 ring-border/60">
            <div className="px-3 py-3">
              <div className="flex w-full items-center">
                {horizontalOptions.map((option, index) => {
                  const style = STATUS_STAGE_STYLE[option.id]
                  const state: 'done' | 'current' | 'upcoming' =
                    index < horizontalCurrentIndex
                      ? 'done'
                      : index === horizontalCurrentIndex
                        ? 'current'
                        : 'upcoming'
                  const Icon = STATUS_ICONS[option.id]
                  const isLast = index === horizontalOptions.length - 1

                  return (
                    <div
                      key={option.id}
                      className={isLast ? 'flex items-center' : 'flex flex-1 items-center'}
                    >
                      <div className="flex shrink-0 flex-col items-center gap-1">
                        <span
                          className={
                            state === 'current'
                              ? `flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white sm:h-9 sm:w-9 ${style.currentDot}${style.pulse ? ' animate-pulse' : ''}`
                              : state === 'done'
                                ? `flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white sm:h-9 sm:w-9 ${style.doneDot}`
                                : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-border bg-card text-muted-foreground/60 sm:h-9 sm:w-9'
                          }
                        >
                          <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        </span>
                        <span
                          className={
                            state === 'current'
                              ? `whitespace-nowrap text-center text-[10px] font-semibold leading-tight ${style.currentText}`
                              : state === 'done'
                                ? 'whitespace-nowrap text-center text-[10px] font-medium leading-tight text-foreground/70'
                                : 'whitespace-nowrap text-center text-[10px] font-medium leading-tight text-muted-foreground/50'
                          }
                        >
                          {option.label}
                        </span>
                      </div>
                      {!isLast && (
                        <span
                          className={
                            index < horizontalCurrentIndex
                              ? 'mb-4 h-0.5 w-full min-w-[0.5rem] flex-1 rounded-full bg-emerald-500/70'
                              : 'mb-4 h-0.5 w-full min-w-[0.5rem] flex-1 rounded-full bg-border'
                          }
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* NOTE: `overflow-y-auto` alone makes the browser compute overflow-x as
            `auto` too (CSS spec quirk), which clips the box-shadow-based `ring`
            utilities on child sections flush against the right/bottom edge.
            `overflow-x-hidden` plus a hair of padding gives the rings room. */}
        <div className="mt-1 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-0.5 pb-3 pt-0.5 text-sm text-foreground/90 sm:text-sm">
          {/* Desktop: genuine two-column layout instead of a shrunk mobile
              stack — status/customer/product/florist/etc. on the left,
              Activity timeline on the right, since there's unused width in
              the centered modal at sm: today. Mobile stays single column. */}
          <div className="space-y-3 sm:grid sm:grid-cols-5 sm:items-start sm:gap-4 sm:space-y-0">
          <div className="space-y-3 sm:col-span-3">
          {/* Status + payment (business-critical strip): status on the
              left, payment on the right — two related-but-distinct facts
              read more clearly spread across the row than bunched together
              on one side. */}
          <section className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg bg-muted/70 px-3 py-2.5 ring-1 ring-border/60">
            {!isEditing ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-foreground/90">
                  <StatusIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="text-sm font-medium">
                    {STATUS_LABELS[order.status]}
                  </span>
                </span>
                <StatusChip
                  tone={
                    order.paymentStatus === 'unpaid' && !isPaymentOverdue(order)
                      ? 'neutral'
                      : PAYMENT_CHIP_TONE[order.paymentStatus]
                  }
                >
                  {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                </StatusChip>
              </>
            ) : (
              <div className="flex w-full flex-wrap items-center gap-2">
                <div className="flex min-w-[7rem] flex-1 flex-col gap-1">
                  <label className="text-2xs font-semibold text-muted-foreground/70">
                    Status
                  </label>
                  <Select
                    value={draft.status}
                    onValueChange={(value) =>
                      handleDraftChange(
                        'status',
                        value as OrderStatus,
                      )
                    }
                  >
                    <SelectTrigger className="h-9 rounded-sm border-transparent bg-card/80 px-3 text-xs shadow-none ring-1 ring-border/50 sm:text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                    {getOrderStatusOptionsForFulfillment(
                      draft.fulfillment,
                      isOrderFuture,
                    ).map(
                      (option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.label}
                        </SelectItem>
                      ),
                    )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex min-w-[7rem] flex-1 flex-col gap-1">
                  <label className="text-2xs font-semibold text-muted-foreground/70">
                    Payment status
                  </label>
                  <Select
                    value={draft.paymentStatus}
                    onValueChange={(value) =>
                      handleDraftChange(
                        'paymentStatus',
                        value as PaymentStatus,
                      )
                    }
                  >
                    <SelectTrigger className="h-9 rounded-sm border-transparent bg-card/80 px-3 text-xs shadow-none ring-1 ring-border/50 sm:text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                    {PAYMENT_STATUS_OPTIONS.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {option.label}
                      </SelectItem>
                    ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </section>

          {/* Product + price + florist: one "order line" card instead of a
              Customer/Product/Florist grid that repeated the customer name
              already shown in the header above. Price sits directly beside
              the product it belongs to, which is where people actually look
              for it, instead of only in a separate Financial summary card. */}
          <section className="space-y-2.5 rounded-lg bg-card px-3 py-3 ring-1 ring-border/70">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-2xs font-semibold text-muted-foreground/70">
                  Product
                </p>
                {!isEditing ? (
                  <p className="truncate text-sm font-semibold text-foreground sm:text-base">
                    {productDisplay.name || (
                      <span className="font-normal text-muted-foreground/70">Not set</span>
                    )}
                  </p>
                ) : productDisplay.isLinkedToCatalog ? (
                  <div className="space-y-0.5">
                    <p className="truncate text-sm font-semibold text-foreground sm:text-base">
                      {productDisplay.name}
                    </p>
                    <p className="text-xs text-muted-foreground/70">
                      Linked to Catalog — edit name/price in the Catalog module.
                    </p>
                  </div>
                ) : (
                  <input
                    type="text"
                    value={draft.productName}
                    onChange={(event) =>
                      handleDraftChange('productName', event.target.value)
                    }
                    className="h-9 w-full rounded-sm border-transparent bg-background/80 px-3 text-xs text-foreground outline-none ring-1 ring-border/50 placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15 sm:text-sm"
                    placeholder="Product / item name"
                  />
                )}
              </div>
              <div className="shrink-0 space-y-0.5 text-right">
                <p className="text-2xs font-semibold text-muted-foreground/70">
                  Order total
                </p>
                {!isEditing ? (
                  <p className="text-sm font-bold text-foreground sm:text-base">
                    Rp {formatter.format(order.totalIdr)}
                  </p>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground sm:text-sm">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={draft.totalIdrText}
                      onChange={(event) =>
                        handleDraftChange(
                          'totalIdrText',
                          formatIdrText(event.target.value),
                        )
                      }
                      className="h-9 w-28 rounded-sm border-transparent bg-background/80 px-3 text-right text-xs text-foreground outline-none ring-1 ring-border/50 placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15 sm:text-sm"
                      placeholder="0"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="h-px bg-border/60" />

            <div className="flex items-center gap-1.5">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground/70">
                <User className="h-3 w-3" />
              </span>
              <span className="text-2xs font-semibold text-muted-foreground/70">
                Florist
              </span>
              {!isEditing ? (
                <span className="truncate text-sm font-medium text-foreground/90 sm:text-sm">
                  {order.florist ?? (
                    <span className="font-normal text-muted-foreground/70">Not assigned</span>
                  )}
                </span>
              ) : (
                <input
                  type="text"
                  value={draft.florist}
                  onChange={(event) =>
                    handleDraftChange('florist', event.target.value)
                  }
                  className="h-8 flex-1 rounded-sm border-transparent bg-background/80 px-3 text-xs text-foreground outline-none ring-1 ring-border/50 placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15 sm:text-sm"
                  placeholder="Florist name (optional)"
                />
              )}
            </div>
          </section>

          {/* Fulfillment info: Source, Fulfillment method, and Schedule used
              to be three separately-boxed grid cells (each with its own
              label-over-value stack). Regrouped into one icon-chip row per
              the requested "icon and info" pattern — same three facts, read
              as one connected strip instead of three competing boxes. */}
          <section className="space-y-3 rounded-lg bg-card px-3 py-3 ring-1 ring-border/70">
              {!isEditing ? (
                <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      {order.source === 'whatsapp' ? (
                        <MessageCircle className="h-3.5 w-3.5" />
                      ) : (
                        <Smartphone className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 leading-tight">
                      <p className="text-2xs font-semibold text-muted-foreground/70">Source</p>
                      <p className="truncate text-sm font-medium text-foreground/90">{SOURCE_LABELS[order.source]}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      {order.fulfillment === 'delivery' ? (
                        <Truck className="h-3.5 w-3.5" />
                      ) : (
                        <MapPin className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 leading-tight">
                      <p className="text-2xs font-semibold text-muted-foreground/70">Fulfillment</p>
                      <p className="truncate text-sm font-medium text-foreground/90">
                        {order.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}
                      </p>
                    </div>
                  </div>
                  <div className="col-span-2 flex items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 leading-tight">
                      <p className="text-2xs font-semibold text-muted-foreground/70">
                        {order.fulfillment === 'delivery' ? 'Delivery schedule' : 'Pickup schedule'}
                      </p>
                      <p className="text-sm font-medium text-foreground/90">
                        {getDisplayEtaLabel(order) ?? '—'}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-0.5">
                      <p className="text-2xs font-semibold text-muted-foreground/70">
                        Source
                      </p>
                      <Select
                        value={draft.source}
                        onValueChange={(value) =>
                          handleDraftChange('source', value as OrderSource)
                        }
                      >
                        <SelectTrigger className="h-9 w-full rounded-sm border-transparent bg-background/80 px-3 text-xs shadow-none ring-1 ring-border/50 sm:text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                        {ORDER_SOURCE_OPTIONS.map((option) => (
                          <SelectItem key={option.id} value={option.id}>
                            {option.label}
                          </SelectItem>
                        ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-2xs font-semibold text-muted-foreground/70">
                        Fulfillment
                      </p>
                      <Select
                        value={draft.fulfillment}
                        onValueChange={(value) => {
                          const nextFulfillment = value as OrderFulfillment
                          const validStatusIds = getOrderStatusOptionsForFulfillment(
                            nextFulfillment,
                            isOrderFuture,
                          ).map((option) => option.id)
                          setDraft((previous) => ({
                            ...previous,
                            fulfillment: nextFulfillment,
                            // If the current status doesn't make sense for
                            // the new fulfillment type (e.g. "Delivering"
                            // after switching to pickup), fall back to the
                            // earliest shared step instead of leaving an
                            // invalid value.
                            status: validStatusIds.includes(previous.status)
                              ? previous.status
                              : 'processing',
                          }))
                        }}
                      >
                        <SelectTrigger className="h-9 w-full rounded-sm border-transparent bg-background/80 px-3 text-xs shadow-none ring-1 ring-border/50 sm:text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                        {FULFILLMENT_OPTIONS.map((option) => (
                          <SelectItem key={option.id} value={option.id}>
                            {option.label}
                          </SelectItem>
                        ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-2xs font-semibold text-muted-foreground/70">
                      {draft.fulfillment === 'delivery' ? 'Delivery schedule' : 'Pickup schedule'}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="block text-xs font-medium text-muted-foreground">
                          Date
                        </span>
                        <DatePickerField
                          value={draft.etaDate}
                          onChange={(value) => handleDraftChange('etaDate', value)}
                          className="h-10 text-sm"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-xs font-medium text-muted-foreground">
                          Time
                        </span>
                        <TimeSelectField
                          value={draft.etaTime}
                          onChange={(value) => handleDraftChange('etaTime', value)}
                          className="h-10 text-sm"
                        />
                      </label>
                    </div>
                  </div>
                </>
              )}
            </section>

          {/* Greeting card / gift message */}
            <section className="rounded-lg bg-muted px-3 py-2">
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="text-2xs font-semibold text-muted-foreground/70">
                  Greeting card message
                </p>
                {!isEditing && canEdit && (
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline sm:text-xs"
                  >
                    Edit details
                  </button>
                )}
                {!isEditing && canRequestChange && !hasPendingRequest && (
                  <button
                    type="button"
                    onClick={() => setIsRequestModalOpen('edit')}
                    className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline sm:text-xs"
                  >
                    Request edit
                  </button>
                )}
              </div>

              {!isEditing ? (
                <p className="mt-0.5 text-sm text-foreground/90 sm:text-sm">
                  {order.giftMessage ?? 'No gift message for this order.'}
                </p>
              ) : (
                <div className="space-y-1.5">
                  <textarea
                    value={draft.giftMessage}
                    onChange={(event) =>
                      handleDraftChange('giftMessage', event.target.value)
                    }
                    className="min-h-[64px] w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15 sm:text-sm"
                    placeholder="Message to print on the greeting card, if any."
                  />
                </div>
              )}
            </section>

          {/* Promo code (read-only here — managed from Customer data) */}
            {order.promoCode && (
              <section className="rounded-lg bg-primary/10 px-3 py-2">
                <p className="text-2xs font-semibold text-primary/70">
                  Promo code applied
                </p>
                <p className="mt-0.5 text-sm font-semibold text-primary">
                  {order.promoCode}
                </p>
              </section>
            )}

          {/* Operational note */}
            <section className="rounded-lg bg-muted px-3 py-2">
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="text-2xs font-semibold text-muted-foreground/70">
                  Operational note
                </p>
                {!isEditing && canEdit && (
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline sm:text-xs"
                  >
                    Edit details
                  </button>
                )}
                {!isEditing && canRequestChange && !hasPendingRequest && (
                  <button
                    type="button"
                    onClick={() => setIsRequestModalOpen('edit')}
                    className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline sm:text-xs"
                  >
                    Request edit
                  </button>
                )}
              </div>

              {!isEditing ? (
                <p className="mt-0.5 text-sm text-foreground/90 sm:text-sm">
                  {order.internalNote ?? 'No internal note for this order yet.'}
                </p>
              ) : (
                <div className="space-y-1.5">
                  <textarea
                    value={draft.internalNote}
                    onChange={(event) =>
                      handleDraftChange('internalNote', event.target.value)
                    }
                    className="min-h-[64px] w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15 sm:text-sm"
                    placeholder="Add florist instructions, customer context, or follow-ups."
                  />
                </div>
              )}
            </section>

          </div>

          {/* Activity timeline: right column on desktop. Rendered as a
              connected stepper — a single vertical line runs through every
              event, with the most recent one (the order's current state)
              highlighted in primary color so it's immediately clear where
              the order stands right now, rather than a flat, undifferentiated
              list. */}
          <section className="space-y-1 rounded-lg bg-card px-3 py-2 ring-1 ring-border sm:col-span-2">
            <p className="text-2xs font-semibold text-muted-foreground/70">
              Activity timeline
            </p>
            <div className="mt-2">
              {(() => {
                const isTerminalIssue = order.status === 'cancelled' || order.status === 'failed'

                // Full pipeline for this order's fulfillment type (pending →
                // confirmed → processing → ready/delivering → delivered/picked
                // up), excluding the cancelled/failed branch so the happy path
                // reads as a clean sequence of stages.
                const pipelineIds = getOrderStatusOptionsForFulfillment(
                  order.fulfillment,
                  isOrderFuture,
                )
                  .map((option) => option.id)
                  .filter((id) => id !== 'cancelled' && id !== 'failed')

                const currentIndex = isTerminalIssue
                  ? pipelineIds.length
                  : pipelineIds.indexOf(order.status)
                const finalStageId = pipelineIds[pipelineIds.length - 1]

                // Best-effort match of a recorded activity to a given stage,
                // so completed stages can show who did it and when instead of
                // just a label.
                const findActivityFor = (statusId: OrderStatus) =>
                  activities.find((event) =>
                    event.description
                      .toLowerCase()
                      .includes(STATUS_LABELS[statusId].toLowerCase()),
                  )

                const rows = pipelineIds.map((id, index) => {
                  const state: 'done' | 'current' | 'upcoming' =
                    index < currentIndex
                      ? 'done'
                      : index === currentIndex
                        ? 'current'
                        : 'upcoming'

                  const matchedActivity = findActivityFor(id)
                  let timeLabel: string | null = null
                  let actorLabel: string | null = null

                  if (index === 0 && !matchedActivity) {
                    // First stage with no explicit activity logged yet falls
                    // back to the order's creation event.
                    timeLabel = order.createdAtLabel
                    actorLabel = 'System'
                  } else if (matchedActivity) {
                    timeLabel = formatActivityTime(matchedActivity)
                    actorLabel = matchedActivity.actor
                  } else if (state === 'upcoming' && id === finalStageId) {
                    // Nothing's happened yet, but we do know when it's
                    // expected — show that instead of leaving it blank.
                    const eta = getDisplayEtaLabel(order)
                    timeLabel = eta ? `Expected ${eta}` : null
                  }

                  return { id, state, timeLabel, actorLabel }
                })

                if (isTerminalIssue) {
                  const lastActivity = activities[activities.length - 1]
                  rows.push({
                    id: order.status,
                    state: 'current',
                    timeLabel: lastActivity ? formatActivityTime(lastActivity) : null,
                    actorLabel: lastActivity?.actor ?? null,
                  })
                }

                const lastIndex = rows.length - 1

                return rows.map((row, index) => (
                  <div key={row.id} className="relative flex gap-3 pb-5 last:pb-0">
                    {/* Connecting line + dot */}
                    <div className="relative flex w-4 shrink-0 flex-col items-center">
                      <span
                        className={
                          row.state === 'current'
                            ? `z-10 mt-0.5 flex h-3.5 w-3.5 shrink-0 rounded-full ${STATUS_STAGE_STYLE[row.id as OrderStatus].currentDot}${STATUS_STAGE_STYLE[row.id as OrderStatus].pulse ? ' animate-pulse' : ''}`
                            : row.state === 'done'
                              ? `z-10 mt-0.5 flex h-3.5 w-3.5 shrink-0 rounded-full ${STATUS_STAGE_STYLE[row.id as OrderStatus].doneDot}`
                              : 'z-10 mt-0.5 flex h-3.5 w-3.5 shrink-0 rounded-full border-2 border-border bg-card'
                        }
                      />
                      {index < lastIndex && (
                        <span
                          className={
                            row.state === 'upcoming'
                              ? 'mt-1 w-px flex-1 bg-border/60'
                              : 'mt-1 w-px flex-1 bg-border'
                          }
                        />
                      )}
                    </div>
                    {/* min-h reserves room for a stage's optional expanded
                        detail (e.g. a note or address) without breaking the
                        line rhythm above/below it once that's added. */}
                    <div className="min-h-[2.25rem] min-w-0 flex-1 space-y-0.5">
                      <p
                        className={
                          row.state === 'upcoming'
                            ? 'text-xs text-muted-foreground/50'
                            : 'text-xs text-muted-foreground'
                        }
                      >
                        {row.timeLabel
                          ? `${row.timeLabel}${row.actorLabel ? ` · ${row.actorLabel}` : ''}`
                          : '\u00A0'}
                      </p>
                      <p
                        className={
                          row.state === 'current'
                            ? `flex items-center gap-2 text-sm font-semibold ${STATUS_STAGE_STYLE[row.id as OrderStatus].currentText}`
                            : row.state === 'done'
                              ? 'text-sm font-medium text-foreground/80'
                              : 'text-sm font-medium text-muted-foreground/50'
                        }
                      >
                        {pipelineIds[index] &&
                          getOrderStatusOptionsForFulfillment(
                            order.fulfillment,
                            isOrderFuture,
                          ).find((option) => option.id === row.id)?.label}
                        {row.state === 'current' && (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold uppercase tracking-[0.06em] text-primary">
                            Now
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                ))
              })()}
            </div>
          </section>

          </div>
        </div>

        {/* Actions: kept outside the scrollable body (not sticky-within-scroll)
            so it always sits below all content as a fixed dialog footer and
            can never overlap the last row of content while scrolling. */}
        <section className="shrink-0 z-20 isolate -mx-4 -mb-4 flex flex-row flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-4 py-3 shadow-[0_-1px_0_rgba(0,0,0,0.02)] sm:-mx-5 sm:-mb-5 sm:rounded-b-3xl sm:px-5">
            <div className="flex items-center gap-2">
              {isEditing && (
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false)
                    setDraft(buildDraftFromOrder(order))
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full px-5 text-sm font-medium text-muted-foreground transition hover:bg-muted sm:min-h-10 sm:text-xs"
                >
                  Cancel edit
                </button>
              )}
            </div>
            <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
              {!isEditing && (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full px-4 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground sm:min-h-10 sm:text-xs"
                >
                  Close
                </button>
              )}
              {isEditing && (
                <button
                  type="button"
                  onClick={handleSaveChanges}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-foreground px-6 text-sm font-medium text-white shadow-ios-sm transition hover:bg-foreground/90 sm:min-h-10 sm:text-xs"
                >
                  Save changes
                </button>
              )}
              {!isEditing && nextStatus && canEdit && (
                <button
                  type="button"
                  onClick={handleMoveToNextStatus}
                  className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-5 text-sm font-medium shadow-ios-sm transition sm:min-h-10 sm:text-xs ${QUICK_ACTION_BUTTON_STYLE[nextStatus].className}`}
                >
                  Next status: {getQuickActionLabel(nextStatus)}
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              )}
            </div>
          </section>
      </div>

      {showFloristPrompt && nextStatus && (
        <FloristAssignDialog
          order={order}
          nextStatus={nextStatus}
          defaultFlorist={order.florist || pickRandomFlorist()}
          onCancel={() => setShowFloristPrompt(false)}
          onConfirm={handleConfirmFloristAdvance}
        />
      )}

      {/* Follow-up action modal shown right after advancing to "Ready" (send
          the WhatsApp pickup notice) or "Delivering" (copy the delivery
          address for the courier). Stops propagation so a click inside it
          doesn't bubble up and close the details panel underneath. */}
      {actionModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px] sm:items-center"
          onClick={(event) => {
            event.stopPropagation()
            setActionModal(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
            className="animate-sheet-up w-full max-w-md rounded-t-[24px] bg-card p-5 shadow-ios-lg ring-1 ring-border/70 sm:rounded-3xl"
          >
            {actionModal === 'ready' ? (
              <>
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
                    <MessageCircle className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      Order ready — notify customer
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Send the pickup notice on WhatsApp
                      {customerPhone ? ` · ${customerPhone}` : ''}
                    </p>
                  </div>
                </div>
                <div className="rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground/90">
                  {buildReadyForPickupMessage(
                    order.customerName,
                    productDisplay.name,
                    order.branch,
                  )}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setActionModal(null)}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full px-5 text-sm font-medium text-muted-foreground transition hover:bg-muted"
                  >
                    Close
                  </button>
                  <a
                    href={buildWhatsAppLink(
                      customerPhone,
                      buildReadyForPickupMessage(
                        order.customerName,
                        productDisplay.name,
                        order.branch,
                      ),
                    )}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setActionModal(null)}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-emerald-500 px-5 text-sm font-medium text-white shadow-ios-sm transition hover:bg-emerald-600"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Send WhatsApp
                  </a>
                </div>
              </>
            ) : (
              <>
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
                    <Truck className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      Out for delivery — courier address
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Copy the address for the courier
                    </p>
                  </div>
                </div>
                <div className="rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground/90">
                  {order.deliveryAddress ?? 'No delivery address on file for this order.'}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setActionModal(null)}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full px-5 text-sm font-medium text-muted-foreground transition hover:bg-muted"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    disabled={!order.deliveryAddress}
                    onClick={() => {
                      if (!order.deliveryAddress) return
                      navigator.clipboard
                        .writeText(order.deliveryAddress)
                        .then(() => setAddressCopied(true))
                        .catch(() => {
                          toast({ title: 'Could not copy address' })
                        })
                    }}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-emerald-500 px-5 text-sm font-medium text-white shadow-ios-sm transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {addressCopied ? (
                      <>
                        <CheckCheck className="h-3.5 w-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy address
                      </>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

