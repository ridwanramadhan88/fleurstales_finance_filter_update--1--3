/**
 * @file ordersTableShared.tsx
 * @description Shared label maps, filter options, and pure(-ish) helper
 * functions used by both OrdersTableView (the table/cards) and
 * OrderDetailsPanel (the details drawer). Split out of OrdersTableView.tsx
 * so both consumers can depend on one source of truth instead of the panel
 * reaching into the table component's internals.
 *
 * `advanceOrderStatus` is the one function here with a side effect (it
 * writes to the runtime store and shows a toast) — it lives alongside the
 * pure helpers because both the table's quick-advance controls and the
 * details panel's "Next status" button need the exact same undo-able
 * behavior.
 */

import type { ComponentType } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Hourglass,
  Navigation,
  Package,
  PackageCheck,
  RefreshCw,
  UserCheck,
  XCircle,
} from 'lucide-react'
import type { DateRange } from 'react-day-picker'
import type { OrdersSubTabId } from './OrdersSubTabs'
import type {
  OrderFulfillment,
  OrderSource,
  OrderStatus,
  OrderTableRow,
  PaymentStatus,
} from '../../types/orders'
import type { OrderActivityEvent } from '../../store/orderRuntimeStore'
import type { CatalogProduct } from '../../store/catalogStoreTypes'
import { resolveOrderProductDisplay } from '../../domain/catalogDomain'
import type { ChipTone } from '../ui/chip'
import { toast } from '../../hooks/use-toast'
import { ToastAction } from '../ui/toast'
import type { OrderStatusFilter } from './OrdersTableView'

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending_verification: 'Pending',
  confirmed: 'Confirmed',
  processing: 'Processing',
  ready: 'Ready',
  delivering: 'Delivering',
  delivered: 'Delivered',
  picked_up: 'Picked up',
  cancelled: 'Cancelled',
  failed: 'Failed',
}

/**
 * @description Icon per order status. Status is intentionally colorless now
 * (color is reserved for the time-until-delivery/pickup chip and for
 * payment states that need attention) — the icon carries the meaning
 * instead of a tint.
 */
export const STATUS_ICONS: Record<OrderStatus, ComponentType<{ className?: string }>> = {
  pending_verification: Hourglass,
  confirmed: CheckCircle2,
  processing: RefreshCw,
  ready: Package,
  delivering: Navigation,
  delivered: PackageCheck,
  picked_up: UserCheck,
  cancelled: XCircle,
  failed: AlertTriangle,
}

/**
 * @description Human-facing labels for order source.
 */
export const SOURCE_LABELS: Record<OrderSource, string> = {
  whatsapp: 'WhatsApp',
  walk_in: 'Walk-in',
  customer_app: 'Customer app',
}

/**
 * @description Labels for payment status values.
 */
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Unpaid',
  partial: 'Partial payment',
  paid: 'Paid',
  refund_pending: 'Refund pending',
  refunded: 'Refunded',
}

/**
 * @description Chip tone per payment status, paired with STATUS_CHIP_TONE so
 * the status strip in Order Details uses two consistent StatusChips instead
 * of one hand-rolled pill with a dot and one without.
 */
export const PAYMENT_CHIP_TONE: Record<PaymentStatus, ChipTone> = {
  unpaid: 'destructive',
  partial: 'warning',
  paid: 'success',
  refund_pending: 'info',
  refunded: 'neutral',
}

/**
 * @description Solid-dot color per payment status, used for the compact
 * indicator next to Total in the desktop table row — a paid order looks
 * identical to an unpaid one there otherwise (bug 7 in the UX polish list).
 */
export const PAYMENT_DOT_TONE: Record<PaymentStatus, string> = {
  unpaid: 'bg-destructive',
  partial: 'bg-warning',
  paid: 'bg-success',
  refund_pending: 'bg-info',
  refunded: 'bg-muted-foreground/50',
}

/**
 * @description Chip tone + label for the time-until-delivery/pickup chip.
 * Color is reserved for orders that need attention: red once the ETA has
 * passed (late), orange once it's under 1 hour away (dueSoon). Anything
 * still comfortably on time (onTrack) is shown with no color (neutral) so
 * the color only draws the eye when it matters.
 */
export const URGENCY_CHIP: Record<OrderUrgency, { label: string; tone: ChipTone }> = {
  late: { label: 'Late', tone: 'destructive' },
  dueSoon: { label: 'Due soon', tone: 'warning' },
  onTrack: { label: 'On track', tone: 'neutral' },
  done: { label: 'Ready', tone: 'neutral' },
}

/**
 * @description Background tint for the order card/row, based on status:
 * - Everything from Pending through Ready (and Delivering) stays plain
 *   white/card — no tint while the order is still in motion.
 * - Finished successfully (delivered / picked up): a faint green tint.
 * - Cancelled / failed: a faint red tint.
 * This is a subtle background wash only — the time chip is still what
 * carries the strong, attention-grabbing color.
 */
export const ORDER_CARD_BG: Record<OrderStatus, string> = {
  pending_verification: 'bg-card',
  confirmed: 'bg-card',
  processing: 'bg-card',
  ready: 'bg-card',
  delivering: 'bg-card',
  delivered: 'bg-success/5',
  picked_up: 'bg-success/5',
  cancelled: 'bg-destructive/5',
  failed: 'bg-destructive/5',
}

