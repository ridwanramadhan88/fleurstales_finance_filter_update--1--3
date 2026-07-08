/**
 * @file OrdersTableView.tsx
 * @description Responsive orders view with:
 * - Layer 1: Active / Completed scope (driven by activeScope).
 * - Layer 2: Combined search + status dropdown filter.
 * - Layer 3 (UI-only): Status group filter (All / New / Processing / Ready / Delivering / Finished).
 * The list itself is always sorted automatically by urgency (soonest ETA
 * first), with finished orders sunk to the bottom — there is no manual sort.
 * Includes desktop table, mobile cards, and a click-to-view Order Details panel
 * acting as the Admin Control Center. The panel and the TV Dashboard share
 * a common runtime store for live patches and activity timelines.
 *
 * The Order Details panel and shared label maps/options used to live in this
 * file too; they now live in OrderDetailsPanel.tsx and ordersTableShared.tsx
 * respectively, so this file is just the table/card rendering logic. Order
 * data itself comes straight from ordersStore (single source of truth).
 */

import type { FC, MouseEvent } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowRightCircle,
  CheckCheck,
  Copy,
  MapPin,
  MessageCircle,
  Search,
  Truck,
  X,
} from 'lucide-react'
import type { OrdersSubTabId } from './OrdersSubTabs'
import type { DateRange } from 'react-day-picker'
import { useOrdersStore } from '../../store/ordersStore'
import { useCatalogStore } from '../../store/catalogStore'
import { useCustomerStore } from '../../store/customerStore'
import { resolveOrderProductDisplay } from '../../domain/catalogDomain'
import type { BranchFilter, OrderStatus, OrderTableRow } from '../../types/orders'
import { useOrderRuntimeStore } from '../../store/orderRuntimeStore'
import { useUserStore } from '../../store/userStore'
import { canDirectlyEditOrder } from '../../domain/financeOrderDomain'
import { canEditSection } from '../../config/permissions'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select'
import { FilterChip, StatusChip } from '../ui/chip'
import { toast } from '../../hooks/use-toast'
import { OrderDetailsPanel } from './OrderDetailsPanel'
import { FloristAssignDialog } from './FloristAssignDialog'
import {
  STATUS_LABELS,
  STATUS_ICONS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_CHIP_TONE,
  PAYMENT_DOT_TONE,
  URGENCY_CHIP,
  ORDER_CARD_BG,
  STATUS_FILTER_OPTIONS,
  STATUS_GROUP_FROM_STATUS,
  isPaymentOverdue,
  STATUS_GROUP_FILTER_OPTIONS,
  type UiStatusGroup,
  isFutureOrder,
  sortOrdersByUrgency,
  getNextStatus,
  advanceOrderStatus,
  filterOrdersByScope,
  getOrderUrgency,
  getDisplayEtaLabel,
  QUICK_ACTION_BUTTON_STYLE,
  getQuickActionLabel,
  buildReadyForPickupMessage,
  buildWhatsAppLink,
  pickRandomFlorist,
} from './ordersTableShared'


/**
 * @description Allowed filter values for the status filter.
 */
export type OrderStatusFilter = 'all' | OrderStatus

/**
 * @description Props for the OrdersTableView component.
 */
export interface OrdersTableViewProps {
  /** The selected date range for Custom filter. */
  dateRange?: DateRange
  /**
   * Currently selected high-level scope.
   * Conceptually:
   * - Any value other than "completed" → Active
   * - "completed" → Completed
   */
  activeScope: OrdersSubTabId
  /**
   * Active branch context. The Orders table must scope to this branch the
   * same way every other tab (Revenue, Finance, HR, Stock, the dashboard's
   * ActiveOrdersList widget) already does — see bug 1.1 in the UI cleanup
   * brief: this was previously missing, so the Orders tab kept showing
   * orders from both branches regardless of the branch selector.
   */
  activeBranch: BranchFilter
  /**
   * Search query owned by the main top bar (order #, customer, phone,
   * product, branch). Defaults to empty so the view still works if mounted
   * without a search-enabled parent.
   */
  searchQuery?: string
  /** Handler fired when the search query should change (desktop filter bar). */
  onSearchQueryChange?: (value: string) => void
}


/**
 * @description Plain (non-interactive) column header label for the desktop
 * table. The list's sort order is fixed to urgency (soonest-due first, with
 * finished orders sunk to the bottom) so columns are no longer individually
 * sortable.
 */
