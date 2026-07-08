/**
 * @file OrderTransactionVerificationQueue.tsx
 * @description Finance's verification queue for customer order transactions,
 * shown inside the Finance tab. Sibling to
 * InternalTransactionVerificationQueue, which covers company/internal
 * transactions (rent, inventory purchases, payroll, utilities, etc.)
 * instead. This one covers verifying individual customer orders, and
 * reviewing edit/cancellation requests Admin has submitted on orders that
 * are locked (finished — delivered/picked_up — whether or not Finance has
 * verified them yet).
 *
 * Rules encoded here (see domain/financeOrderDomain.ts for the source of
 * truth on permissions):
 * - An order locks from direct Admin/Owner edits the moment it finishes
 *   its fulfillment pipeline — not only once Finance verifies it. Finance
 *   verifying it afterward doesn't change the lock, it confirms revenue.
 * - Finance/Owner verify orders one by one (or in bulk — see below).
 * - Finance/Owner can instead Reject an order (flags it as not payable/
 *   settleable as recorded — it drops out of the pending queue, stays
 *   unverified, and never counts as confirmed revenue) or Mark for review
 *   (a soft flag for "needs a closer look" — the order stays in the pending
 *   queue either way, with the flag shown for visibility).
 * - Admin can submit an edit/cancellation request on any locked order,
 *   with a required reason — reviewed here by Finance/Owner.
 * - Approving a cancellation request voids the order directly. Approving an
 *   edit request applies no changes itself — it unlocks the order so
 *   Admin/Owner can make the actual edit through the normal edit form
 *   afterward, which is what keeps this list accurate (the edit lands via
 *   the same store methods this queue reads from, so it shows up here
 *   immediately once saved). Rejecting a request leaves the order untouched.
 *
 * The "Order list (finished)" section below supports:
 * - A completion-date scope (This week / Today / Custom), scoped to
 *   `order.completedAt` (when the order actually finished its fulfillment
 *   pipeline) — visually matches Orders' own OrdersSubTabs, but is its own
 *   component (FinanceDateScopeTabs) with a wider default: "This week"
 *   (Mon–Sun), since Finance usually triages a batch of recently-finished
 *   orders rather than just today's. Custom pairs with a date-range picker,
 *   same as Orders.
 * - A status filter chip row (All / Pending / Verified / Rejected /
 *   Review), same FilterChip treatment as the Orders tab's
 *   All/New/Processing/etc chips — Pending carries a count badge and is the
 *   default (matches the original queue behavior).
 * - Bulk verify: hidden behind a "Select" toggle next to the status chips.
 *   Turning it on reveals a checkbox per still-pending row plus a
 *   "select all" control and a bulk "Verify N selected" action; turning it
 *   off (or tapping "Cancel") clears any in-progress selection. Bulk
 *   selection only ever targets pending rows — verified/rejected rows have
 *   no checkbox, since there's no direct-verify action left to take on them.
 */

