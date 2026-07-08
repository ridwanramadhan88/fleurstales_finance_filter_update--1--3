/**
 * @file OrderFinanceReviewSheet.tsx
 * @description Read-only order detail view opened from Finance's
 * verification queues (OrderTransactionVerificationQueue) when a queue row
 * is clicked. Visually mirrors OrderDetailsPanel (the same critical
 * summary, status stepper, product/fulfillment info, notes, and activity
 * timeline) but every field is display-only — no edit controls, no way to
 * change status/payment/notes/etc. The only mutations available are the
 * Verify / Reject / Mark for review actions in the footer, which call the
 * exact same store mutators as the queue row's own buttons, so Finance can
 * inspect the full order and decide without closing the sheet first.
 */

import type { FC } from 'react'
import { useMemo, useState } from 'react'
import {
  Clock,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Truck,
  User,
  X,
} from 'lucide-react'
import type { OrderTableRow } from '../../types/orders'
import { useOrderRuntimeStore } from '../../store/orderRuntimeStore'
import { useOrdersStore } from '../../store/ordersStore'
import { useCatalogStore } from '../../store/catalogStore'
import { resolveOrderProductDisplay } from '../../domain/catalogDomain'
import {
  isPendingFinanceVerification,
  isRejectedByFinance,
} from '../../domain/financeOrderDomain'
import { StatusChip } from '../ui/chip'
import { useDismissableModal } from '../../hooks/useDismissableModal'
import {
  STATUS_LABELS,
  STATUS_ICONS,
  STATUS_STAGE_STYLE,
  SOURCE_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_CHIP_TONE,
  URGENCY_CHIP,
  getOrderStatusOptionsForFulfillment,
  getOrderUrgency,
  getDisplayEtaLabel,
  EMPTY_ACTIVITIES,
  isFutureOrder,
  isPaymentOverdue,
} from '../orders/ordersTableShared'

/**
 * @description Formats a number as Rupiah currency for display.
 */
const formatIdr = (value: number): string => `Rp ${value.toLocaleString('id-ID')}`

/**
 * @description Read-only detail sheet for a single order, shown when a
 * Finance verification queue row is clicked. Every field is display-only —
 * the only mutations available are the Verify / Reject / Mark for review
 * actions surfaced in the footer, identical in effect to the queue row's
 * own buttons, so Finance can decide right after reviewing the full order
 * without closing the sheet first.
 */