/**
 * @description Statuses that only make sense for a "delivery" order (a
 * courier taking the order to the customer).
 */
export const DELIVERY_ONLY_STATUS_IDS: OrderStatus[] = ['delivering', 'delivered']

/**
 * @description Statuses that only make sense for a "pickup" order (the
 * customer collecting the order themselves).
 */
export const PICKUP_ONLY_STATUS_IDS: OrderStatus[] = ['ready', 'picked_up']

/**
 * @description Returns the status pipeline (in order) for an order, aware of
 * fulfillment type:
 * - Delivery orders: Pending → Confirmed → Processing → Ready → Delivering → Finished
 * - Pickup orders:   Pending → Confirmed → Processing → Ready to pick up → Finished
 * "Confirmed" is part of every order's pipeline regardless of whether it's
 * scheduled for today or a future day.
 * `cancelled` / `failed` are appended as exception states, not part of the
 * happy-path pipeline itself.
 */
export const getOrderStatusOptionsForFulfillment = (
  fulfillment: OrderFulfillment,
  // Retained for backwards compatibility with existing call sites; the
  // pipeline no longer varies based on this flag since "Confirmed" is now
  // part of every order's flow, today's included.
  _isFutureOrderFlag: boolean = false,
): { id: OrderStatus; label: string }[] => {
  const finishedId: OrderStatus = fulfillment === 'delivery' ? 'delivered' : 'picked_up'
  const readyLabel = 'Ready'

  const orderedIds: OrderStatus[] = [
    'pending_verification',
    'confirmed',
    'processing',
    'ready',
    ...(fulfillment === 'delivery' ? (['delivering'] as OrderStatus[]) : []),
    finishedId,
    'cancelled',
    'failed',
  ]

  return orderedIds.map((id) => ({
    id,
    label:
      id === 'ready'
        ? readyLabel
        : id === finishedId
          ? 'Finished'
          : STATUS_LABELS[id],
  }))
}

/**
 * @description Color/animation styling for each pipeline stage:
 * Pending = grey, Confirm/Processing = blue, Ready/Delivering = green
 * (outline), Finished = filled green. Shared by the horizontal top stepper
 * and the vertical timeline list so both stay visually consistent.
 */
export interface StatusStageStyle {
  currentDot: string
  doneDot: string
  currentText: string
  pulse: boolean
}

export const STATUS_STAGE_STYLE: Record<OrderStatus, StatusStageStyle> = {
  pending_verification: {
    currentDot: 'bg-slate-400 ring-4 ring-slate-400/20',
    doneDot: 'bg-slate-400',
    currentText: 'text-slate-500',
    pulse: true,
  },
  confirmed: {
    currentDot: 'bg-blue-500 ring-4 ring-blue-500/20',
    doneDot: 'bg-blue-500',
    currentText: 'text-blue-600',
    pulse: true,
  },
  processing: {
    currentDot: 'bg-blue-500 ring-4 ring-blue-500/20',
    doneDot: 'bg-blue-500',
    currentText: 'text-blue-600',
    pulse: true,
  },
  ready: {
    currentDot: 'bg-emerald-500 ring-4 ring-emerald-500/20',
    doneDot: 'bg-emerald-500',
    currentText: 'text-emerald-600',
    pulse: true,
  },
  delivering: {
    currentDot: 'bg-emerald-500 ring-4 ring-emerald-500/20',
    doneDot: 'bg-emerald-500',
    currentText: 'text-emerald-600',
    pulse: true,
  },
  delivered: {
    currentDot: 'bg-emerald-600 ring-4 ring-emerald-600/25',
    doneDot: 'bg-emerald-600',
    currentText: 'text-emerald-700',
    pulse: false,
  },
  picked_up: {
    currentDot: 'bg-emerald-600 ring-4 ring-emerald-600/25',
    doneDot: 'bg-emerald-600',
    currentText: 'text-emerald-700',
    pulse: false,
  },
  cancelled: {
    currentDot: 'bg-destructive ring-4 ring-destructive/20',
    doneDot: 'bg-destructive',
    currentText: 'text-destructive',
    pulse: false,
  },
  failed: {
    currentDot: 'bg-destructive ring-4 ring-destructive/20',
    doneDot: 'bg-destructive',
    currentText: 'text-destructive',
    pulse: false,
  },
}

/**
 * @description Styling for the one-tap "quick advance" button (mobile card +
 * desktop row), colored to match the status it's advancing the order *to* —
 * e.g. advancing into "Ready" shows a green button. The final step reads
 * "Finished" instead of the raw delivered/picked-up status name, with a
 * solid filled green background so it stands out as the last action.
 */
export interface QuickActionButtonStyle {
  className: string
  /** True for the terminal step (delivered/picked up) — shows "Finished" instead of the raw status label. */
  isFinishStep: boolean
}