const ColumnHeader: FC<{ label: string; align?: 'left' | 'right' }> = ({
  label,
  align = 'left',
}) => (
  <span
    className={`text-xs font-semibold tracking-[0.12em] text-muted-foreground ${
      align === 'right' ? 'text-right' : 'text-left'
    }`}
  >
    {label}
  </span>
)


/**
 * @description Generic FLIP (First/Last/Invert/Play) helper: when the order
 * of `keys` changes between renders, each item is nudged from its previous
 * screen position to its new one with a short animated transform, instead of
 * silently "jumping". Used so finishing an order (which sinks it to the
 * bottom of the urgency-sorted list) visually slides down/settles rather
 * than snapping the whole list into its new order.
 */
function useFlipList(keys: string[]) {
  const rectsRef = useRef<Map<string, DOMRect>>(new Map())
  const nodesRef = useRef<Map<string, HTMLElement>>(new Map())
  const keysSignature = keys.join('|')

  const setNodeRef = (key: string) => (node: HTMLElement | null) => {
    if (node) {
      nodesRef.current.set(key, node)
    } else {
      nodesRef.current.delete(key)
    }
  }

  useLayoutEffect(() => {
    const newRects = new Map<string, DOMRect>()
    nodesRef.current.forEach((node, key) => {
      newRects.set(key, node.getBoundingClientRect())
    })

    newRects.forEach((newRect, key) => {
      const node = nodesRef.current.get(key)
      const oldRect = rectsRef.current.get(key)
      if (!node || !oldRect) return
      const deltaY = oldRect.top - newRect.top
      if (Math.abs(deltaY) < 1) return

      node.style.transition = 'none'
      node.style.transform = `translateY(${deltaY}px)`
      // Force a layout flush before releasing to the transitioned state so
      // the browser registers the starting transform first.
      // eslint-disable-next-line @typescript-eslint/no-unused-expressions
      node.getBoundingClientRect()
      requestAnimationFrame(() => {
        node.style.transition = 'transform 320ms ease'
        node.style.transform = ''
      })
    })

    rectsRef.current = newRects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keysSignature])

  return setNodeRef
}