import type { FC } from 'react'
import { useMemo, useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { X } from 'lucide-react'
import type { OrderTableRow } from '../../types/orders'
import { useOrdersStore } from '../../store/ordersStore'
import {
  isMarkedForFinanceReview,
  isOrderFinished,
  isPendingFinanceVerification,
  isRejectedByFinance,
} from '../../domain/financeOrderDomain'
import { OrderFinanceReviewSheet } from './OrderFinanceReviewSheet'
import { Checkbox } from '../ui/checkbox'
import { FilterChip } from '../ui/chip'
import { FinanceDateScopeTabs, type FinanceDateScopeId } from './FinanceDateScopeTabs'
import { getLocalDateString, nowInJakarta } from '../orders/ordersTableShared'

/**
 * @description Status filter values for the "Order list (finished)" chip
 * row. One chip per outcome plus 'all', mirroring the Orders tab's
 * All/New/Processing/etc status-group chips:
 * - all: every finished order regardless of verification outcome.
 * - pending: only orders still awaiting a first Finance decision (default —
 *   matches the original queue behavior).
 * - verified: Finance has verified these; confirmed revenue.
 * - rejected: Finance flagged these as not payable/settleable as recorded.
 * - review: Finance flagged these for a closer look without deciding yet
 *   (still counted as "pending" for isPendingFinanceVerification, but shown
 *   as its own chip here since it carries a distinct visual flag).
 */
type FinanceOrderStatusFilter = 'all' | 'pending' | 'verified' | 'rejected' | 'review'

/**
 * @description Formats a number as compact Rupiah currency for display.
 */
const formatIdr = (value: number): string => `Rp ${value.toLocaleString('id-ID')}`

/**
 * @description Whether an order's completion date falls inside the given
 * range (inclusive), scoped to `order.completedAt` — when the order actually
 * finished its fulfillment pipeline. An order with no completedAt (shouldn't
 * normally happen for finished orders, but is possible for older/legacy
 * data) is excluded whenever a range is active, since there's no date to
 * compare against. No range set means everything passes.
 */
const isWithinCompletionRange = (
  order: OrderTableRow,
  range?: DateRange,
): boolean => {
  if (!range || (!range.from && !range.to)) return true
  if (!order.completedAt) return false

  const completedAt = new Date(order.completedAt)

  if (range.from) {
    const from = new Date(range.from)
    from.setHours(0, 0, 0, 0)
    if (completedAt < from) return false
  }

  if (range.to) {
    const to = new Date(range.to)
    to.setHours(23, 59, 59, 999)
    if (completedAt > to) return false
  }

  return true
}

/**
 * @description Monday of the week containing `date` (ISO week start),
 * normalized to midnight. Mirrors FinanceDateScopeTabs' own week-start
 * calculation so the "This week" tab and this filter always agree on where
 * the week boundary falls.
 */
const startOfWeekMonday = (date: Date): Date => {
  const result = new Date(date)
  const day = result.getDay()
  const diffToMonday = day === 0 ? -6 : 1 - day
  result.setDate(result.getDate() + diffToMonday)
  result.setHours(0, 0, 0, 0)
  return result
}

/**
 * @description Whether an order's completion date (`completedAt`) falls
 * within the given Finance date scope — same four-way split as
 * FinanceDateScopeTabs, keyed on when the order actually finished its
 * fulfillment pipeline rather than its ETA. An order with no completedAt
 * (shouldn't normally happen for finished orders, but possible for older/
 * legacy data) never matches 'this_week' or 'today' since there's no
 * completion date to compare — it only ever shows up in 'custom' with no
 * range set, same fallback as isWithinCompletionRange.
 */
const isWithinCompletionScope = (
  order: OrderTableRow,
  scope: FinanceDateScopeId,
  dateRange?: DateRange,
): boolean => {
  if (scope === 'custom') return isWithinCompletionRange(order, dateRange)
  if (!order.completedAt) return false

  const completedAt = new Date(order.completedAt)
  const completedDateStr = getLocalDateString(completedAt)
  const now = nowInJakarta()
  const todayStr = getLocalDateString(now)

  if (scope === 'today') return completedDateStr === todayStr

  // scope === 'this_week'
  const weekStart = startOfWeekMonday(now)
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 6)
  weekEnd.setHours(23, 59, 59, 999)
  return completedAt >= weekStart && completedAt <= weekEnd
}

export interface OrderTransactionVerificationQueueProps {
  /** Orders already scoped to the active branch. */
  orders: OrderTableRow[]
  /** Whether the current user can verify orders directly (Finance/Owner). */
  canVerify: boolean
  /** Whether the current user can approve/reject change requests (Finance/Owner). */
  canResolveRequest: boolean
  /** Display name of the current user, used as the verifying/approving actor. */
  actorName: string
}

/**
 * @description Finance's queue for verifying orders one by one, plus a
 * separate queue for reviewing Admin's edit/cancellation requests on
 * locked (finished) orders.
 */