export const QUICK_ACTION_BUTTON_STYLE: Record<OrderStatus, QuickActionButtonStyle> = {
  pending_verification: {
    className: 'border border-blue-300 bg-blue-50 text-blue-600 hover:bg-blue-100',
    isFinishStep: false,
  },
  confirmed: {
    className: 'border border-blue-300 bg-blue-50 text-blue-600 hover:bg-blue-100',
    isFinishStep: false,
  },
  processing: {
    className: 'border border-blue-300 bg-blue-50 text-blue-600 hover:bg-blue-100',
    isFinishStep: false,
  },
  ready: {
    className: 'border border-blue-300 bg-blue-50 text-blue-600 hover:bg-blue-100',
    isFinishStep: false,
  },
  delivering: {
    className: 'border border-blue-300 bg-blue-50 text-blue-600 hover:bg-blue-100',
    isFinishStep: false,
  },
  delivered: {
    className: 'border border-transparent bg-emerald-600 text-white hover:bg-emerald-600/90',
    isFinishStep: true,
  },
  picked_up: {
    className: 'border border-transparent bg-emerald-600 text-white hover:bg-emerald-600/90',
    isFinishStep: true,
  },
  cancelled: {
    className: 'border border-destructive/30 bg-destructive/5 text-destructive hover:bg-destructive/10',
    isFinishStep: false,
  },
  failed: {
    className: 'border border-destructive/30 bg-destructive/5 text-destructive hover:bg-destructive/10',
    isFinishStep: false,
  },
}

/**
 * @description Label to show on the quick-advance button for a given target
 * status — the terminal delivered/picked-up steps both read "Finished"
 * instead of exposing the raw backend status name.
 */
export const getQuickActionLabel = (status: OrderStatus): string =>
  QUICK_ACTION_BUTTON_STYLE[status].isFinishStep ? 'Finished' : STATUS_LABELS[status]


export const BRANCH_LOCATION_LINKS: Record<string, string> = {
  Pahoman: 'https://maps.app.goo.gl/tyzUojUyjuAMYNdA9',
  Kedamaian: 'https://maps.app.goo.gl/AW6UF3Lr6SrFWxYBA',
}

/**
 * @description Normalizes a local Indonesian phone number (e.g.
 * "0819 7777 8888") into the digits-only, country-code-prefixed format
 * wa.me expects (e.g. "6281977778888").
 */
export const toWhatsAppPhoneDigits = (rawPhone: string): string => {
  const digits = rawPhone.replace(/[^\d]/g, '')
  if (digits.startsWith('62')) return digits
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  return digits
}

/**
 * @description Builds the "your order is ready for pickup" WhatsApp message
 * text, per the required copy/template.
 */
export const buildReadyForPickupMessage = (
  customerName: string,
  productName: string,
  branch: string,
): string => {
  const locationLink = BRANCH_LOCATION_LINKS[branch] ?? ''
  return `Hi kak ${customerName}, Orderan kakak ${productName} sudah ready yaa. Untuk alamat pick up di ${branch} ${locationLink}`
}

/**
 * @description Builds a wa.me deep link that pre-fills the given message. If
 * no phone number is known, falls back to the generic WhatsApp compose link
 * (opens the app so staff can still pick the contact manually).
 */
export const buildWhatsAppLink = (phone: string | undefined, message: string): string => {
  const encoded = encodeURIComponent(message)
  if (!phone) return `https://wa.me/?text=${encoded}`
  return `https://wa.me/${toWhatsAppPhoneDigits(phone)}?text=${encoded}`
}

/**
 * @description Options helper: order source for editing.
 */
export const ORDER_SOURCE_OPTIONS: { id: OrderSource; label: string }[] = [
  { id: 'whatsapp', label: SOURCE_LABELS.whatsapp },
  { id: 'walk_in', label: SOURCE_LABELS.walk_in },
  { id: 'customer_app', label: SOURCE_LABELS.customer_app },
]

/**
 * @description Options helper: fulfillment types for editing.
 */
export const FULFILLMENT_OPTIONS: { id: OrderFulfillment; label: string }[] = [
  { id: 'delivery', label: 'Delivery' },
  { id: 'pickup', label: 'Pickup' },
]

/**
 * @description Options helper: payment statuses for editing.
 */
export const PAYMENT_STATUS_OPTIONS: { id: PaymentStatus; label: string }[] = [
  { id: 'unpaid', label: PAYMENT_STATUS_LABELS.unpaid },
  { id: 'partial', label: PAYMENT_STATUS_LABELS.partial },
  { id: 'paid', label: PAYMENT_STATUS_LABELS.paid },
  { id: 'refund_pending', label: PAYMENT_STATUS_LABELS.refund_pending },
  { id: 'refunded', label: PAYMENT_STATUS_LABELS.refunded },
]

/**
 * @description Options for the mobile sort-by dropdown, combining column + direction
 * into a single selectable value (desktop uses clickable column headers instead).
 */
export const MOBILE_SORT_OPTIONS: { value: string; label: string }[] = [
  { value: 'eta:asc', label: 'Time: soonest first' },
  { value: 'eta:desc', label: 'Time: latest first' },
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
  { value: 'order:asc', label: 'Customer A → Z' },
  { value: 'order:desc', label: 'Customer Z → A' },
  { value: 'status:asc', label: 'Status A → Z' },
  { value: 'total:desc', label: 'Total: High → Low' },
  { value: 'total:asc', label: 'Total: Low → High' },
  { value: 'fulfillment:asc', label: 'Fulfillment A → Z' },
  { value: 'florist:asc', label: 'Florist A → Z' },
]

/**
 * @description Options for the status dropdown filter (Layer 2 filter).
 */
export const STATUS_FILTER_OPTIONS: { id: OrderStatusFilter; label: string }[] = [
  { id: 'all', label: 'All statuses' },
  { id: 'pending_verification', label: 'Pending' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'processing', label: 'Processing' },
  { id: 'ready', label: 'Ready' },
  { id: 'delivering', label: 'Delivering' },
  { id: 'picked_up', label: 'Picked up' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'failed', label: 'Failed' },
]