export const OrderFinanceReviewSheet: FC<{
  order: OrderTableRow
  onClose: () => void
  /** Whether the current user can verify/reject/mark-for-review directly (Finance/Owner). */
  canVerify: boolean
  /** Display name of the current user, used as the verifying actor. */
  actorName: string
}> = ({ order, onClose, canVerify, actorName }) => {
  const catalogProducts = useCatalogStore((state) => state.products)
  const productDisplay = resolveOrderProductDisplay(catalogProducts, order)
  const activities = useOrderRuntimeStore(
    (state) => state.activities[order.orderNumber] ?? EMPTY_ACTIVITIES,
  )

  const verifyOrderFinance = useOrdersStore((state) => state.verifyOrderFinance)
  const rejectOrderFinance = useOrdersStore((state) => state.rejectOrderFinance)
  const markOrderForFinanceReview = useOrdersStore(
    (state) => state.markOrderForFinanceReview,
  )

  // Note-entry state for Reject / Mark for review, shown inline in the
  // footer — same pattern as the queue row's own action buttons.
  const [actionType, setActionType] = useState<'reject' | 'review' | null>(null)
  const [actionNote, setActionNote] = useState('')

  const closeAction = () => {
    setActionType(null)
    setActionNote('')
  }

  useDismissableModal(true, onClose)

  const isOrderFuture = isFutureOrder(order)
  const urgency = getOrderUrgency(order)
  const StatusIcon = STATUS_ICONS[order.status]
  const wasRejected = isRejectedByFinance(order)
  const isMarkedForReview = order.financeVerificationStatus === 'review'
  // Verification CTAs only make sense while the order is still sitting in
  // the pending-verification queue — once Finance has verified or rejected
  // it, those decisions are final here (matches the queue row's own rules).
  const isPending = isPendingFinanceVerification(order)

  const isTerminalIssue = order.status === 'cancelled' || order.status === 'failed'
  const horizontalOptions = getOrderStatusOptionsForFulfillment(
    order.fulfillment,
    isOrderFuture,
  ).filter((option) => option.id !== 'cancelled' && option.id !== 'failed')
  const horizontalCurrentIndex = isTerminalIssue
    ? horizontalOptions.length
    : horizontalOptions.findIndex((option) => option.id === order.status)

  /**
   * @description Formats an activity timestamp for timeline display.
   */
  const formatActivityTime = (at: string): string => {
    const date = new Date(at)
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const pipelineIds = useMemo(
    () =>
      getOrderStatusOptionsForFulfillment(order.fulfillment, isOrderFuture)
        .map((option) => option.id)
        .filter((id) => id !== 'cancelled' && id !== 'failed'),
    [order.fulfillment, isOrderFuture],
  )

  const findActivityFor = (statusId: (typeof pipelineIds)[number]) =>
    activities.find((event) =>
      event.description.toLowerCase().includes(STATUS_LABELS[statusId].toLowerCase()),
    )

  const currentIndex = isTerminalIssue
    ? pipelineIds.length
    : pipelineIds.indexOf(order.status)
  const finalStageId = pipelineIds[pipelineIds.length - 1]

  const timelineRows = pipelineIds.map((id, index) => {
    const state: 'done' | 'current' | 'upcoming' =
      index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'upcoming'

    const matchedActivity = findActivityFor(id)
    let timeLabel: string | null = null
    let actorLabel: string | null = null

    if (index === 0 && !matchedActivity) {
      timeLabel = order.createdAtLabel
      actorLabel = 'System'
    } else if (matchedActivity) {
      timeLabel = formatActivityTime(matchedActivity.at)
      actorLabel = matchedActivity.actor
    } else if (state === 'upcoming' && id === finalStageId) {
      const eta = getDisplayEtaLabel(order)
      timeLabel = eta ? `Expected ${eta}` : null
    }

    return { id, state, timeLabel, actorLabel }
  })

  if (isTerminalIssue) {
    const lastActivity = activities[activities.length - 1]
    timelineRows.push({
      id: order.status,
      state: 'current',
      timeLabel: lastActivity ? formatActivityTime(lastActivity.at) : null,
      actorLabel: lastActivity?.actor ?? null,
    })
  }

  const lastIndex = timelineRows.length - 1

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/32 backdrop-blur-[2px] sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Order ${order.orderNumber} details (read-only)`}
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[24px] bg-card p-4 shadow-ios-lg ring-1 ring-border/70 sm:max-h-[84vh] sm:rounded-3xl sm:p-5"
      >
        {/* Critical summary */}
        <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="flex items-center gap-1.5 text-2xs font-semibold text-muted-foreground/70">
              Order · view only
            </p>
            <h2 className="text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl">
              {order.customerName}
            </h2>
            <p className="text-sm font-semibold text-foreground sm:text-base">
              {productDisplay.name}
            </p>
            <p className="text-2xs text-muted-foreground/60">{order.orderNumber}</p>
            <p className="text-xs text-muted-foreground sm:text-sm">
              {order.branch} · {order.createdAtLabel}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <StatusChip
              tone={URGENCY_CHIP[urgency].tone}
              className="hidden shrink-0 whitespace-nowrap sm:inline-flex"
            >
              {getDisplayEtaLabel(order) ?? URGENCY_CHIP[urgency].label}
            </StatusChip>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-border transition hover:bg-muted hover:text-foreground/90"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Finance verification banner: what Finance decided (or hasn't yet)
            on this specific order, distinct from the fulfillment stepper
            below. */}
        <div
          className={`mb-3 flex items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 ring-1 ${
            wasRejected
              ? 'bg-destructive/5 ring-destructive/30'
              : order.financeVerified
                ? 'bg-success/5 ring-success/20'
                : isMarkedForReview
                  ? 'bg-warning/5 ring-warning/30'
                  : 'bg-muted/50 ring-border/60'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1.5 text-sm font-medium ${
              wasRejected
                ? 'text-destructive'
                : order.financeVerified
                  ? 'text-success'
                  : isMarkedForReview
                    ? 'text-warning'
                    : 'text-foreground/80'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            {wasRejected
              ? 'Rejected by Finance'
              : order.financeVerified
                ? 'Verified'
                : isMarkedForReview
                  ? 'Marked for review'
                  : 'Awaiting Finance verification'}
            {order.financeVerificationActor ? ` · ${order.financeVerificationActor}` : ''}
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
        </div>
        {order.financeVerificationNote && (
          <p className="-mt-2 mb-3 px-1 text-xs text-muted-foreground">
            Note: {order.financeVerificationNote}
          </p>
        )}

        {/* Horizontal status stepper */}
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

        <div className="mt-1 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-0.5 pb-3 pt-0.5 text-sm text-foreground/90 sm:text-sm">
          <div className="space-y-3 sm:grid sm:grid-cols-5 sm:items-start sm:gap-4 sm:space-y-0">
            <div className="space-y-3 sm:col-span-3">
              {/* Status + payment strip */}
              <section className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg bg-muted/70 px-3 py-2.5 ring-1 ring-border/60">
                <span className="inline-flex items-center gap-1.5 text-foreground/90">
                  <StatusIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="text-sm font-medium">{STATUS_LABELS[order.status]}</span>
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
              </section>

              {/* Product + price + florist */}
              <section className="space-y-2.5 rounded-lg bg-card px-3 py-3 ring-1 ring-border/70">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-2xs font-semibold text-muted-foreground/70">Product</p>
                    <p className="truncate text-sm font-semibold text-foreground sm:text-base">
                      {productDisplay.name || (
                        <span className="font-normal text-muted-foreground/70">Not set</span>
                      )}
                    </p>
                  </div>
                  <div className="shrink-0 space-y-0.5 text-right">
                    <p className="text-2xs font-semibold text-muted-foreground/70">
                      Order total
                    </p>
                    <p className="text-sm font-bold text-foreground sm:text-base">
                      {formatIdr(order.totalIdr)}
                    </p>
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
                  <span className="truncate text-sm font-medium text-foreground/90 sm:text-sm">
                    {order.florist ?? (
                      <span className="font-normal text-muted-foreground/70">Not assigned</span>
                    )}
                  </span>
                </div>
              </section>

              {/* Source / fulfillment / schedule */}
              <section className="space-y-3 rounded-lg bg-card px-3 py-3 ring-1 ring-border/70">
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
                      <p className="truncate text-sm font-medium text-foreground/90">
                        {SOURCE_LABELS[order.source]}
                      </p>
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
                      <p className="text-2xs font-semibold text-muted-foreground/70">
                        Fulfillment
                      </p>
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
              </section>

              {/* Greeting card / gift message (read-only) */}
              <section className="rounded-lg bg-muted px-3 py-2">
                <p className="text-2xs font-semibold text-muted-foreground/70">
                  Greeting card message
                </p>
                <p className="mt-0.5 text-sm text-foreground/90 sm:text-sm">
                  {order.giftMessage ?? 'No gift message for this order.'}
                </p>
              </section>

              {/* Promo code */}
              {order.promoCode && (
                <section className="rounded-lg bg-primary/10 px-3 py-2">
                  <p className="text-2xs font-semibold text-primary/70">Promo code applied</p>
                  <p className="mt-0.5 text-sm font-semibold text-primary">{order.promoCode}</p>
                </section>
              )}

              {/* Operational note (read-only) */}
              <section className="rounded-lg bg-muted px-3 py-2">
                <p className="text-2xs font-semibold text-muted-foreground/70">
                  Operational note
                </p>
                <p className="mt-0.5 text-sm text-foreground/90 sm:text-sm">
                  {order.internalNote ?? 'No internal note for this order yet.'}
                </p>
              </section>
            </div>

            {/* Activity timeline */}
            <section className="space-y-1 rounded-lg bg-card px-3 py-2 ring-1 ring-border sm:col-span-2">
              <p className="text-2xs font-semibold text-muted-foreground/70">
                Activity timeline
              </p>
              <div className="mt-2">
                {timelineRows.map((row, index) => (
                  <div key={row.id} className="relative flex gap-3 pb-5 last:pb-0">
                    <div className="relative flex w-4 shrink-0 flex-col items-center">
                      <span
                        className={
                          row.state === 'current'
                            ? `z-10 mt-0.5 flex h-3.5 w-3.5 shrink-0 rounded-full ${STATUS_STAGE_STYLE[row.id].currentDot}${STATUS_STAGE_STYLE[row.id].pulse ? ' animate-pulse' : ''}`
                            : row.state === 'done'
                              ? `z-10 mt-0.5 flex h-3.5 w-3.5 shrink-0 rounded-full ${STATUS_STAGE_STYLE[row.id].doneDot}`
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
                            ? `flex items-center gap-2 text-sm font-semibold ${STATUS_STAGE_STYLE[row.id].currentText}`
                            : row.state === 'done'
                              ? 'text-sm font-medium text-foreground/80'
                              : 'text-sm font-medium text-muted-foreground/50'
                        }
                      >
                        {getOrderStatusOptionsForFulfillment(order.fulfillment, isOrderFuture).find(
                          (option) => option.id === row.id,
                        )?.label}
                        {row.state === 'current' && (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold uppercase tracking-[0.06em] text-primary">
                            Now
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>

        {/* Footer: Close, plus Verify / Reject / Mark for review when this
            order is still pending Finance verification. Reject and Mark for
            review open an inline optional-note step before confirming,
            mirroring the queue row's own action flow exactly. */}
        <section className="shrink-0 z-20 isolate -mx-4 -mb-4 flex flex-col gap-2 border-t border-border bg-card px-4 py-3 shadow-[0_-1px_0_rgba(0,0,0,0.02)] sm:-mx-5 sm:-mb-5 sm:rounded-b-3xl sm:px-5">
          {canVerify && isPending && actionType && (
            <div className="space-y-1.5">
              <input
                type="text"
                value={actionNote}
                onChange={(event) => setActionNote(event.target.value)}
                placeholder={
                  actionType === 'reject'
                    ? 'Optional note for rejecting this order'
                    : 'Optional note for marking this for review'
                }
                autoFocus
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeAction}
                  className="cursor-pointer rounded-full px-3 py-1.5 text-2xs font-medium text-muted-foreground hover:bg-muted"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (actionType === 'reject') {
                      rejectOrderFinance(
                        order.orderNumber,
                        actorName,
                        actionNote.trim() || undefined,
                      )
                    } else {
                      markOrderForFinanceReview(
                        order.orderNumber,
                        actorName,
                        actionNote.trim() || undefined,
                      )
                    }
                    closeAction()
                    onClose()
                  }}
                  className={`cursor-pointer rounded-full px-3 py-1.5 text-2xs font-medium text-white shadow-ios-sm ${
                    actionType === 'reject'
                      ? 'bg-destructive hover:bg-destructive/90'
                      : 'bg-warning hover:bg-warning/90'
                  }`}
                >
                  {actionType === 'reject' ? 'Confirm reject' : 'Confirm mark for review'}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-row flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full px-4 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground sm:min-h-10 sm:text-xs"
            >
              Close
            </button>
            {canVerify && isPending && !actionType && (
              <>
                <button
                  type="button"
                  onClick={() => setActionType('reject')}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-destructive/30 bg-destructive/5 px-4 text-sm font-medium text-destructive transition hover:bg-destructive/10 sm:min-h-10 sm:text-xs"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => setActionType('review')}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-warning/30 bg-warning/5 px-4 text-sm font-medium text-warning transition hover:bg-warning/10 sm:min-h-10 sm:text-xs"
                >
                  Mark for review
                </button>
                <button
                  type="button"
                  onClick={() => {
                    verifyOrderFinance(order.orderNumber, actorName)
                    onClose()
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-success px-5 text-sm font-medium text-white shadow-ios-sm transition hover:bg-success/90 sm:min-h-10 sm:text-xs"
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  Verify
                </button>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

export default OrderFinanceReviewSheet