export const OrderTransactionVerificationQueue: FC<OrderTransactionVerificationQueueProps> = ({
  orders,
  canVerify,
  canResolveRequest,
  actorName,
}) => {
  const verifyOrderFinance = useOrdersStore((state) => state.verifyOrderFinance)
  const rejectOrderFinance = useOrdersStore((state) => state.rejectOrderFinance)
  const markOrderForFinanceReview = useOrdersStore(
    (state) => state.markOrderForFinanceReview,
  )
  const approveChangeRequest = useOrdersStore((state) => state.approveChangeRequest)
  const rejectChangeRequest = useOrdersStore((state) => state.rejectChangeRequest)

  const [rejectingOrderNumber, setRejectingOrderNumber] = useState<string | null>(null)
  const [rejectionNote, setRejectionNote] = useState('')

  // Separate note-entry state for the order-verification queue (reject /
  // mark-for-review), distinct from the change-request rejection state
  // above so the two flows never collide.
  const [verificationActionOrderNumber, setVerificationActionOrderNumber] = useState<
    string | null
  >(null)
  const [verificationActionType, setVerificationActionType] = useState<
    'reject' | 'review' | null
  >(null)
  const [verificationActionNote, setVerificationActionNote] = useState('')

  // Order currently open in the read-only detail sheet (click a queue row
  // to inspect the full order before acting on it from the row's buttons).
  const [reviewingOrder, setReviewingOrder] = useState<OrderTableRow | null>(null)

  // Filters for the "Order list (finished)" section below.
  // - statusFilter defaults to 'pending' so existing behavior (show what
  //   still needs a decision) is unchanged until someone touches a filter.
  // - dateScope defaults to 'this_week' (Mon–Sun of the current week) —
  //   Finance typically triages a batch of recently-finished orders, not
  //   just today's, so this is a wider default than Orders' own "Today".
  //   'custom' pairs with dateRange, same pattern as FinanceDateScopeTabs.
  const [statusFilter, setStatusFilter] = useState<FinanceOrderStatusFilter>('pending')
  const [dateScope, setDateScope] = useState<FinanceDateScopeId>('this_week')
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined)

  // Bulk-verify selection, keyed by order number. Only ever populated with
  // orders that are still pending (checkboxes don't render for anything
  // else), but we still guard against stale entries below in case the
  // underlying data changes out from under an open selection (e.g. someone
  // else verifies/rejects one of the selected orders concurrently).
  const [selectedOrderNumbers, setSelectedOrderNumbers] = useState<Set<string>>(
    new Set(),
  )

  // Whether bulk-select mode is active. Checkboxes and the "select all" bar
  // only render once this is toggled on (via the "Select" button next to the
  // status chips) — keeps the default list view uncluttered, matching the
  // pattern used elsewhere for bulk actions (e.g. product bulk-edit).
  const [isBulkSelectMode, setIsBulkSelectMode] = useState(false)

  const closeVerificationAction = () => {
    setVerificationActionOrderNumber(null)
    setVerificationActionType(null)
    setVerificationActionNote('')
  }

  // Only orders that have actually finished their fulfillment pipeline
  // (delivered / picked up — advanced there by Admin or Owner) are eligible
  // for this section at all, regardless of the filters below.
  const finishedOrders = useMemo(
    () => orders.filter(isOrderFinished),
    [orders],
  )

  // Stage 1: date scope only (Today / Future / Custom, by completedAt).
  // This is the "of M" denominator in the summary line below, same as
  // Orders' scopedOrders.
  const dateScopedOrders = useMemo(
    () =>
      finishedOrders.filter((order) =>
        isWithinCompletionScope(order, dateScope, dateRange),
      ),
    [finishedOrders, dateScope, dateRange],
  )

  // Per-status counts among the date-scoped orders, used for the chip
  // badge (Pending) and available for the others if needed later. Computed
  // over dateScopedOrders (not finishedOrders) so the badge always matches
  // what the current date scope would actually show under "Pending".
  const statusCounts = useMemo(() => {
    let pending = 0
    let verified = 0
    let rejected = 0
    let review = 0
    dateScopedOrders.forEach((order) => {
      if (isRejectedByFinance(order)) rejected += 1
      else if (order.financeVerified) verified += 1
      else if (isMarkedForFinanceReview(order)) review += 1
      if (isPendingFinanceVerification(order)) pending += 1
    })
    return { pending, verified, rejected, review }
  }, [dateScopedOrders])

  // Stage 2: status chip filter, applied on top of the date scope — this is
  // what actually renders in the "Order list" section below (the "N" in
  // "Showing N of M").
  const filteredFinishedOrders = useMemo(
    () =>
      dateScopedOrders
        .filter((order) => {
          if (statusFilter === 'all') return true
          if (statusFilter === 'pending') return isPendingFinanceVerification(order)
          if (statusFilter === 'verified') return Boolean(order.financeVerified)
          if (statusFilter === 'rejected') return isRejectedByFinance(order)
          // 'review'
          return isMarkedForFinanceReview(order)
        })
        .sort((a, b) => a.orderNumber.localeCompare(b.orderNumber)),
    [dateScopedOrders, statusFilter],
  )

  // Order numbers eligible for bulk selection: still pending a first
  // decision, among what's currently visible under the active filters.
  const selectableOrderNumbers = useMemo(
    () =>
      filteredFinishedOrders
        .filter(isPendingFinanceVerification)
        .map((order) => order.orderNumber),
    [filteredFinishedOrders],
  )

  // Prune any selected order numbers that are no longer selectable (filtered
  // out, or no longer pending) so the bulk bar's count and "select all"
  // checkbox state always match what's actually selectable right now.
  const activeSelection = useMemo(() => {
    const selectableSet = new Set(selectableOrderNumbers)
    const next = new Set<string>()
    selectedOrderNumbers.forEach((orderNumber) => {
      if (selectableSet.has(orderNumber)) next.add(orderNumber)
    })
    return next
  }, [selectedOrderNumbers, selectableOrderNumbers])

  const allSelectableChosen =
    selectableOrderNumbers.length > 0 &&
    selectableOrderNumbers.every((orderNumber) => activeSelection.has(orderNumber))

  const toggleOrderSelected = (orderNumber: string, checked: boolean) => {
    setSelectedOrderNumbers((prev) => {
      const next = new Set(prev)
      if (checked) next.add(orderNumber)
      else next.delete(orderNumber)
      return next
    })
  }

  const toggleSelectAll = (checked: boolean) => {
    setSelectedOrderNumbers(checked ? new Set(selectableOrderNumbers) : new Set())
  }

  const handleBulkVerify = () => {
    if (!canVerify || activeSelection.size === 0) return
    activeSelection.forEach((orderNumber) => {
      verifyOrderFinance(orderNumber, actorName)
    })
    setSelectedOrderNumbers(new Set())
  }

  const ordersWithRequests = useMemo(
    () => orders.filter((order) => Boolean(order.pendingChangeRequest)),
    [orders],
  )

  if (
    !canVerify &&
    ordersWithRequests.length === 0 &&
    finishedOrders.length === 0
  ) {
    return null
  }

  return (
    <section aria-label="Order verification" className="space-y-2">
      {/* Change requests needing review — surfaced first since these are
          time-sensitive (Admin is blocked until Finance/Owner acts). */}
      {ordersWithRequests.length > 0 && (
        <div className="space-y-2">
          <header>
            <h2 className="text-xs font-semibold text-muted-foreground">
              Change requests awaiting review
            </h2>
            <p className="text-xs text-muted-foreground">
              Submitted by Admin/Owner on locked (finished) orders. Approving
              a cancellation voids it immediately; approving an edit only
              unlocks it for them to make the change themselves.
            </p>
          </header>
          {ordersWithRequests.map((order) => {
            const request = order.pendingChangeRequest
            if (!request) return null
            const isRejecting = rejectingOrderNumber === order.orderNumber

            return (
              <article
                key={order.orderNumber}
                role="button"
                tabIndex={0}
                onClick={() => setReviewingOrder(order)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setReviewingOrder(order)
                  }
                }}
                className="cursor-pointer space-y-2 rounded-lg border border-warning/30 bg-warning/10 px-3.5 py-2.5 transition hover:bg-warning/15"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground">
                      {order.orderNumber} · {order.customerName}
                    </p>
                    <p className="text-2xs text-muted-foreground">
                      {request.type === 'cancel' ? 'Cancellation' : 'Edit'} request
                      from {request.requestedBy}
                    </p>
                    <p className="mt-1 text-xs text-foreground/90">
                      Reason: {request.reason}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-foreground">
                    {formatIdr(order.totalIdr)}
                  </span>
                </div>

                {canResolveRequest && (
                  <div onClick={(event) => event.stopPropagation()}>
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
                              setRejectingOrderNumber(null)
                              setRejectionNote('')
                            }}
                            className="cursor-pointer rounded-full px-3 py-1.5 text-2xs font-medium text-muted-foreground hover:bg-muted"
                          >
                            Back
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              rejectChangeRequest(
                                order.orderNumber,
                                actorName,
                                rejectionNote.trim() || undefined,
                              )
                              setRejectingOrderNumber(null)
                              setRejectionNote('')
                            }}
                            className="cursor-pointer rounded-full bg-destructive px-3 py-1.5 text-2xs font-medium text-white shadow-ios-sm hover:bg-destructive/90"
                          >
                            Confirm reject
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setRejectingOrderNumber(order.orderNumber)}
                          className="cursor-pointer rounded-full border border-destructive/30 bg-destructive/5 px-3 py-1.5 text-2xs font-medium text-destructive shadow-ios-sm hover:bg-destructive/10"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => approveChangeRequest(order.orderNumber, actorName)}
                          className="cursor-pointer rounded-full bg-success px-3 py-1.5 text-2xs font-medium text-white shadow-ios-sm hover:bg-success/90"
                        >
                          Approve
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {/* Order list (finished): only orders whose fulfillment pipeline has
          been fully advanced by Admin/Owner (delivered / picked up) are
          eligible here. This is distinct from the finance transaction list
          further down — that's the income/expense ledger, this is
          per-order verification. Scoped by completion date (This week /
          Today / Future / Custom, mirroring Orders' own date tabs but
          keyed on `completedAt`) and filtered by verification status;
          supports bulk-verify on pending rows. */}
      <div className="space-y-2.5">
        <header>
          <h2 className="text-xs font-semibold text-muted-foreground">
            Order list (finished)
          </h2>
          <p className="text-xs text-muted-foreground">
            Only orders completed (delivered/picked up) by Admin/Owner appear
            here. All finished orders are locked from direct edits/void by
            anyone except Finance/Owner, whether or not they're verified yet.
          </p>
        </header>

        {/* Date scope: This week / Today / Future / Custom, by completedAt.
            Same pill-segmented-control visual as Orders' OrdersSubTabs
            (FinanceDateScopeTabs is its own component), with a wider
            default ("This week") suited to Finance triaging a batch of
            recently-finished orders. */}
        <FinanceDateScopeTabs
          activeTab={dateScope}
          onTabChange={setDateScope}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
        />

        <p className="text-sm text-foreground">
          <span className="font-semibold">
            {dateScope === 'this_week'
              ? "This week's orders"
              : dateScope === 'today'
                ? "Today's orders"
                : 'Custom date orders'}
          </span>
          <span className="text-muted-foreground">
            {' '}
            · Showing {filteredFinishedOrders.length} of {dateScopedOrders.length}
          </span>
        </p>

        {/* Status filter chips: All / Pending / Verified / Rejected /
            Review, same FilterChip treatment as the Orders tab's
            All/New/Processing/etc row, with a count badge on Pending. */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="no-scrollbar flex min-w-0 flex-1 justify-start gap-1.5 overflow-x-auto pb-0.5 sm:gap-2">
            {(
              [
                { id: 'all' as const, label: 'All' },
                { id: 'pending' as const, label: 'Pending' },
                { id: 'verified' as const, label: 'Verified' },
                { id: 'rejected' as const, label: 'Rejected' },
                { id: 'review' as const, label: 'Review' },
              ]
            ).map((option) => (
              <FilterChip
                key={option.id}
                active={statusFilter === option.id}
                onClick={() => setStatusFilter(option.id)}
                className="shrink-0"
              >
                {option.label}
                {option.id === 'pending' && statusCounts.pending > 0 && (
                  <span
                    className={`ml-1.5 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-2xs font-semibold ${
                      statusFilter === 'pending'
                        ? 'bg-background/20 text-current'
                        : 'bg-primary text-primary-foreground'
                    }`}
                  >
                    {statusCounts.pending}
                  </span>
                )}
              </FilterChip>
            ))}
          </div>

          {/* Toggles bulk-select mode on/off. Turning it off clears any
              in-progress selection so re-entering always starts fresh. */}
          {canVerify && selectableOrderNumbers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setIsBulkSelectMode((prev) => !prev)
                setSelectedOrderNumbers(new Set())
              }}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-2xs font-medium transition ${
                isBulkSelectMode
                  ? 'bg-primary/15 text-primary ring-1 ring-primary/30'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {isBulkSelectMode ? (
                <>
                  <X className="h-3 w-3" />
                  Cancel
                </>
              ) : (
                'Select'
              )}
            </button>
          )}
        </div>

        {/* Bulk-verify bar: only ever targets pending rows, and only shown
            while bulk-select mode is on. */}
        {canVerify && isBulkSelectMode && selectableOrderNumbers.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2">
            <label className="flex cursor-pointer items-center gap-2 text-2xs font-medium text-muted-foreground">
              <Checkbox
                checked={allSelectableChosen}
                onCheckedChange={(checked) => toggleSelectAll(checked === true)}
              />
              {activeSelection.size > 0
                ? `${activeSelection.size} selected`
                : `Select all (${selectableOrderNumbers.length})`}
            </label>
            {activeSelection.size > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedOrderNumbers(new Set())}
                  className="cursor-pointer rounded-full px-3 py-1.5 text-2xs font-medium text-muted-foreground hover:bg-card"
                >
                  Clear selection
                </button>
                <button
                  type="button"
                  onClick={handleBulkVerify}
                  className="cursor-pointer rounded-full bg-success px-3 py-1.5 text-2xs font-medium text-white shadow-ios-sm hover:bg-success/90"
                >
                  Verify {activeSelection.size} selected
                </button>
              </div>
            )}
          </div>
        )}

        {filteredFinishedOrders.length === 0 ? (
          <p className="rounded-lg bg-card px-3 py-3 text-xs text-muted-foreground ring-1 ring-border/60">
            {statusFilter === 'pending'
              ? 'No finished orders waiting on verification.'
              : 'No finished orders match the current filters.'}
          </p>
        ) : (
          <div className="space-y-2">
            {filteredFinishedOrders.map((order) => {
              const isEnteringNote = verificationActionOrderNumber === order.orderNumber
              const isMarkedForReview = order.financeVerificationStatus === 'review'
              const isPending = isPendingFinanceVerification(order)
              const isRejected = isRejectedByFinance(order)
              const isVerified = Boolean(order.financeVerified)
              const isSelected = activeSelection.has(order.orderNumber)

              return (
                <article
                  key={order.orderNumber}
                  role="button"
                  tabIndex={0}
                  onClick={() => setReviewingOrder(order)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setReviewingOrder(order)
                    }
                  }}
                  className={`cursor-pointer space-y-2 rounded-lg bg-card px-3.5 py-2.5 shadow-ios-sm ring-1 transition hover:bg-muted/40 ${
                    isRejected
                      ? 'ring-destructive/30'
                      : isMarkedForReview
                        ? 'ring-warning/40'
                        : 'ring-border/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      {isPending && canVerify && isBulkSelectMode && (
                        <div
                          className="mt-0.5"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={(checked) =>
                              toggleOrderSelected(order.orderNumber, checked === true)
                            }
                            aria-label={`Select order ${order.orderNumber} for bulk verify`}
                          />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-foreground">
                          {order.orderNumber} · {order.customerName}
                        </p>
                        <p className="text-2xs text-muted-foreground">
                          {order.branch} · {order.createdAtLabel}
                        </p>
                        {isVerified && (
                          <p className="mt-1 text-2xs font-medium text-success">
                            Verified
                            {order.financeVerifiedBy ? ` by ${order.financeVerifiedBy}` : ''}
                          </p>
                        )}
                        {isRejected && (
                          <p className="mt-1 text-2xs font-medium text-destructive">
                            Rejected
                            {order.financeVerificationActor
                              ? ` by ${order.financeVerificationActor}`
                              : ''}
                            {order.financeVerificationNote
                              ? ` — ${order.financeVerificationNote}`
                              : ''}
                          </p>
                        )}
                        {isMarkedForReview && (
                          <p className="mt-1 text-2xs font-medium text-warning">
                            Marked for review
                            {order.financeVerificationActor
                              ? ` by ${order.financeVerificationActor}`
                              : ''}
                            {order.financeVerificationNote
                              ? ` — ${order.financeVerificationNote}`
                              : ''}
                          </p>
                        )}
                      </div>
                    </div>
                    <div
                      className="flex items-center gap-2"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <span className="text-sm font-semibold text-foreground">
                        {formatIdr(order.totalIdr)}
                      </span>
                      {isPending && canVerify && !isEnteringNote && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setVerificationActionOrderNumber(order.orderNumber)
                              setVerificationActionType('reject')
                            }}
                            className="cursor-pointer rounded-full border border-destructive/30 bg-destructive/5 px-2.5 py-1 text-2xs font-medium text-destructive hover:bg-destructive/10"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setVerificationActionOrderNumber(order.orderNumber)
                              setVerificationActionType('review')
                            }}
                            className="cursor-pointer rounded-full border border-warning/30 bg-warning/5 px-2.5 py-1 text-2xs font-medium text-warning hover:bg-warning/10"
                          >
                            Mark for review
                          </button>
                          <button
                            type="button"
                            onClick={() => verifyOrderFinance(order.orderNumber, actorName)}
                            className="cursor-pointer rounded-full bg-success/10 px-2.5 py-1 text-2xs font-medium text-success hover:bg-success/20"
                          >
                            Verify
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isEnteringNote && (
                    <div
                      className="space-y-1.5 border-t border-border/60 pt-2"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <input
                        type="text"
                        value={verificationActionNote}
                        onChange={(event) => setVerificationActionNote(event.target.value)}
                        placeholder={
                          verificationActionType === 'reject'
                            ? 'Optional note for rejecting this order'
                            : 'Optional note for marking this for review'
                        }
                        className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={closeVerificationAction}
                          className="cursor-pointer rounded-full px-3 py-1.5 text-2xs font-medium text-muted-foreground hover:bg-muted"
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (verificationActionType === 'reject') {
                              rejectOrderFinance(
                                order.orderNumber,
                                actorName,
                                verificationActionNote.trim() || undefined,
                              )
                            } else if (verificationActionType === 'review') {
                              markOrderForFinanceReview(
                                order.orderNumber,
                                actorName,
                                verificationActionNote.trim() || undefined,
                              )
                            }
                            closeVerificationAction()
                          }}
                          className={`cursor-pointer rounded-full px-3 py-1.5 text-2xs font-medium text-white shadow-ios-sm ${
                            verificationActionType === 'reject'
                              ? 'bg-destructive hover:bg-destructive/90'
                              : 'bg-warning hover:bg-warning/90'
                          }`}
                        >
                          {verificationActionType === 'reject'
                            ? 'Confirm reject'
                            : 'Confirm mark for review'}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>

      {reviewingOrder && (
        <OrderFinanceReviewSheet
          order={reviewingOrder}
          onClose={() => setReviewingOrder(null)}
          canVerify={canVerify}
          actorName={actorName}
        />
      )}
    </section>
  )
}

export default OrderTransactionVerificationQueue