/**
 * @description UI-only high-level status groups for scanning and filtering.
 * Backend statuses remain unchanged; this is purely a visual / UX abstraction.
 *
 * Conceptual mapping:
 * - New: Pending Verification, Confirmed
 * - Processing: Processing
 * - Ready: Ready
 * - Delivering: Delivering
 * - Finished: Delivered, Picked up, Cancelled, Failed
 */
export type UiStatusGroup = 'new' | 'processing' | 'ready' | 'delivering' | 'finished'

/**
 * @description Human-facing labels for the UI status groups.
 */
export const STATUS_GROUP_LABELS: Record<UiStatusGroup, string> = {
  new: 'New',
  processing: 'Processing',
  ready: 'Ready',
  delivering: 'Delivering',
  finished: 'Finished',
}

/**
 * @description Mapping from backend statuses into UI status groups.
 * This does not modify the underlying status values.
 */
export const STATUS_GROUP_FROM_STATUS: Record<OrderStatus, UiStatusGroup> = {
  pending_verification: 'new',
  confirmed: 'new',
  processing: 'processing',
  ready: 'ready',
  delivering: 'delivering',
  delivered: 'finished',
  picked_up: 'finished',
  cancelled: 'finished',
  failed: 'finished',
}

/**
 * @description Options for the UI status group filter (Layer 3 filter).
 * Defaults to "All".
 */
export const STATUS_GROUP_FILTER_OPTIONS: { id: UiStatusGroup | 'all'; label: string }[] =
  [
    { id: 'all', label: 'All' },
    { id: 'new', label: STATUS_GROUP_LABELS.new },
    { id: 'processing', label: STATUS_GROUP_LABELS.processing },
    { id: 'ready', label: STATUS_GROUP_LABELS.ready },
    { id: 'delivering', label: STATUS_GROUP_LABELS.delivering },
    { id: 'finished', label: STATUS_GROUP_LABELS.finished },
  ]

/**
 * @description Columns the orders list can be sorted by. Available on every
 * scope/tab (Active and Completed) since they share this component.
 */
export type OrderSortKey =
  | 'order'
  | 'source'
  | 'fulfillment'
  | 'status'
  | 'florist'
  | 'total'
  | 'createdAt'
  | 'eta'

/**
 * @description Sort direction for the currently selected column.
 */
export type SortDirection = 'asc' | 'desc'

/**
 * @description Attempts to parse a createdAtLabel (e.g. "12 Apr 2026 · 10:15")
 * into a timestamp for chronological sorting. Falls back to 0 (oldest) when
 * the label can't be parsed, so unparsable rows sort last in "newest first".
 */
export const getCreatedAtTimestamp = (label: string): number => {
  const cleaned = label.replace('·', '').trim()
  const parsed = new Date(cleaned)
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime()
}

/**
 * @description Whether an order's unpaid status is actually worth flagging.
 * Unpaid is the normal, default state for a brand-new order still awaiting
 * verification — that's not a problem. It only becomes one once the order
 * has been processed (moved past the "new" group) *and* has stayed unpaid
 * for a meaningful stretch of time (5+ hours) since it was created. Before
 * that threshold, it's still just normal in-progress bookkeeping and
 * shouldn't compete for attention with orders that are genuinely late.
 */
export const isPaymentOverdue = (order: OrderTableRow): boolean => {
  if (order.paymentStatus !== 'unpaid') return false
  if (STATUS_GROUP_FROM_STATUS[order.status] === 'new') return false

  const createdAtMs = getCreatedAtTimestamp(order.createdAtLabel)
  if (!createdAtMs) return false

  const hoursSinceCreated = (nowInJakarta().getTime() - createdAtMs) / (1000 * 60 * 60)
  return hoursSinceCreated >= 5
}

/**
 * @description The business always operates on Indonesia (WIB / GMT+7) time,
 * regardless of the timezone the staff device happens to be set to. Rather
 * than trusting `new Date()` (which reflects the browser/device's local
 * timezone), this derives "now" in GMT+7 by reading the UTC wall-clock time
 * and adding the fixed 7-hour offset. The returned Date's local getters
 * (getHours/getDate/etc.) are then used as if they were GMT+7 getters — this
 * only works correctly if callers avoid mixing this with a device-local
 * `new Date()` elsewhere, which is why every "now" in this file goes through
 * this helper.
 */
export const toJakarta = (date: Date): Date => {
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60 * 1000
  return new Date(utcMs + 7 * 60 * 60 * 1000)
}

export const nowInJakarta = (): Date => toJakarta(new Date())