export const OrdersTableView: FC<OrdersTableViewProps> = ({
  activeScope,
  activeBranch,
  dateRange,
  searchQuery = '',
  onSearchQueryChange,
}) => {
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>('all')
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(null)
  /**
   * @description UI-only status group filter to visually cluster backend statuses.
   */
  const [statusGroupFilter, setStatusGroupFilter] = useState<
    UiStatusGroup | 'all'
  >('all')

  const localOrders = useOrdersStore((state) => state.orders)
  const patches = useOrderRuntimeStore((state) => state.patches)
  const addActivity = useOrderRuntimeStore((state) => state.addActivity)
  const currentUserName = useUserStore((state) => state.name)
  const currentUserRole = useUserStore((state) => state.role)
  // General Orders section edit access (per role/permissions config).
  // Finance has only 'view' access to Orders, so this is false for Finance
  // regardless of an order's finance-verified lock state below.
  const hasOrdersEditAccess = canEditSection(currentUserRole, 'orders')
  const catalogProducts = useCatalogStore((state) => state.products)
  const customers = useCustomerStore((state) => state.customers)

  // Post-advance follow-up modal (same behavior as OrderDetailsPanel): shown
  // right after a quick-advance click that needs a follow-up — Ready → send
  // the WhatsApp pickup notice, Delivering → copy the delivery address for
  // the courier. `actionOrder` remembers which row/card triggered it since
  // quick-advance can be fired from any row without opening the details panel.
  const [actionModal, setActionModal] = useState<'ready' | 'delivering' | null>(null)
  const [actionOrder, setActionOrder] = useState<OrderTableRow | null>(null)
  const [addressCopied, setAddressCopied] = useState(false)

  // Florist assignment gate: shown right before an order actually advances,
  // so every advance (quick-advance from a row/card, or the details panel's
  // "Next status" button) requires picking who's handling the order first.
  // `florist` will eventually come from employee accounts — for now the
  // dropdown offers a placeholder roster (see MOCK_FLORISTS).
  const [floristPrompt, setFloristPrompt] = useState<{
    order: OrderTableRow
    nextStatus: OrderStatus
  } | null>(null)
  const assignFlorist = useOrdersStore((state) => state.assignFlorist)
  const updateOrderStatus = useOrdersStore((state) => state.updateOrderStatus)

  /**
   * @description Runs the actual status advance (plus any post-advance
   * follow-up modal) once a florist has been confirmed for the order.
   */
  const runAdvance = (order: OrderTableRow, next: OrderStatus, florist: string) => {
    assignFlorist(order.orderNumber, florist)
    advanceOrderStatus({
      order: { ...order, florist },
      nextStatus: next,
      updateOrderStatus,
      addActivity,
      actorName: currentUserName,
      quick: true,
    })

    if (next === 'ready' && order.fulfillment === 'pickup') {
      // "Ready" only means "ready for customer pickup" on pickup orders —
      // for delivery orders it just means "packed and ready for the
      // courier", so there's no customer-facing WhatsApp notice here.
      setAddressCopied(false)
      setActionOrder(order)
      setActionModal('ready')
    } else if (next === 'delivering') {
      setAddressCopied(false)
      setActionOrder(order)
      setActionModal('delivering')
    }
  }

  /**
   * @description One-tap status advance available directly on a row/card, so
   * staff on a phone don't need to open the full details panel just to bump
   * an order along (bug 5 in the data/logic gap list — this now exists on
   * both the desktop table and the mobile card list). Stops propagation so
   * it doesn't also trigger opening the details panel. Moving into
   * Processing is the one transition that pauses to ask who's handling the
   * order — every other step already has a florist assigned by then and
   * advances immediately, instead of re-confirming the same florist on
   * every single status change.
   */
  const handleQuickAdvance = (
    event: MouseEvent,
    order: OrderTableRow,
  ) => {
    event.stopPropagation()
    // Finance has view-only access to Orders and can never advance status,
    // regardless of the order's finance-verified lock state.
    if (!hasOrdersEditAccess) return
    // Finished orders are locked — only Finance can change their status
    // directly; Admin/Owner must submit a change request from the order
    // details panel instead. In practice this is a no-op guard here since
    // a finished order's getNextStatus is already null (terminal), but kept
    // for defense in depth / consistency with the details panel's guards.
    if (!canDirectlyEditOrder(order, currentUserRole)) return
    const next = getNextStatus(order)
    if (!next) return
    if (next === 'processing') {
      setFloristPrompt({ order, nextStatus: next })
      return
    }
    runAdvance(order, next, order.florist || pickRandomFlorist())
  }

  /**
   * @description Closes the quick-advance follow-up modal.
   */
  const handleCloseActionModal = () => {
    setActionModal(null)
    setActionOrder(null)
  }

  /**
   * @description Applies any runtime patches on top of the store's orders.
   * (The store used to be merged here with a second, independent mock
   * dataset that duplicated — and sometimes conflicted with — this data;
   * that dataset has been removed and its unique demo orders folded into
   * ordersStore, which is now the only source of truth for Orders.)
   */
  const allOrders: OrderTableRow[] = localOrders.map((order) => {
    const patch = patches[order.orderNumber]
    return patch ? { ...order, ...patch } : order
  })

  /**
   * @description Scope orders to the active branch first, same as every
   * other tab and the ActiveOrdersList dashboard widget (bug 1.1 fix).
   */
  const branchOrders = allOrders.filter(
    (order) => activeBranch === 'All' || order.branch === activeBranch,
  )

  const scopedOrders = filterOrdersByScope(activeScope, branchOrders, dateRange)

  const newOrderCount = scopedOrders.filter(
    (order) => STATUS_GROUP_FROM_STATUS[order.status] === 'new',
  ).length

  const displayedOrders = scopedOrders.filter((order) => {
    const group = STATUS_GROUP_FROM_STATUS[order.status]
    const matchesGroup =
      statusGroupFilter === 'all'
        ? group !== 'finished'
        : group === statusGroupFilter

    const matchesStatus =
      statusFilter === 'all' || order.status === statusFilter

    const query = searchQuery.trim().toLowerCase()
    if (!query) {
      return matchesGroup && matchesStatus
    }

    const haystack = `${order.orderNumber} ${order.customerName} ${
      resolveOrderProductDisplay(catalogProducts, order).name
    } ${order.branch ?? ''}`
      .toLowerCase()
      .trim()

    const matchesSearch = haystack.includes(query)
    return matchesGroup && matchesStatus && matchesSearch
  })

  const sortedOrders = sortOrdersByUrgency(displayedOrders)
  const orderKeys = sortedOrders.map((order) => order.orderNumber)
  const setDesktopRowRef = useFlipList(orderKeys)
  const setCardRef = useFlipList(orderKeys)

  const formatter = new Intl.NumberFormat('id-ID')

  /**
   * @description Opens the detail panel for a specific order.
   */
  const handleOpenDetails = (order: OrderTableRow) => {
    setSelectedOrderNumber(order.orderNumber)
  }

  /**
   * @description Closes the order details panel.
   */
  const handleCloseDetails = () => {
    setSelectedOrderNumber(null)
  }

  /**
   * @description Re-derived from the live `allOrders` list every render (instead of
   * being frozen at click-time) so the detail panel — and its "Next status" button —
   * immediately reflects store updates. Previously this held a stale snapshot, which
   * meant `nextStatus` never advanced after a click, letting the button be pressed
   * repeatedly (bug: status appeared to not change).
   */
  const selectedOrder = selectedOrderNumber
    ? (allOrders.find((order) => order.orderNumber === selectedOrderNumber) ?? null)
    : null

  const scopeLabel =
    activeScope === 'today'
      ? "Today's orders"
      : activeScope === 'future'
        ? 'Future orders'
        : 'Custom date orders'

  /**
   * @description Empty-state copy that tells apart three different reasons
   * the list can be empty (bug 6 in the UX polish list):
   * - a search query that matched nothing,
   * - a genuinely quiet day/date range with zero orders at all,
   * - a status/group filter that narrowed an otherwise non-empty day to zero.
   */
  const emptyStateMessage = searchQuery.trim()
    ? `No orders match "${searchQuery.trim()}".`
    : scopedOrders.length === 0
      ? `No orders for ${scopeLabel.toLowerCase()} yet.`
      : 'No orders match this filter yet.'

  return (
    <section aria-label="Orders list" className="space-y-2.5">
      {/* Layer 1 summary + Layer 2 + Layer 3 filters */}
      <div className="space-y-2.5">
        <p className="text-sm text-foreground">
          <span className="font-semibold">{scopeLabel}</span>
          <span className="text-muted-foreground">
            {' '}
            · Showing {displayedOrders.length} of {scopedOrders.length}
          </span>
        </p>

        {onSearchQueryChange && (
          <div className="relative hidden lg:block lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchQueryChange(event.target.value)}
              placeholder="Search orders, customer, phone, or ID…"
              className="h-9 w-full rounded-full border border-border bg-card pl-8 pr-8 text-sm text-foreground shadow-ios-sm outline-none placeholder:text-muted-foreground/60 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground/60 hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div className="no-scrollbar flex min-w-0 justify-start gap-1.5 overflow-x-auto pb-0.5 sm:gap-2">
            {STATUS_GROUP_FILTER_OPTIONS.map((option) => (
              <FilterChip
                key={option.id}
                active={statusGroupFilter === option.id}
                onClick={() =>
                  setStatusGroupFilter(option.id as UiStatusGroup | 'all')
                }
                className="shrink-0"
              >
                {option.label}
                {option.id === 'new' && newOrderCount > 0 && (
                  <span
                    className={`ml-1.5 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-2xs font-semibold ${
                      statusGroupFilter === 'new'
                        ? 'bg-background/20 text-current'
                        : 'bg-primary text-primary-foreground'
                    }`}
                  >
                    {newOrderCount}
                  </span>
                )}
              </FilterChip>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as OrderStatusFilter)}
            >
              <SelectTrigger className="h-9 flex-1 rounded-full border border-border bg-background px-3 py-1.5 text-sm shadow-ios-sm lg:min-w-[9rem] lg:flex-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {STATUS_FILTER_OPTIONS.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Desktop / tablet table view */}
      <div className="hidden overflow-hidden rounded-xs bg-card/90 shadow-ios-sm ring-1 ring-border/70 sm:mx-auto sm:block sm:max-w-[1200px]">
        <div className="min-w-full text-sm text-foreground/90 sm:text-sm">
          {/* Header row */}
          <div className="flex items-center gap-3 bg-muted px-5 py-2 text-xs font-semibold text-muted-foreground">
            <div className="min-w-0 flex-1">
              <ColumnHeader label="ORDER" />
            </div>
            <div className="w-[120px] shrink-0">
              <ColumnHeader label="FULFILLMENT" />
            </div>
            <div className="w-[150px] shrink-0">
              <ColumnHeader label="STATUS" />
            </div>
            <div className="w-[90px] shrink-0">
              <ColumnHeader label="FLORIST" />
            </div>
            <div className="w-[130px] shrink-0">
              <ColumnHeader label="TOTAL" />
            </div>
            <span className="w-[130px] shrink-0 pl-2 text-xs font-semibold tracking-[0.12em] text-muted-foreground">
              QUICK ACTION
            </span>
          </div>

          {/* Rows */}
          {sortedOrders.map((order) => {
            const urgency = getOrderUrgency(order)
            const StatusIcon = STATUS_ICONS[order.status]
            const isFutureCustomOrder =
              activeScope === 'custom' && isFutureOrder(order)
            const isNewOrder = STATUS_GROUP_FROM_STATUS[order.status] === 'new'
            const rowNextStatus = hasOrdersEditAccess && canDirectlyEditOrder(order, currentUserRole)
              ? getNextStatus(order)
              : null
            return (
              <div
                key={order.orderNumber}
                ref={setDesktopRowRef(order.orderNumber)}
                role="button"
                tabIndex={0}
                onClick={() => handleOpenDetails(order)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    handleOpenDetails(order)
                  }
                }}
                className={`flex w-full cursor-pointer items-center gap-3 border-t px-5 py-2.5 text-left text-sm text-foreground/90 transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 sm:text-sm ${
                  isFutureCustomOrder
                    ? 'border-l-4 border-l-sky-500 bg-sky-50/70 border-t-sky-100'
                    : isNewOrder
                      ? `border-l-4 border-l-primary/60 ${ORDER_CARD_BG[order.status]}`
                      : `border-l-4 border-l-transparent border-border/70 ${ORDER_CARD_BG[order.status]}`
                }`}
              >
                {/* Customer name on top, product name + order number
                    underneath (matches the mobile card identity block) so
                    the customer is scannable at a glance and the order
                    detail reads as secondary metadata. */}
                <div className="min-w-0 flex-1 pr-2">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-foreground">
                      {order.customerName}
                    </span>
                    {isNewOrder && (
                      <span className="inline-flex shrink-0 items-center rounded-full bg-primary/10 px-1.5 py-0.5 text-2xs font-semibold uppercase tracking-wide text-primary">
                        New
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs font-medium text-foreground/80">
                    {resolveOrderProductDisplay(catalogProducts, order).name}
                  </div>
                  <div className="truncate text-2xs text-muted-foreground/60">
                    {order.orderNumber}
                  </div>
                </div>

                {/* Fulfillment */}
                <div className="flex w-[120px] shrink-0 items-center gap-1.5 text-muted-foreground">
                  {order.fulfillment === 'delivery' ? (
                    <Truck className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>
                    {order.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}
                  </span>
                </div>

                {/* Status: icon + plain text, no color — color is reserved
                    for the time chip below, which always carries a color
                    (red/yellow/blue) so staff can scan urgency at a glance. */}
                <div className="flex w-[150px] shrink-0 flex-col items-start gap-1">
                  <span className="inline-flex items-center gap-1.5 text-foreground/90">
                    <StatusIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="text-2xs font-medium">
                      {STATUS_LABELS[order.status]}
                    </span>
                  </span>
                  <StatusChip
                    tone={
                      isFutureCustomOrder ? 'info' : URGENCY_CHIP[urgency].tone
                    }
                    className="px-2 py-0.5 text-xs"
                  >
                    {isFutureCustomOrder
                      ? `Future · ${getDisplayEtaLabel(order) ?? URGENCY_CHIP[urgency].label}`
                      : getDisplayEtaLabel(order) ?? URGENCY_CHIP[urgency].label}
                  </StatusChip>
                </div>

                {/* Florist */}
                <div className="w-[90px] shrink-0 truncate text-muted-foreground">
                  {order.florist ? (
                    order.florist
                  ) : (
                    <span className="text-muted-foreground/70">—</span>
                  )}
                </div>

                {/* Total: payment dot — colored only once an unpaid order
                    has been sitting that way for 5+ hours after being
                    processed, which is a real problem. A brand-new order,
                    or one unpaid for only a short while, stays neutral. */}
                <div className="flex w-[130px] shrink-0 items-center gap-2">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      order.paymentStatus === 'unpaid' && !isPaymentOverdue(order)
                        ? 'bg-muted-foreground/40'
                        : PAYMENT_DOT_TONE[order.paymentStatus]
                    }`}
                    title={`Payment: ${PAYMENT_STATUS_LABELS[order.paymentStatus]}`}
                    aria-label={`Payment status: ${PAYMENT_STATUS_LABELS[order.paymentStatus]}`}
                  />
                  <span className="font-semibold text-foreground">
                    Rp {formatter.format(order.totalIdr)}
                  </span>
                </div>

                {/* Quick action: one-tap status advance (bug 5, with the
                    same undo-able toast as the details panel's Next status
                    button, bug 4). Its own column so it doesn't compete with
                    Total for space. */}
                <div className="flex w-[130px] shrink-0 items-center justify-end pr-1">
                  {rowNextStatus ? (
                    <button
                      type="button"
                      onClick={(event) => handleQuickAdvance(event, order)}
                      title={`Advance to ${getQuickActionLabel(rowNextStatus)}`}
                      aria-label={`Advance order to ${getQuickActionLabel(rowNextStatus)}`}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${QUICK_ACTION_BUTTON_STYLE[rowNextStatus].className}`}
                    >
                      {getQuickActionLabel(rowNextStatus)}
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  ) : (
                    <span className="text-muted-foreground/70">—</span>
                  )}
                </div>
              </div>
            )
          })}

          {displayedOrders.length === 0 && (
            <div className="border-t border-border/70 bg-muted px-5 py-4 text-center text-sm text-muted-foreground">
              {emptyStateMessage}
            </div>
          )}
        </div>
      </div>

      {/* Mobile card view */}
      <div className="space-y-2.5 sm:hidden">
        {sortedOrders.map((order) => {
          const urgency = getOrderUrgency(order)
          const StatusIcon = STATUS_ICONS[order.status]
          const isFutureCustomOrder =
            activeScope === 'custom' && isFutureOrder(order)
          const isNewOrder = STATUS_GROUP_FROM_STATUS[order.status] === 'new'
          const paymentNeedsAttention =
            order.paymentStatus === 'refund_pending' || isPaymentOverdue(order)
          const cardNextStatus = hasOrdersEditAccess && canDirectlyEditOrder(order, currentUserRole)
            ? getNextStatus(order)
            : null

          return (
            <div
              key={order.orderNumber}
              ref={setCardRef(order.orderNumber)}
              role="button"
              tabIndex={0}
              onClick={() => handleOpenDetails(order)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  handleOpenDetails(order)
                }
              }}
              className={`w-full cursor-pointer rounded-lg border-l-4 px-4 py-3 text-left shadow-ios-sm ring-1 transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 ${
                isFutureCustomOrder
                  ? 'border-l-sky-500 bg-sky-50/80 ring-sky-200'
                  : isNewOrder
                    ? `border-l-primary/60 ${ORDER_CARD_BG[order.status]} ring-border/70`
                    : `border-l-transparent ${ORDER_CARD_BG[order.status]} ring-border/70`
              }`}
            >
              {/* Line 1: customer name (biggest) + price */}
              <div className="flex items-start justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-base font-bold leading-tight text-foreground">
                    {order.customerName}
                  </span>
                  {isNewOrder && (
                    <span className="inline-flex shrink-0 items-center rounded-full bg-primary/10 px-1.5 py-0.5 text-2xs font-semibold uppercase tracking-wide text-primary">
                      New
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-base font-bold leading-tight text-foreground">
                  Rp {formatter.format(order.totalIdr)}
                </span>
              </div>

              {/* Line 2: product name, with the order number on its own
                  line directly underneath (previously crammed onto one
                  line with a "·" separator, which truncated on longer
                  product names) + payment status aligned to the top of
                  the two-line block. */}
              <div className="mt-0.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-foreground/90">
                    {resolveOrderProductDisplay(catalogProducts, order).name}
                  </div>
                  <div className="truncate text-2xs leading-tight text-muted-foreground/50">
                    {order.orderNumber}
                  </div>
                </div>
                {paymentNeedsAttention ? (
                  <StatusChip
                    tone={PAYMENT_CHIP_TONE[order.paymentStatus]}
                    className="shrink-0 px-2 py-0.5 text-xs"
                  >
                    {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                  </StatusChip>
                ) : (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                  </span>
                )}
              </div>

              {/* Line 3: status icon + florist + fulfillment (no color), plus
                  a time chip that's always colored — red under 1h/overdue,
                  yellow under 2h, blue beyond that — so urgency is the one
                  thing that pops. */}
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-t border-border/60 pt-2">
                <div className="flex min-w-0 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{STATUS_LABELS[order.status]}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {order.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}
                  </span>
                </div>

                <div className="ml-auto flex shrink-0 items-center gap-1.5">
                  {getDisplayEtaLabel(order) && (
                    <StatusChip
                      tone={
                        isFutureCustomOrder ? 'info' : URGENCY_CHIP[urgency].tone
                      }
                      showDot={false}
                      className="px-2 py-0.5 text-xs"
                    >
                      {isFutureCustomOrder
                        ? `Future · ${getDisplayEtaLabel(order)}`
                        : getDisplayEtaLabel(order)}
                    </StatusChip>
                  )}
                  {/* One-tap quick advance, so staff on a phone don't have to
                      open the full details panel just to bump an order along
                      (bug 5 — previously only the desktop table would have
                      had this). Colored to match the status it advances
                      into; the terminal step shows "Finished" with a check
                      instead of the raw delivered/picked-up status name. */}
                  {cardNextStatus && (
                    <button
                      type="button"
                      onClick={(event) => handleQuickAdvance(event, order)}
                      title={`Advance to ${getQuickActionLabel(cardNextStatus)}`}
                      aria-label={`Advance order to ${getQuickActionLabel(cardNextStatus)}`}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-xs font-medium transition ${QUICK_ACTION_BUTTON_STYLE[cardNextStatus].className}`}
                    >
                      {getQuickActionLabel(cardNextStatus)}
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}

        {displayedOrders.length === 0 && (
          <div className="rounded-lg bg-muted px-4 py-4 text-center text-sm text-muted-foreground">
            {emptyStateMessage}
          </div>
        )}
      </div>

      {selectedOrder && (
        <OrderDetailsPanel
          order={selectedOrder}
          onClose={handleCloseDetails}
          formatter={formatter}
        />
      )}

      {/* Quick-advance follow-up modal: same "Ready" (WhatsApp pickup notice)
          / "Delivering" (copy delivery address) behavior as the details
          panel, but reachable straight from the table/card quick-advance
          button. Stops propagation so a click inside it doesn't bubble up
          and open the row's details panel underneath. */}
      {floristPrompt && (
        <FloristAssignDialog
          order={floristPrompt.order}
          nextStatus={floristPrompt.nextStatus}
          defaultFlorist={floristPrompt.order.florist || pickRandomFlorist()}
          onCancel={() => setFloristPrompt(null)}
          onConfirm={(florist) => {
            const { order, nextStatus } = floristPrompt
            setFloristPrompt(null)
            runAdvance(order, nextStatus, florist)
          }}
        />
      )}

      {actionModal && actionOrder && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px] sm:items-center"
          onClick={(event) => {
            event.stopPropagation()
            handleCloseActionModal()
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
                      {(() => {
                        const customerPhone = customers.find(
                          (customer) => customer.name === actionOrder.customerName,
                        )?.phone
                        return customerPhone ? ` · ${customerPhone}` : ''
                      })()}
                    </p>
                  </div>
                </div>
                <div className="rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground/90">
                  {buildReadyForPickupMessage(
                    actionOrder.customerName,
                    resolveOrderProductDisplay(catalogProducts, actionOrder).name,
                    actionOrder.branch,
                  )}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleCloseActionModal}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full px-5 text-sm font-medium text-muted-foreground transition hover:bg-muted"
                  >
                    Close
                  </button>
                  <a
                    href={buildWhatsAppLink(
                      customers.find(
                        (customer) => customer.name === actionOrder.customerName,
                      )?.phone,
                      buildReadyForPickupMessage(
                        actionOrder.customerName,
                        resolveOrderProductDisplay(catalogProducts, actionOrder).name,
                        actionOrder.branch,
                      ),
                    )}
                    target="_blank"
                    rel="noreferrer"
                    onClick={handleCloseActionModal}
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
                  {actionOrder.deliveryAddress ?? 'No delivery address on file for this order.'}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleCloseActionModal}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full px-5 text-sm font-medium text-muted-foreground transition hover:bg-muted"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    disabled={!actionOrder.deliveryAddress}
                    onClick={() => {
                      if (!actionOrder.deliveryAddress) return
                      navigator.clipboard
                        .writeText(actionOrder.deliveryAddress)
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
    </section>
  )
}