export const getLocalDateString = (date: Date): string => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export const addDays = (date: Date, days: number): Date => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export const parseOrderDateString = (order: OrderTableRow): string | undefined => {
  if (order.etaDate) return order.etaDate
  if (!order.etaLabel) return undefined

  const lower = order.etaLabel.toLowerCase()
  const today = nowInJakarta()

  if (lower.includes('today')) return getLocalDateString(today)
  if (lower.includes('tomorrow')) return getLocalDateString(addDays(today, 1))

  const match = order.etaLabel.match(/(\d{1,2})\s+([a-zA-Z]{3})\s+(\d{4})/)
  if (match) {
    const day = Number(match[1])
    const year = Number(match[3])
    const months: Record<string, number> = {
      jan: 0,
      feb: 1,
      mar: 2,
      apr: 3,
      mei: 4,
      jun: 5,
      jul: 6,
      ags: 7,
      aug: 7,
      sep: 8,
      okt: 9,
      oct: 9,
      nov: 10,
      des: 11,
      dec: 11,
    }
    const month = months[match[2].toLowerCase().substring(0, 3)]
    if (month !== undefined) {
      return getLocalDateString(new Date(year, month, day))
    }
  }

  // Many status-driven labels (e.g. "Pickup · 16:00", "Delivered · 18:45",
  // "Attempted · 19:30", "Was · 17:00") carry only a time, not an explicit
  // date or the word "today"/"tomorrow". These represent orders scheduled or
  // resolved on the current operating day, so treat a bare time-only label
  // as "today" rather than dropping the order from every date scope. This
  // is what caused the header chips (which don't filter by date) to disagree
  // with the list below (which silently excluded undated orders entirely).
  const hasTimeOnly = /(\d{1,2})[:.](\d{2})/.test(order.etaLabel)
  if (hasTimeOnly) return getLocalDateString(today)

  return undefined
}

export const getOrderTimeString = (order: OrderTableRow): string => {
  const match = order.etaLabel?.match(/(\d{1,2})[:.](\d{2})/)
  if (!match) return ''
  return `${match[1].padStart(2, '0')}:${match[2]}`
}

export const getOrderDateTime = (order: OrderTableRow): Date | null => {
  const dateString = parseOrderDateString(order)
  if (!dateString) return null

  const [year, month, day] = dateString.split('-').map(Number)
  const [hour = 0, minute = 0] = getOrderTimeString(order)
    .split(':')
    .map(Number)
  return new Date(year, month - 1, day, hour, minute, 0, 0)
}

export const isFutureOrder = (order: OrderTableRow): boolean => {
  const orderDate = getOrderDateTime(order)
  if (!orderDate) return false

  const today = nowInJakarta()
  today.setHours(0, 0, 0, 0)

  const compareDate = new Date(orderDate)
  compareDate.setHours(0, 0, 0, 0)
  return compareDate > today
}

/**
 * @description Resolves a comparable timestamp for an order's ETA label, for
 * sorting by "soonest due first". Orders with no parseable ETA sort to the
 * very end (treated as +Infinity) rather than the beginning.
 */
export const getEtaTimestamp = (order: OrderTableRow): number => {
  const eta = getOrderDateTime(order) ?? getEtaDateFromLabel(order.etaLabel ?? null)
  return eta ? eta.getTime() : Number.POSITIVE_INFINITY
}

/**
 * @description Compares two orders by the given sort key, ascending. Callers
 * flip the sign for descending order.
 */
export const compareOrders = (
  a: OrderTableRow,
  b: OrderTableRow,
  key: OrderSortKey,
  catalogProducts: CatalogProduct[] = [],
): number => {
  switch (key) {
    case 'order':
      return getOrderDisplayLabel(a, catalogProducts).localeCompare(
        getOrderDisplayLabel(b, catalogProducts),
      )
    case 'source':
      return SOURCE_LABELS[a.source].localeCompare(SOURCE_LABELS[b.source])
    case 'fulfillment':
      return a.fulfillment.localeCompare(b.fulfillment)
    case 'status':
      return STATUS_LABELS[a.status].localeCompare(STATUS_LABELS[b.status])
    case 'florist':
      return (a.florist ?? '').localeCompare(b.florist ?? '')
    case 'total':
      return a.totalIdr - b.totalIdr
    case 'createdAt':
      return (
        getCreatedAtTimestamp(a.createdAtLabel) -
        getCreatedAtTimestamp(b.createdAtLabel)
      )
    case 'eta':
      return getEtaTimestamp(a) - getEtaTimestamp(b)
    default:
      return 0
  }
}

/**
 * @description Sorts a list of orders by the given key/direction without
 * mutating the input array.
 */
export const sortOrders = (
  orders: OrderTableRow[],
  key: OrderSortKey,
  direction: SortDirection,
  catalogProducts: CatalogProduct[] = [],
): OrderTableRow[] => {
  const sorted = [...orders].sort((a, b) => compareOrders(a, b, key, catalogProducts))
  return direction === 'asc' ? sorted : sorted.reverse()
}

/**
 * @description Statuses considered "finished" for urgency-sorting purposes:
 * there's nothing left to act on, so these orders always sink to the bottom
 * of the list regardless of their ETA.
 */
const FINISHED_STATUSES: OrderStatus[] = ['delivered', 'picked_up', 'cancelled', 'failed']

/**
 * @description The list's one and only sort order: soonest-due-first by ETA,
 * with any already-finished order (delivered/picked up/cancelled/failed)
 * pushed to the bottom regardless of its ETA. This replaces manual
 * column/dropdown sorting so staff always see what needs attention next.
 */
export const sortOrdersByUrgency = (orders: OrderTableRow[]): OrderTableRow[] => {
  return [...orders].sort((a, b) => {
    const aFinished = FINISHED_STATUSES.includes(a.status)
    const bFinished = FINISHED_STATUSES.includes(b.status)
    if (aFinished !== bFinished) return aFinished ? 1 : -1
    return getEtaTimestamp(a) - getEtaTimestamp(b)
  })
}

/**
 * @description Builds the combined "(Customer Name) - (Product Name) (Order No)"
 * label used everywhere an order needs a single, human-friendly identity
 * instead of separate Order / Customer columns.
 */
export const getOrderDisplayLabel = (
  order: OrderTableRow,
  catalogProducts: CatalogProduct[] = [],
): string => {
  const product = resolveOrderProductDisplay(catalogProducts, order).name
  return `${order.customerName} - ${product} (${order.orderNumber})`
}

/**
 * @description Placeholder florist roster used to populate the "Assign
 * florist" dropdown shown whenever an order is advanced to the next status.
 * This stands in for a real roster until florist identity is wired up to
 * employee accounts — at that point this list (and the random-pick helper
 * below) should be replaced with the actual logged-in-branch employee list.
 */
export const MOCK_FLORISTS: string[] = [
  'Siti Rahayu',
  'Dewi Anggraini',
  'Putri Wulandari',
  'Ayu Lestari',
  'Rina Marlina',
  'Fitriani Zahra',
  'Nadia Kusuma',
  'Melati Sari',
]

/**
 * @description Picks a random name from the placeholder florist roster —
 * used only to pre-select a sensible default in the "Assign florist"
 * dropdown (staff can still change it before confirming).
 */
export const pickRandomFlorist = (): string =>
  MOCK_FLORISTS[Math.floor(Math.random() * MOCK_FLORISTS.length)]

/**
 * @description Returns the "next" status along the main happy-path lifecycle
 * for a given order, aware of both fulfillment type and whether the order is
 * scheduled for today or a future day (see getOrderStatusOptionsForFulfillment
 * for the exact pipelines). Delivery orders pass through an extra
 * "delivering" leg before finishing; only future (not-today) orders get a
 * "Confirm" step between Pending and Processing.
 */
export const getNextStatus = (
  order: Pick<OrderTableRow, 'status' | 'fulfillment' | 'etaDate' | 'etaLabel'>,
): OrderStatus | null => {
  const pipeline = getOrderStatusOptionsForFulfillment(
    order.fulfillment,
    isFutureOrder(order as OrderTableRow),
  )
    .map((option) => option.id)
    .filter((id) => id !== 'cancelled' && id !== 'failed')

  const currentIndex = pipeline.indexOf(order.status)
  if (currentIndex === -1 || currentIndex === pipeline.length - 1) return null
  return pipeline[currentIndex + 1]
}

/**
 * @description Moves an order to a new status, logs an activity event, and
 * surfaces an "Undo" toast so a mis-tap on the quick-advance control (row
 * button, card button, or the details panel's "Next status" button) doesn't
 * silently stick — staff can undo it immediately without re-opening the
 * order and manually rolling the status back (bug 4 in the data/logic gap
 * list).
 *
 * `quick` distinguishes a one-tap advance from a full edit-and-save so the
 * activity timeline can tell the two apart later (bug 9).
 */
export const advanceOrderStatus = ({
  order,
  nextStatus,
  updateOrderStatus,
  addActivity,
  actorName,
  quick,
}: {
  order: OrderTableRow
  nextStatus: OrderStatus
  /**
   * `ordersStore.updateOrderStatus` — the single writer for `status` and
   * `completedAt`. Deliberately NOT the runtime patch store's `updateOrder`:
   * patches are layered on top of the base order on every render and never
   * cleared, so writing status there would freeze it at whatever value was
   * last patched, silently overriding any later status change made through
   * a different path (e.g. the Details Panel save, or a second advance).
   * That exact bug previously caused delivered/picked-up orders to never
   * show up in the Finance verification queue.
   */
  updateOrderStatus: (orderNumber: string, status: OrderStatus) => void
  addActivity: (
    orderNumber: string,
    event: Omit<OrderActivityEvent, 'id' | 'at'>,
  ) => void
  actorName: string
  quick: boolean
}) => {
  const previousStatus = order.status

  // ordersStore.updateOrderStatus is also responsible for stamping
  // `completedAt` when the new status is one of the "finished" statuses
  // (ready / delivered / picked_up) — see its implementation for the
  // single source of truth on that behavior.
  updateOrderStatus(order.orderNumber, nextStatus)
  addActivity(order.orderNumber, {
    kind: 'status',
    description: quick
      ? `Status advanced to ${STATUS_LABELS[nextStatus]} · quick action`
      : `Status advanced to ${STATUS_LABELS[nextStatus]}`,
    actor: actorName,
  })

  toast({
    title: `${order.orderNumber} moved to ${STATUS_LABELS[nextStatus]}`,
    description: order.customerName,
    action: (
      <ToastAction
        altText="Undo status change"
        onClick={() => {
          // Explicit completedAtOverride restores the order's original
          // completedAt (captured in `order` before this advance) instead
          // of updateOrderStatus re-stamping it to "now" — matters when
          // undoing a second advance whose previousStatus was itself a
          // finished status (e.g. delivering -> back to ready).
          updateOrderStatus(order.orderNumber, previousStatus, order.completedAt)
          addActivity(order.orderNumber, {
            kind: 'status',
            description: `Status reverted to ${STATUS_LABELS[previousStatus]} · undo`,
            actor: actorName,
          })
        }}
      >
        Undo
      </ToastAction>
    ),
  })
}

/**
 * @description Returns a list of orders filtered by high-level scope.
 * Conceptually:
 * - Active: all non-terminal statuses.
 * - Completed: delivered, cancelled, failed.
 * Any legacy scope other than "completed" is treated as "active".
 */
export const filterOrdersByScope = (
  scope: OrdersSubTabId,
  orders: OrderTableRow[],
  dateRange?: DateRange,
): OrderTableRow[] => {
  const today = nowInJakarta()
  const todayStr = getLocalDateString(today)

  return orders.filter((order) => {
    const orderDateStr = parseOrderDateString(order)

    if (!orderDateStr) return false

    if (scope === 'today') {
      return orderDateStr === todayStr
    }

    if (scope === 'future') {
      return orderDateStr > todayStr
    }

    if (scope === 'custom') {
      if (!dateRange || (!dateRange.from && !dateRange.to)) return true

      const [y, m, d] = orderDateStr.split('-').map(Number)
      const orderDate = new Date(y, m - 1, d)

      if (dateRange.from) {
        const fromCompare = new Date(dateRange.from)
        fromCompare.setHours(0, 0, 0, 0)
        if (orderDate < fromCompare) return false
      }

      if (dateRange.to) {
        const toCompare = new Date(dateRange.to)
        toCompare.setHours(23, 59, 59, 999)
        if (orderDate > toCompare) return false
      }

      return true
    }

    return true
  })
}

/**
 * @description Urgency/priority buckets used to surface time sensitivity in the list.
 * This is a coarse, UI-only indicator for faster scanning.
 * `done` covers orders that have already reached a resolved state (ready,
 * delivered, picked up) — these are intentionally decoupled from the ETA
 * clock, since a passed ETA no longer means anything once staff has acted.
 */
export type OrderUrgency = 'late' | 'dueSoon' | 'onTrack' | 'done'

/**
 * @description Display labels for urgency/priority buckets.
 */
export const URGENCY_LABELS: Record<OrderUrgency, string> = {
  late: 'Late',
  dueSoon: 'Due soon',
  onTrack: 'On track',
  done: 'Ready',
}

/**
 * @description Attempts to derive an ETA Date from an order's ETA-like label.
 * Interprets the first "HH:MM" pattern in the label as a time today.
 */
export const getEtaDateFromLabel = (etaLabel?: string | null): Date | null => {
  if (!etaLabel) return null

  const match = etaLabel.match(/(\d{1,2})[:.](\d{2})/)
  if (!match) return null

  const hours = Number(match[1])
  const minutes = Number(match[2])

  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    return null
  }

  const eta = nowInJakarta()
  eta.setHours(hours, minutes, 0, 0)
  return eta
}

/**
 * @description Derives a time-until-delivery/pickup bucket for the order,
 * used to color the time chip. All comparisons are done against the current
 * time in GMT+7 (Asia/Jakarta), regardless of the staff device's timezone:
 * - Late (red): ETA has already passed, or the order is a terminal exception
 *   (cancelled/failed).
 * - Due soon (orange): ETA is less than 1 hour away.
 * - On track (no color): ETA is more than 1 hour away, or no ETA is
 *   available — still comfortably on time, so no color is needed to draw
 *   attention.
 * - Done (green): the order already reached a resolved state (ready,
 *   delivered, picked up) — once staff has acted, a passed ETA is no longer
 *   meaningful, so these statuses are deliberately taken out of the ETA
 *   clock entirely rather than falling through to "late".
 */
/**
 * @description Formats an order's `completedAt` ISO timestamp into a
 * "Today · HH.mm" / "Tomorrow · HH.mm" / "DD Mon · HH.mm" label, the same
 * shape used for ETA labels elsewhere — computed against Jakarta (GMT+7)
 * wall-clock time regardless of the viewing device's timezone.
 */
export const formatCompletionLabel = (completedAt: string): string => {
  const completedJakarta = toJakarta(new Date(completedAt))
  const today = nowInJakarta()

  const completedDateStr = getLocalDateString(completedJakarta)
  const todayStr = getLocalDateString(today)
  const tomorrowStr = getLocalDateString(addDays(today, 1))

  let dateLabel: string
  if (completedDateStr === todayStr) {
    dateLabel = 'Today'
  } else if (completedDateStr === tomorrowStr) {
    dateLabel = 'Tomorrow'
  } else {
    dateLabel = completedJakarta.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
    })
  }

  const hh = String(completedJakarta.getHours()).padStart(2, '0')
  const mm = String(completedJakarta.getMinutes()).padStart(2, '0')
  return `${dateLabel} · ${hh}.${mm}`
}

/**
 * @description Whether an order was completed (moved to ready / delivered /
 * picked_up) after its original ETA — used to keep the time chip red even
 * once the order is done, instead of switching to green, when it finished
 * late.
 */
export const wasCompletedLate = (order: OrderTableRow): boolean => {
  if (!order.completedAt) return false

  const eta = getOrderDateTime(order) ?? getEtaDateFromLabel(order.etaLabel ?? null)
  if (!eta) return false

  return new Date(order.completedAt).getTime() > eta.getTime()
}

export const getOrderUrgency = (order: OrderTableRow): OrderUrgency => {
  // Exceptions are always treated as late from an operational perspective.
  if (order.status === 'failed' || order.status === 'cancelled') {
    return 'late'
  }

  // Resolved statuses are done regardless of what the ETA clock says — but
  // if the order finished after its original ETA, keep it red instead of
  // switching to green, so a late order doesn't quietly look fine just
  // because it's now finished.
  if (
    order.status === 'ready' ||
    order.status === 'delivered' ||
    order.status === 'picked_up'
  ) {
    return wasCompletedLate(order) ? 'late' : 'done'
  }

  const eta = getOrderDateTime(order) ?? getEtaDateFromLabel(order.etaLabel ?? null)
  if (!eta) {
    return 'onTrack'
  }

  const now = nowInJakarta()
  const diffMs = eta.getTime() - now.getTime()

  // Overdue: red.
  if (diffMs <= 0) {
    return 'late'
  }

  // Under 1 hour away: orange.
  const oneHourMs = 60 * 60 * 1000
  if (diffMs <= oneHourMs) {
    return 'dueSoon'
  }

  // Still comfortably on time: no color.
  return 'onTrack'
}

export const formatOrderEtaLabel = (
  fulfillment: OrderFulfillment,
  etaDate: string,
  etaTime: string,
): string | undefined => {
  if (!etaDate && !etaTime) return undefined

  const today = nowInJakarta()
  const todayStr = getLocalDateString(today)
  const tomorrowStr = getLocalDateString(addDays(today, 1))

  // Pickup orders are shown exactly like delivery orders — a plain
  // date/time label with no "Pickup"/"Delivery" prefix baked in. The
  // fulfillment type already has its own icon + text elsewhere in the row,
  // so repeating it here just added noise (and caused the mismatch where
  // pickup showed "Pickup · 16.00" while delivery showed "Today · 19.00").
  let dateLabel = etaDate
  if (etaDate === todayStr) {
    dateLabel = 'Today'
  } else if (etaDate === tomorrowStr) {
    dateLabel = 'Tomorrow'
  } else if (etaDate) {
    const [year, month, day] = etaDate.split('-').map(Number)
    dateLabel = new Date(year, month - 1, day).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
    })
  } else {
    dateLabel = fulfillment === 'delivery' ? 'Delivery' : 'Pickup'
  }

  return etaTime ? `${dateLabel} · ${etaTime}` : dateLabel
}

/**
 * @description Resolves the label that should actually be shown for an
 * order's schedule. Seed/mock data sometimes bakes in a literal "Today" or
 * "Tomorrow" string alongside `etaDate` — that string goes stale the moment
 * the real calendar date moves on, which is exactly what produced the bug
 * where a 04 Jul order kept showing "Today" after today had become 05 Jul.
 * Whenever `etaDate` is available it is the source of truth, so we always
 * recompute the label from it against the real current date rather than
 * trusting whatever text happened to be stored.
 */
export const getDisplayEtaLabel = (order: OrderTableRow): string | undefined => {
  // Once an order has actually finished (ready / delivered / picked_up),
  // show the real time it was marked as such instead of repeating the
  // original ETA slot — that's what staff and customers actually care about
  // at that point.
  if (
    order.completedAt &&
    (order.status === 'ready' ||
      order.status === 'delivered' ||
      order.status === 'picked_up')
  ) {
    return formatCompletionLabel(order.completedAt)
  }

  if (order.etaDate) {
    return (
      formatOrderEtaLabel(order.fulfillment, order.etaDate, getOrderTimeString(order)) ??
      order.etaLabel
    )
  }

  if (!order.etaLabel) return order.etaLabel

  // Older/mock data sometimes uses a generic "Requested · HH.mm" placeholder
  // instead of an actual date, which reads as a vague label rather than a
  // real schedule. Resolve it into a proper "Today"/"Tomorrow"/"DD Mon"
  // date label the same way a dated order would show, using the same
  // today-relative logic as parseOrderDateString.
  const requestedMatch = order.etaLabel.match(/^requested\s*·\s*(.+)$/i)
  if (requestedMatch) {
    const dateStr = parseOrderDateString(order)
    if (dateStr) {
      const today = nowInJakarta()
      const todayStr = getLocalDateString(today)
      const tomorrowStr = getLocalDateString(addDays(today, 1))
      let dateLabel: string
      if (dateStr === todayStr) {
        dateLabel = 'Today'
      } else if (dateStr === tomorrowStr) {
        dateLabel = 'Tomorrow'
      } else {
        const [year, month, day] = dateStr.split('-').map(Number)
        dateLabel = new Date(year, month - 1, day).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
        })
      }
      return `${dateLabel} · ${requestedMatch[1]}`
    }
  }

  return order.etaLabel
}

/**
 * @description Formats a numeric-like string into IDR-style text (e.g. 350000 → "350.000").
 */
export const formatIdrText = (raw: string): string => {
  const numeric = raw.replace(/[^\d]/g, '')
  if (!numeric) return ''
  const formatter = new Intl.NumberFormat('id-ID')
  return formatter.format(Number.parseInt(numeric, 10))
}


/**
 * @description Stable, shared empty-array reference used as a selector fallback.
 * IMPORTANT: never inline `?? []` in a zustand selector — a fresh array on
 * every call is a *new reference* each render, which makes React's
 * useSyncExternalStore think the store snapshot changed every time, causing
 * an infinite render loop ("Maximum update depth exceeded"). Using one
 * shared constant reference fixes that.
 */
export const EMPTY_ACTIVITIES: OrderActivityEvent[] = []

