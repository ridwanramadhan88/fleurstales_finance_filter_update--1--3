/**
 * @file NewOrderSheet.tsx
 * @description New order intake sheet for creating walk-in or admin-created orders
 * in a calm, Apple-style UI, now with a final review & confirmation step and
 * future-ready customer linking structure for CRM integration.
 *
 * UX focus:
 * - Primary: "Who is ordering" + "What is being ordered" (Customer & Order Item).
 * - Secondary: Order structure (source, fulfillment).
 * - Conditional delivery details only when needed.
 * - Non-critical fields (gift, payment, notes) are placed lower.
 * - Final read-only review step highlighting total, payment status, fulfillment.
 */


import type { FC, FormEvent, ChangeEvent } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useOrdersStore } from '../../store/ordersStore'
import { useCatalogStore } from '../../store/catalogStore'
import { useCustomerStore } from '../../store/customerStore'
import type { CustomerProfile } from '../../store/customerStoreTypes'
import {
  buildCustomerMetrics,
  getOrdersForCustomer,
} from '../../domain/customerDomain'
import { getDisplayPriceIdr } from '../../domain/catalogDomain'
import type { BranchId } from '../../types/orders'
import { useDismissableModal } from '../../hooks/useDismissableModal'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select'
import { DatePickerField, TimeSelectField } from '../ui/date-time-field'

/**
 * @description Props for the NewOrderSheet component.
 */
export interface NewOrderSheetProps {
  /** Controls visibility of the sheet. */
  open: boolean
  /** Callback when the sheet should be closed. */
  onClose: () => void
  /** Optional active branch context for the new order. */
  activeBranch?: string
}

/**
 * @description Order-intake now sources catalog options live from
 * `useCatalogStore` (active products only) instead of a local mock list, so
 * a rename/price change in Catalog is reflected immediately here.
 */

/**
 * @description Local form values for the new order intake.
 * Order items are captured for UX and console payload, but not yet persisted
 * into the Orders store (orders there stay lightweight).
 */
interface NewOrderFormValues {
  customerName: string
  customerPhone: string
  /** Optional email, only collected when adding a birthday for birthday promos. */
  customerEmail: string
  /** Optional birthday in YYYY-MM-DD, used for birthday promos. */
  customerBirthday: string
  /** Promo code auto-filled from a matched customer, or entered manually. */
  promoCode: string
  /**
   * @description Order item mode: choose from catalog or create a custom item.
   */
  orderItemMode: 'catalog' | 'custom'
  /** Selected catalog product id when using catalog mode. */
  orderItemCatalogId: string
  /** Custom item name when using custom mode. */
  orderItemCustomName: string
  /** Custom item price (IDR-like text) when using custom mode. */
  orderItemCustomPrice: string
  orderType: 'walk_in' | 'admin_created'
  fulfillmentType: '' | 'delivery' | 'pickup'
  /** Calendar date for delivery (for delivery orders). */
  deliveryDate: string
  /** Time of day for delivery (for delivery orders). */
  deliveryTime: string
  /** Calendar date for pickup (for pickup orders). */
  pickupDate: string
  /** Time of day for pickup (for pickup orders). */
  pickupTime: string
  deliveryAddress: string
  deliveryInstructions: string
  deliveryFee: string
  giftMessage: string
  /** Name to sign/print on the greeting card, distinct from the customer name. */
  greetingCardName: string
  /** Payment method chosen for this order. */
  paymentMethod: '' | 'cash' | 'transfer'
  /** Local payment status used for ops clarity (manual verification). */
  paymentStatus: 'unpaid' | 'partial' | 'paid'
  depositAmount: string
  notes: string
}

/**
 * @description Per-field error messages for validation.
 */
type NewOrderFormErrors = Partial<Record<keyof NewOrderFormValues, string>>

/**
 * @description Simple step indicator for the form flow.
 * - edit: user is filling/editing the form
 * - review: read-only summary before final confirmation
 */
type FormStep = 'edit' | 'review'

/**
 * @description Simple client-side representation of a customer, ready to be
 * linked with a future CRM / customer database.
 */
interface CustomerDraft {
  /** Backend customer id (null until resolved by backend). */
  id: string | null
  /** Display name from the form. */
  name: string
  /** Primary phone / WhatsApp, used as the main lookup key. */
  phone: string
  /** Lookup key used to find-or-create the customer (phone for v1). */
  lookupKey: string
}

const DRAFT_STORAGE_KEY = 'fleurstales_new_order_draft_v1'

/**
 * @description Normalizes an IDR currency-like input string into a numeric value.
 */
const sanitizeCurrency = (raw: string): number => {
  if (!raw.trim()) return 0
  const numeric = raw.replace(/[^\d]/g, '')
  if (!numeric) return 0
  return Number.parseInt(numeric, 10)
}

/**
 * @description Formats a numeric-like string into IDR-style text (e.g. 350000 → "350.000").
 */
const formatIdrInput = (raw: string): string => {
  const numeric = raw.replace(/[^\d]/g, '')
  if (!numeric) return ''
  const formatter = new Intl.NumberFormat('id-ID')
  return formatter.format(Number.parseInt(numeric, 10))
}

/**
 * @description Normalizes a phone number for matching purposes by stripping
 * everything except digits (spaces, dashes, parentheses, leading +).
 */
const normalizePhone = (phone: string): string => phone.replace(/\D/g, '')

/**
 * @description Shared text-field styling that visually distinguishes a
 * filled-in value from an empty/placeholder state, so a glance at the form
 * shows what's done vs. still needed. Filled fields get a solid card
 * background and slightly firmer border; empty fields stay quiet/recessed.
 */
const fieldClass = (filled: boolean): string =>
  [
    'h-10 w-full rounded-lg px-3 text-xs outline-none transition',
    'placeholder:text-muted-foreground/60 placeholder:font-normal',
    'focus:border-primary/50 focus:ring-2 focus:ring-primary/15',
    filled
      ? 'border-transparent bg-card text-foreground font-medium ring-1 ring-border'
      : 'border-transparent bg-muted/50 text-foreground ring-1 ring-border/40',
  ].join(' ')

/**
 * @description Builds a lightweight customer draft from current form values.
 * This is structured so the backend can:
 * - Lookup by phone (lookupKey).
 * - If found: attach existing customer id.
 * - If not found: create a new customer, then attach id.
 */
const buildCustomerDraftFromForm = (values: NewOrderFormValues): CustomerDraft => {
  const trimmedName = values.customerName.trim()
  const trimmedPhone = values.customerPhone.trim()

  return {
    id: null,
    name: trimmedName,
    phone: trimmedPhone,
    lookupKey: trimmedPhone,
  }
}

const formatEtaLabel = (dateStr: string, timeStr: string): string => {
  if (!dateStr) return ''
  const [year, month, day] = dateStr.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  
  const compareDate = new Date(date)
  compareDate.setHours(0, 0, 0, 0)

  const isToday = compareDate.getTime() === today.getTime()
  const isTomorrow = compareDate.getTime() === tomorrow.getTime()

  const formattedTime = timeStr ? timeStr.replace(':', '.') : ''

  if (isToday) {
    return `Today${formattedTime ? ` · ${formattedTime}` : ''}`
  }
  if (isTomorrow) {
    return `Tomorrow${formattedTime ? ` · ${formattedTime}` : ''}`
  }

  const formatter = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
  const formattedDate = formatter.format(date)
  return `${formattedDate}${formattedTime ? ` · ${formattedTime}` : ''}`
}

/**
 * @description New order intake sheet with basic validation, "Customer & Order Item"
 * as the primary section, local draft persistence, and a final review step.
 */
export const NewOrderSheet: FC<NewOrderSheetProps> = ({
  open,
  onClose,
  activeBranch,
}) => {
  const initialValues: NewOrderFormValues = {
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    customerBirthday: '',
    promoCode: '',
    orderItemMode: 'catalog',
    orderItemCatalogId: '',
    orderItemCustomName: '',
    orderItemCustomPrice: '',
    orderType: 'admin_created',
    fulfillmentType: '',
    deliveryDate: '',
    deliveryTime: '',
    pickupDate: '',
    pickupTime: '',
    deliveryAddress: '',
    deliveryInstructions: '',
    deliveryFee: '',
    giftMessage: '',
    greetingCardName: '',
    paymentMethod: '',
    paymentStatus: 'unpaid',
    depositAmount: '',
    notes: '',
  }

  const [values, setValues] = useState<NewOrderFormValues>(initialValues)
  const [errors, setErrors] = useState<NewOrderFormErrors>({})
  const [infoMessage, setInfoMessage] = useState<string | null>(null)
  const [step, setStep] = useState<FormStep>('edit')

  const createOrder = useOrdersStore((state) => state.createOrder)
  const allProducts = useCatalogStore((state) => state.products)
  const catalogProducts = useMemo(
    () => allProducts.filter((product) => product.isActive),
    [allProducts]
  )

  const customers = useCustomerStore((state) => state.customers)
  const addCustomer = useCustomerStore((state) => state.addCustomer)
  const updateCustomer = useCustomerStore((state) => state.updateCustomer)
  const allOrders = useOrdersStore((state) => state.orders)

  const [showBirthdayFields, setShowBirthdayFields] = useState(false)
  const [showPromoField, setShowPromoField] = useState(false)

  /**
   * @description Looks up an existing customer by normalized phone number as
   * the customer types it in, so the intake form can auto-match the CRM
   * record instead of treating every order as a brand-new customer.
   */
  const matchedCustomer: CustomerProfile | null = useMemo(() => {
    const normalizedInput = normalizePhone(values.customerPhone)
    if (normalizedInput.length < 8) return null
    return (
      customers.find(
        (customer) => normalizePhone(customer.phone) === normalizedInput,
      ) ?? null
    )
  }, [customers, values.customerPhone])

  /**
   * @description Segment (VIP / regular / new) for the matched customer,
   * derived from their real order history via the shared domain layer —
   * the same rules used in the Customers tab.
   */
  const matchedCustomerSegment = useMemo(() => {
    if (!matchedCustomer) return null
    const ordersForCustomer = getOrdersForCustomer(matchedCustomer, allOrders)
    return buildCustomerMetrics(ordersForCustomer).segment
  }, [matchedCustomer, allOrders])

  /**
   * @description Once a phone number resolves to a known customer, prefill
   * name, email, birthday, and promo code from their CRM record — but never
   * clobber anything the staff member has already typed.
   */
  useEffect(() => {
    if (!matchedCustomer) return

    setValues((prev) => ({
      ...prev,
      customerName: prev.customerName.trim() ? prev.customerName : matchedCustomer.name,
      customerEmail: prev.customerEmail.trim() ? prev.customerEmail : matchedCustomer.email ?? '',
      customerBirthday: prev.customerBirthday || matchedCustomer.birthday || '',
      promoCode: prev.promoCode.trim() ? prev.promoCode : matchedCustomer.promoCode ?? '',
    }))

    if (matchedCustomer.birthday) {
      setShowBirthdayFields(true)
    }
    if (matchedCustomer.promoCode) {
      setShowPromoField(true)
    }
  }, [matchedCustomer])

  /**
   * @description Restores a saved draft from localStorage when the sheet opens.
   */
  useEffect(() => {
    if (!open) return

    try {
      const stored = window.localStorage.getItem(DRAFT_STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<NewOrderFormValues>
        setValues((prev) => ({ ...prev, ...parsed }))
        setInfoMessage('Recovered saved draft for this order.')
      }
    } catch {
      // Silently ignore draft restoration failures.
    }
  }, [open])

  /**
   * @description Auto-saves the current draft to localStorage while the sheet is open.
   */
  useEffect(() => {
    if (!open) return

    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(values))
    } catch {
      // Silently ignore storage failures (e.g. private mode).
    }
  }, [values, open])

  /**
   * @description Clears informational messages after a short delay.
   */
  useEffect(() => {
    if (!infoMessage) return

    const id = window.setTimeout(() => setInfoMessage(null), 3500)
    return () => window.clearTimeout(id)
  }, [infoMessage])

  /**
   * @description Handles generic field changes for inputs, textareas, and selects.
   */
  const handleChange =
    <K extends keyof NewOrderFormValues>(field: K) =>
    (
      event: ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      const { value } = event.target
      setValues((prev) => ({ ...prev, [field]: value as NewOrderFormValues[K] }))
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }

  /**
   * @description Special handler for fulfillment type toggle (delivery / pickup).
   */
  const handleFulfillmentChange = (type: 'delivery' | 'pickup') => {
    setValues((prev) => ({ ...prev, fulfillmentType: type }))
    setErrors((prev) => ({
      ...prev,
      fulfillmentType: undefined,
      deliveryAddress: type === 'pickup' ? undefined : prev.deliveryAddress,
    }))
  }

  /**
   * @description Validates core fields:
   * - Customer (name + phone).
   * - Order item (catalog or custom).
   * - Order structure.
   * - Delivery-specific fields.
   * - Payment method and partial-payment deposit.
   */
  const validateForm = (): NewOrderFormErrors => {
    const nextErrors: NewOrderFormErrors = {}

    // Customer is always primary.
    if (!values.customerName.trim()) {
      nextErrors.customerName = 'Customer name is required.'
    }
    if (!values.customerPhone.trim()) {
      nextErrors.customerPhone = 'Phone is required.'
    }

    // Order Items (primary, required).
    if (values.orderItemMode === 'catalog') {
      if (!values.orderItemCatalogId) {
        nextErrors.orderItemCatalogId = 'Select a product from the catalog.'
      }
    } else {
      if (!values.orderItemCustomName.trim()) {
        nextErrors.orderItemCustomName = 'Item name is required.'
      }
      if (!values.orderItemCustomPrice.trim()) {
        nextErrors.orderItemCustomPrice = 'Item price is required.'
      }
    }

    // Order structure.
    if (!values.fulfillmentType) {
      nextErrors.fulfillmentType = 'Choose Delivery or Pickup.'
    }
    if (values.fulfillmentType === 'delivery' && !values.deliveryAddress.trim()) {
      nextErrors.deliveryAddress = 'Delivery address is required for delivery.'
    }
    if (!values.orderType) {
      nextErrors.orderType = 'Select order source.'
    }

    // Payment: method is required for operational clarity.
    if (!values.paymentMethod) {
      nextErrors.paymentMethod = 'Choose a payment method.'
    }

    // Deposit is required when payment status is partial.
    if (values.paymentStatus === 'partial' && !values.depositAmount.trim()) {
      nextErrors.depositAmount = 'Deposit amount is required for partial payments.'
    }

    return nextErrors
  }

  /**
   * @description Builds a simple normalized representation of the primary order item
   * for the console payload. This remains client-side only.
   */
  const buildPrimaryOrderItemPayload = () => {
    if (values.orderItemMode === 'catalog') {
      const product =
        catalogProducts.find(
          (item) => item.id === values.orderItemCatalogId,
        ) ?? null

      return {
        mode: 'catalog' as const,
        catalog_product_id: product?.id ?? values.orderItemCatalogId,
        name: product?.name ?? 'Catalog item',
        unit_price_idr: product ? getDisplayPriceIdr(product) : 0,
      }
    }

    const customPriceValue = sanitizeCurrency(values.orderItemCustomPrice)

    return {
      mode: 'custom' as const,
      name: values.orderItemCustomName.trim(),
      unit_price_idr: customPriceValue,
    }
  }

  /**
   * @description Finalizes the order creation:
   * - Rebuilds a structured payload ready for future backend integration.
   * - Emphasizes customer as a linked entity (customer_id + customer object).
   * - Pushes a fully-valued row into the Orders store for local visibility.
   */
  const createOrderFromForm = () => {
    const branchForOrder: BranchId =
      activeBranch === 'Pahoman' ? 'Pahoman' : 'Kedamaian'

    const deliveryFeeValue =
      values.fulfillmentType === 'delivery'
        ? sanitizeCurrency(values.deliveryFee)
        : 0
    const depositValue = sanitizeCurrency(values.depositAmount)

    const customerDraft = buildCustomerDraftFromForm(values)
    const primaryOrderItem = buildPrimaryOrderItemPayload()

    // Auto-save the customer card into customer data: update the matched
    // CRM record with anything new (email/birthday/promo/branch), or create
    // a brand-new one when the phone number didn't match anyone.
    const trimmedEmail = values.customerEmail.trim()
    const trimmedBirthday = values.customerBirthday.trim()
    const trimmedPromoCode = values.promoCode.trim()

    const savedCustomer: CustomerProfile = matchedCustomer
      ? (() => {
          updateCustomer(matchedCustomer.id, {
            name: customerDraft.name || matchedCustomer.name,
            email: trimmedEmail || matchedCustomer.email,
            birthday: trimmedBirthday || matchedCustomer.birthday,
            preferredBranch: matchedCustomer.preferredBranch ?? branchForOrder,
            promoCode: trimmedPromoCode || matchedCustomer.promoCode,
          })
          return {
            ...matchedCustomer,
            name: customerDraft.name || matchedCustomer.name,
            email: trimmedEmail || matchedCustomer.email,
            birthday: trimmedBirthday || matchedCustomer.birthday,
            promoCode: trimmedPromoCode || matchedCustomer.promoCode,
          }
        })()
      : addCustomer({
          name: customerDraft.name,
          phone: customerDraft.phone,
          email: trimmedEmail || undefined,
          birthday: trimmedBirthday || undefined,
          preferredBranch: branchForOrder,
          promoCode: trimmedPromoCode || undefined,
        })

    const itemTotalIdr = primaryOrderItem.unit_price_idr
    const totalOrderIdr = itemTotalIdr + deliveryFeeValue

    const payload = {
      // Customer is now resolved (created or updated) above, so this links
      // straight to the real saved CRM record instead of a placeholder.
      customer_id: savedCustomer.id,
      customer_lookup_key: customerDraft.lookupKey,
      customer: {
        id: savedCustomer.id,
        name: savedCustomer.name,
        phone: savedCustomer.phone,
      },
      branch: branchForOrder,
      order_type: values.orderType,
      fulfillment_type: values.fulfillmentType,
      // Primary order item for this simple intake flow.
      items: [primaryOrderItem],
      delivery_address:
        values.fulfillmentType === 'delivery'
          ? values.deliveryAddress.trim()
          : null,
      delivery_instructions:
        values.fulfillmentType === 'delivery' &&
        values.deliveryInstructions.trim().length > 0
          ? values.deliveryInstructions.trim()
          : null,
      delivery_fee: deliveryFeeValue,
      gift_message:
        values.giftMessage.trim().length > 0
          ? values.giftMessage.trim()
          : null,
      greeting_card_name:
        values.greetingCardName.trim().length > 0
          ? values.greetingCardName.trim()
          : null,
      payment_method: values.paymentMethod || null,
      // Local, manually maintained payment status for ops.
      payment_status: values.paymentStatus || 'unpaid',
      deposit_amount: depositValue,
      notes: values.notes.trim().length > 0 ? values.notes.trim() : null,
      // Simple delivery timing capture for now; backend can map this to delivery_slot.
      delivery_date:
        values.fulfillmentType === 'delivery' && values.deliveryDate
          ? values.deliveryDate
          : null,
      delivery_time:
        values.fulfillmentType === 'delivery' && values.deliveryTime
          ? values.deliveryTime
          : null,
      pickup_date:
        values.fulfillmentType === 'pickup' && values.pickupDate
          ? values.pickupDate
          : null,
      pickup_time:
        values.fulfillmentType === 'pickup' && values.pickupTime
          ? values.pickupTime
          : null,
    }

    // In a production build, this would:
    // 1) Resolve or create the customer in the CRM (by lookupKey).
    // 2) Attach the resolved customer_id to the order.
    // 3) Persist the order and its items.
    // For now, we log it to the console to show the captured structure.
    // eslint-disable-next-line no-console
    console.log('New order draft (client-side only, CRM-ready):', payload)

    const dateToUse =
      values.fulfillmentType === 'delivery'
        ? values.deliveryDate
        : values.pickupDate
    const timeToUse =
      values.fulfillmentType === 'delivery'
        ? values.deliveryTime
        : values.pickupTime
    const calculatedEtaLabel = formatEtaLabel(dateToUse, timeToUse)

    // Create a fully-valued visible order in the Orders view.
    createOrder({
      branch: branchForOrder,
      customerName: values.customerName.trim(),
      orderType: values.orderType,
      fulfillmentType: values.fulfillmentType as 'delivery' | 'pickup',
      depositAmount: depositValue,
      notes: values.notes.trim().length > 0 ? values.notes.trim() : null,
      totalIdr: totalOrderIdr,
      source: values.orderType === 'walk_in' ? 'walk_in' : 'whatsapp',
      etaLabel: calculatedEtaLabel || undefined,
      etaDate: dateToUse || undefined,
      giftMessage: payload.gift_message ?? undefined,
      deliveryAddress: payload.delivery_address ?? undefined,
      deliveryInstructions: payload.delivery_instructions ?? undefined,
      promoCode: trimmedPromoCode || undefined,
      productId:
        primaryOrderItem.mode === 'catalog'
          ? primaryOrderItem.catalog_product_id
          : undefined,
      productName:
        primaryOrderItem.mode === 'custom' ? primaryOrderItem.name : undefined,
    })

    // Clear persisted draft so the next order starts fresh.
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY)
    } catch {
      // Ignore storage errors silently.
    }

    // Creating the order finishes the task — close the sheet and reset its
    // step for next time, instead of dropping staff back into an empty
    // "edit" form they'd need to close manually.
    setInfoMessage(
      'Order created locally and added to the Orders list. Connect backend to persist it.',
    )
    onClose()
    setStep('edit')
  }

  /**
   * @description Validates and either advances to the review step or confirms
   * the order creation, depending on the current step.
   */
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()

    const nextErrors = validateForm()
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      setStep('edit')
      return
    }

    if (step === 'edit') {
      // Move to read-only review.
      setStep('review')
      return
    }

    // step === 'review' → final confirmation
    createOrderFromForm()
  }

  /**
   * @description Handles closing the sheet.
   */
  const handleClose = () => {
    onClose()
    setStep('edit')
  }

  useDismissableModal(open, handleClose)

  if (!open) return null

  // New orders always belong to one real branch — while viewing the global
  // 'All' rollup there's no single branch to default to, so fall back to
  // Kedamaian (mirrors branchForOrder's narrowing below).
  const branchLabel =
    activeBranch && activeBranch !== 'All' ? activeBranch : 'Kedamaian'
  const catalogPriceFormatter = new Intl.NumberFormat('id-ID')

  const selectedCatalogProduct =
    values.orderItemMode === 'catalog'
      ? catalogProducts.find(
          (item) => item.id === values.orderItemCatalogId,
        ) ?? null
      : null

  const primaryItemPriceIdr =
    values.orderItemMode === 'catalog'
      ? (selectedCatalogProduct ? getDisplayPriceIdr(selectedCatalogProduct) : 0)
      : sanitizeCurrency(values.orderItemCustomPrice)

  const deliveryFeeValueForReview =
    values.fulfillmentType === 'delivery'
      ? sanitizeCurrency(values.deliveryFee)
      : 0

  const estimatedOrderTotalIdr = primaryItemPriceIdr + deliveryFeeValueForReview

  const depositValueForReview =
    values.paymentStatus === 'partial'
      ? sanitizeCurrency(values.depositAmount)
      : 0

  const paymentStatusLabelForReview =
    values.paymentStatus === 'unpaid'
      ? 'Unpaid'
      : values.paymentStatus === 'partial'
        ? 'Partial'
        : values.paymentStatus === 'paid'
          ? 'Paid'
          : 'Unspecified'

  const paymentMethodLabelForReview =
    values.paymentMethod === 'cash'
      ? 'Cash'
      : values.paymentMethod === 'transfer'
        ? 'Transfer'
        : 'Not set'

  const fulfillmentLabelForReview =
    values.fulfillmentType === 'delivery'
      ? 'Delivery'
      : values.fulfillmentType === 'pickup'
        ? 'Pickup'
        : 'Not set'

  // Whether every required field for the edit step is currently filled —
  // used to keep "Review order" visually muted until the form is actually
  // submittable, instead of looking identically ready at all times.
  const isFormReady = Object.keys(validateForm()).length === 0

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/32 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={handleClose}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-[24px] sm:max-h-[90vh] sm:rounded-3xl bg-card shadow-ios-lg ring-1 ring-border/70"
      >
        <div className="flex items-center justify-between border-b border-border/70 px-5 py-3.5">
          <div className="space-y-0.5">
            <h2 className="text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl">
              New order
            </h2>
            <p className="text-xs text-muted-foreground">{branchLabel}</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="tap-scale inline-flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground transition cursor-pointer hover:bg-accent hover:text-foreground"
            aria-label="Close new order"
          >
            ×
          </button>
        </div>

        {infoMessage && (
          <div className="border-b border-success/15 bg-success/10 px-5 py-2 text-xs font-medium text-success">
            {infoMessage}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {step === 'edit' && (
            <>
              {/* Desktop: genuine two-column form instead of one narrow
                  column at full width — this is the longest scroll of the
                  three sheets, so desktop's spare width matters most here.
                  Mobile stays single column (grid collapses below sm:). */}
              <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
              <div className="space-y-4">
              {/* Customer — secondary identity card, quiet/recessed so
                  Order Items reads as the hero below it. */}
              <section className="rounded-lg bg-muted/40 px-3 py-3 ring-1 ring-border/60">
                <h3 className="text-sm font-semibold text-foreground">
                  Customer
                </h3>

                <div className="mt-3 space-y-2.5">
                  {/* Customer name */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="customerName"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Name<span className="text-destructive">*</span>
                    </label>
                    <input
                      id="customerName"
                      type="text"
                      value={values.customerName}
                      onChange={handleChange('customerName')}
                      className={fieldClass(values.customerName.trim().length > 0)}
                      placeholder="e.g. Dita Anjani"
                    />
                    {errors.customerName && (
                      <p className="text-xs text-destructive">
                        {errors.customerName}
                      </p>
                    )}
                  </div>

                  {/* Customer phone */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="customerPhone"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Phone / WhatsApp
                      <span className="text-destructive">*</span>
                    </label>
                    <input
                      id="customerPhone"
                      type="tel"
                      value={values.customerPhone}
                      onChange={handleChange('customerPhone')}
                      className={fieldClass(values.customerPhone.trim().length > 0)}
                      placeholder="e.g. 0812 3456 7890"
                    />
                    {errors.customerPhone && (
                      <p className="text-xs text-destructive">
                        {errors.customerPhone}
                      </p>
                    )}
                  </div>

                  {/* Auto-matched customer card: shows once phone resolves
                      to a known CRM record (or flags a brand-new one, quietly). */}
                  {values.customerPhone.trim().length > 0 && (
                    <div className="px-0.5">
                      {matchedCustomer ? (
                        <div className="space-y-1 rounded-md border border-border/70 bg-card px-3 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-foreground">
                              {matchedCustomer.name}
                            </span>
                            {matchedCustomerSegment === 'vip' && (
                              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-2xs font-semibold text-amber-600">
                                VIP
                              </span>
                            )}
                            {matchedCustomer.tags
                              ?.filter((tag) => tag !== 'VIP')
                              .map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-full bg-muted px-2 py-0.5 text-2xs font-medium text-muted-foreground"
                                >
                                  {tag}
                                </span>
                              ))}
                            {matchedCustomer.promoCode && (
                              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-2xs font-semibold text-primary">
                                Promo: {matchedCustomer.promoCode}
                              </span>
                            )}
                          </div>
                          <p className="text-2xs text-muted-foreground">
                            Returning customer
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          <span className="text-success">✓</span> New customer
                        </p>
                      )}
                    </div>
                  )}

                  {/* Birthday / email reveal — quiet text link, not a
                      loud primary-colored CTA. */}
                  <div className="space-y-1.5">
                    {!showBirthdayFields ? (
                      <button
                        type="button"
                        onClick={() => setShowBirthdayFields(true)}
                        className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                      >
                        + Add birthday
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span className="block text-xs font-medium text-muted-foreground">
                            Email
                          </span>
                          <input
                            type="email"
                            value={values.customerEmail}
                            onChange={handleChange('customerEmail')}
                            placeholder="name@example.com"
                            className={fieldClass(values.customerEmail.trim().length > 0)}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block text-xs font-medium text-muted-foreground">
                            Birthday
                          </span>
                          <DatePickerField
                            value={values.customerBirthday}
                            onChange={(value) =>
                              setValues((prev) => ({ ...prev, customerBirthday: value }))
                            }
                            className={`h-9 text-xs ${fieldClass(values.customerBirthday.trim().length > 0)}`}
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Promo code — collapsed behind a small link by default,
                      only expands into an input when clicked. */}
                  <div className="space-y-1.5">
                    {!showPromoField ? (
                      <button
                        type="button"
                        onClick={() => setShowPromoField(true)}
                        className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                      >
                        {values.promoCode.trim()
                          ? `Promo: ${values.promoCode}`
                          : '+ Add promo code'}
                      </button>
                    ) : (
                      <>
                        <label
                          htmlFor="promoCode"
                          className="text-xs font-medium text-muted-foreground"
                        >
                          Promo code
                        </label>
                        <input
                          id="promoCode"
                          type="text"
                          autoFocus
                          value={values.promoCode}
                          onChange={handleChange('promoCode')}
                          placeholder="Auto-filled if the customer has one"
                          className={fieldClass(values.promoCode.trim().length > 0)}
                        />
                      </>
                    )}
                  </div>
                </div>
              </section>

              {/* Order Items — the hero card: primary-tinted, larger
                  emphasis, so it visually outranks Customer above it. */}
              <section className="rounded-lg bg-card px-3 py-3 ring-2 ring-primary/15">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    Order items<span className="text-destructive">*</span>
                  </h3>
                  <div className="inline-flex rounded-full border border-border bg-card p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setValues((prev) => ({
                          ...prev,
                          orderItemMode: 'catalog',
                        }))
                        setErrors((prev) => ({
                          ...prev,
                          orderItemCatalogId: undefined,
                        }))
                      }}
                      className={`flex-1 rounded-full px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                        values.orderItemMode === 'catalog'
                          ? 'bg-foreground text-background shadow-ios-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Catalog
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setValues((prev) => ({
                          ...prev,
                          orderItemMode: 'custom',
                        }))
                        setErrors((prev) => ({
                          ...prev,
                          orderItemCustomName: undefined,
                          orderItemCustomPrice: undefined,
                        }))
                      }}
                      className={`flex-1 rounded-full px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                        values.orderItemMode === 'custom'
                          ? 'bg-foreground text-background shadow-ios-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Custom
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                    {values.orderItemMode === 'catalog' ? (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="orderItemCatalogId"
                          className="text-xs text-muted-foreground"
                        >
                          Choose a product from catalog
                        </label>
                        <Select
                          value={values.orderItemCatalogId}
                          onValueChange={(value) => {
                            setValues((prev) => ({
                              ...prev,
                              orderItemCatalogId: value,
                            }))
                            setErrors((prev) => ({
                              ...prev,
                              orderItemCatalogId: undefined,
                            }))
                          }}
                        >
                          <SelectTrigger id="orderItemCatalogId" className="h-10 w-full rounded-lg border-transparent bg-card px-3 text-xs shadow-none ring-1 ring-border/50">
                            <SelectValue placeholder="Select product" />
                          </SelectTrigger>
                          <SelectContent>
                          {catalogProducts.map((product) => (
                            <SelectItem key={product.id} value={product.id}>
                              {product.name} · Rp{' '}
                              {catalogPriceFormatter.format(getDisplayPriceIdr(product))}
                            </SelectItem>
                          ))}
                          </SelectContent>
                        </Select>
                        {errors.orderItemCatalogId && (
                          <p className="text-xs text-destructive">
                            {errors.orderItemCatalogId}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="orderItemCustomName"
                            className="text-xs text-muted-foreground"
                          >
                            Item name
                          </label>
                          <input
                            id="orderItemCustomName"
                            type="text"
                            value={values.orderItemCustomName}
                            onChange={handleChange('orderItemCustomName')}
                            className="h-10 w-full rounded-lg border-transparent bg-card px-3 text-xs text-foreground outline-none ring-1 ring-border/50 placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                            placeholder="e.g. Custom bouquet for anniversary"
                          />
                          {errors.orderItemCustomName && (
                            <p className="text-xs text-destructive">
                              {errors.orderItemCustomName}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <label
                            htmlFor="orderItemCustomPrice"
                            className="text-xs text-muted-foreground"
                          >
                            Price (IDR)
                          </label>
                          <input
                            id="orderItemCustomPrice"
                            type="text"
                            inputMode="numeric"
                            value={values.orderItemCustomPrice}
                            onChange={(event) => {
                              const formatted = formatIdrInput(event.target.value)
                              setValues((prev) => ({
                                ...prev,
                                orderItemCustomPrice: formatted,
                              }))
                              setErrors((prev) => ({
                                ...prev,
                                orderItemCustomPrice: undefined,
                              }))
                            }}
                            className="h-10 w-full rounded-lg border-transparent bg-card px-3 text-xs text-foreground outline-none ring-1 ring-border/50 placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                            placeholder="e.g. 350000"
                          />
                          {errors.orderItemCustomPrice && (
                            <p className="text-xs text-destructive">
                              {errors.orderItemCustomPrice}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
              </section>
              </div>

              <div className="space-y-4">
              {/* Order structure — secondary decisions: source & fulfillment */}
              <section className="space-y-3 rounded-lg bg-card px-3 py-3 ring-1 ring-border/70">
                <h3 className="text-sm font-semibold text-foreground">
                  Order structure
                </h3>

                {/* Fulfillment — the decision that matters most here, so it
                    keeps first position, but uses a neutral black/gray
                    filled state instead of the primary blue, to cut down on
                    color noise across the form. */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs font-medium text-foreground">
                      Fulfillment
                    </span>
                    <div className="inline-flex rounded-full border border-border bg-foreground/5 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => handleFulfillmentChange('pickup')}
                        className={`whitespace-nowrap rounded-full px-3 py-1.5 font-medium transition cursor-pointer ${
                          values.fulfillmentType === 'pickup'
                            ? 'bg-foreground text-background shadow-ios-sm'
                            : 'text-muted-foreground hover:text-foreground/90'
                        }`}
                      >
                        Pickup
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFulfillmentChange('delivery')}
                        className={`whitespace-nowrap rounded-full px-3 py-1.5 font-medium transition cursor-pointer ${
                          values.fulfillmentType === 'delivery'
                            ? 'bg-foreground text-background shadow-ios-sm'
                            : 'text-muted-foreground hover:text-foreground/90'
                        }`}
                      >
                        Delivery
                      </button>
                    </div>
                  </div>
                  {errors.fulfillmentType && (
                    <p className="text-xs text-destructive">
                      {errors.fulfillmentType}
                    </p>
                  )}
                </div>

                {/* Order source — lower-stakes, kept small and muted so it
                    doesn't visually compete with Fulfillment above. */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-2xs font-medium text-muted-foreground">
                      Order source
                    </span>
                    <div className="inline-flex rounded-full border border-border/60 bg-transparent p-0.5 text-2xs">
                      <button
                        type="button"
                        onClick={() =>
                          setValues((prev) => ({
                            ...prev,
                            orderType: 'admin_created',
                          }))
                        }
                        className={`whitespace-nowrap rounded-full px-2.5 py-1 font-medium transition cursor-pointer ${
                          values.orderType === 'admin_created'
                            ? 'bg-muted text-foreground'
                            : 'text-muted-foreground/70 hover:text-foreground/90'
                        }`}
                      >
                        Whatsapp
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setValues((prev) => ({
                            ...prev,
                            orderType: 'walk_in',
                          }))
                        }
                        className={`whitespace-nowrap rounded-full px-2.5 py-1 font-medium transition cursor-pointer ${
                          values.orderType === 'walk_in'
                            ? 'bg-muted text-foreground'
                            : 'text-muted-foreground/70 hover:text-foreground/90'
                        }`}
                      >
                        Walk-in
                      </button>
                    </div>
                  </div>
                  {errors.orderType && (
                    <p className="text-xs text-destructive">
                      {errors.orderType}
                    </p>
                  )}
                </div>

                {/* Conditional delivery details */}
                {values.fulfillmentType === 'delivery' && (
                  <>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="deliveryAddress"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Delivery address
                      </label>
                      <textarea
                        id="deliveryAddress"
                        value={values.deliveryAddress}
                        onChange={handleChange('deliveryAddress')}
                        className="min-h-[64px] w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                        placeholder="Street, area, and any key landmark."
                      />
                      {errors.deliveryAddress && (
                        <p className="text-xs text-destructive">
                          {errors.deliveryAddress}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="deliveryDate"
                          className="text-xs font-medium text-muted-foreground"
                        >
                          Delivery date
                        </label>
                        <DatePickerField
                          id="deliveryDate"
                          value={values.deliveryDate}
                          onChange={(value) =>
                            setValues((prev) => ({
                              ...prev,
                              deliveryDate: value,
                            }))
                          }
                          placeholder="Pick date"
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="deliveryTime"
                          className="text-xs font-medium text-muted-foreground"
                        >
                          Delivery time
                        </label>
                        <TimeSelectField
                          id="deliveryTime"
                          value={values.deliveryTime}
                          onChange={(value) =>
                            setValues((prev) => ({
                              ...prev,
                              deliveryTime: value,
                            }))
                          }
                          placeholder="Pick time"
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="deliveryFee"
                          className="text-xs font-medium text-muted-foreground"
                        >
                          Delivery fee (IDR)
                        </label>
                        <input
                          id="deliveryFee"
                          type="text"
                          inputMode="numeric"
                          value={values.deliveryFee}
                          onChange={(event) => {
                            const formatted = formatIdrInput(event.target.value)
                            setValues((prev) => ({
                              ...prev,
                              deliveryFee: formatted,
                            }))
                            setErrors((prev) => ({
                              ...prev,
                              deliveryFee: undefined,
                            }))
                          }}
                          className="h-10 w-full rounded-lg border-transparent bg-card px-3 text-xs text-foreground outline-none ring-1 ring-border/50 placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                          placeholder="e.g. 15000"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="deliveryInstructions"
                          className="text-xs font-medium text-muted-foreground"
                        >
                          Delivery instructions
                        </label>
                        <input
                          id="deliveryInstructions"
                          type="text"
                          value={values.deliveryInstructions}
                          onChange={handleChange('deliveryInstructions')}
                          className="h-10 w-full rounded-lg border-transparent bg-card px-3 text-xs text-foreground outline-none ring-1 ring-border/50 placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                          placeholder="e.g. Call on arrival, gate on the left."
                        />
                      </div>
                    </div>
                  </>
                )}

                {/* Conditional pickup details */}
                {values.fulfillmentType === 'pickup' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="pickupDate"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Pickup date
                      </label>
                      <DatePickerField
                        id="pickupDate"
                        value={values.pickupDate}
                        onChange={(value) =>
                          setValues((prev) => ({
                            ...prev,
                            pickupDate: value,
                          }))
                        }
                        placeholder="Pick date"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="pickupTime"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Pickup time
                      </label>
                      <TimeSelectField
                        id="pickupTime"
                        value={values.pickupTime}
                        onChange={(value) =>
                          setValues((prev) => ({
                            ...prev,
                            pickupTime: value,
                          }))
                        }
                        placeholder="Pick time"
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>
                )}
              </section>

              {/* Greeting card — name + message, kept together since both
                  print onto the same physical card. */}
              <section className="space-y-3 rounded-lg bg-card px-3 py-3 ring-1 ring-border/70">
                <h3 className="text-sm font-semibold text-foreground">
                  Greeting card
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="greetingCardName"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Name on card
                    </label>
                    <input
                      id="greetingCardName"
                      type="text"
                      value={values.greetingCardName}
                      onChange={handleChange('greetingCardName')}
                      className={fieldClass(values.greetingCardName.trim().length > 0)}
                      placeholder="e.g. From Budi"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="giftMessage"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Message
                  </label>
                  <textarea
                    id="giftMessage"
                    value={values.giftMessage}
                    onChange={handleChange('giftMessage')}
                    className="min-h-[64px] w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                    placeholder="Write the message on the card."
                  />
                </div>
              </section>

              {/* Payment — separated from the greeting card since it's an
                  unrelated concern (money vs. the gift itself). */}
              <section className="space-y-3 rounded-lg bg-card px-3 py-3 ring-1 ring-border/70">
                <h3 className="text-sm font-semibold text-foreground">
                  Payment
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {/* Payment method */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="paymentMethod"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Payment method
                    </label>
                    <Select
                      value={values.paymentMethod}
                      onValueChange={(value) => {
                        setValues((prev) => ({
                          ...prev,
                          paymentMethod: value as NewOrderFormValues['paymentMethod'],
                        }))
                        setErrors((prev) => ({
                          ...prev,
                          paymentMethod: undefined,
                        }))
                      }}
                    >
                      <SelectTrigger id="paymentMethod" className="h-10 w-full rounded-lg border-transparent bg-card px-3 text-xs shadow-none ring-1 ring-border/50">
                        <SelectValue placeholder="Choose method" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">Cash</SelectItem>
                        <SelectItem value="transfer">Transfer</SelectItem>
                      </SelectContent>
                    </Select>
                    {errors.paymentMethod && (
                      <p className="text-xs text-destructive">
                        {errors.paymentMethod}
                      </p>
                    )}
                  </div>

                  {/* Payment status */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="paymentStatus"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Payment status
                    </label>
                    <Select
                      value={values.paymentStatus}
                      onValueChange={(value) =>
                        setValues((prev) => ({
                          ...prev,
                          paymentStatus: value as 'unpaid' | 'partial' | 'paid',
                          // Clear deposit when not partial to avoid stale values.
                          depositAmount:
                            value === 'partial'
                              ? prev.depositAmount
                              : '',
                        }))
                      }
                    >
                      <SelectTrigger id="paymentStatus" className="h-10 w-full rounded-lg border-transparent bg-card px-3 text-xs shadow-none ring-1 ring-border/50">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unpaid">Unpaid</SelectItem>
                        <SelectItem value="partial">Partial</SelectItem>
                        <SelectItem value="paid">Paid</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Deposit shown only when status is Partial */}
                {values.paymentStatus === 'partial' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="depositAmount"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Deposit amount (IDR)
                    </label>
                    <input
                      id="depositAmount"
                      type="text"
                      inputMode="numeric"
                      value={values.depositAmount}
                      onChange={(event) => {
                        const formatted = formatIdrInput(event.target.value)
                        setValues((prev) => ({
                          ...prev,
                          depositAmount: formatted,
                        }))
                        setErrors((prev) => ({
                          ...prev,
                          depositAmount: undefined,
                        }))
                      }}
                      className="h-10 w-full rounded-lg border-transparent bg-card px-3 text-xs text-foreground outline-none ring-1 ring-border/50 placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                      placeholder="e.g. 200000"
                    />
                    {errors.depositAmount && (
                      <p className="text-xs text-destructive">
                        {errors.depositAmount}
                      </p>
                    )}
                  </div>
                )}
              </section>

              {/* Internal notes — its own card, unrelated to gift or payment. */}
              <section className="space-y-1.5 rounded-lg bg-card px-3 py-3 ring-1 ring-border/70">
                <label
                  htmlFor="notes"
                  className="text-sm font-semibold text-foreground"
                >
                  Internal notes
                </label>
                <textarea
                  id="notes"
                  value={values.notes}
                  onChange={handleChange('notes')}
                  className="min-h-[64px] w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                  placeholder="Florist instructions, special handling, etc."
                />
              </section>
              </div>
              </div>
            </>
          )}

          {step === 'review' && (
            <section className="space-y-3 pb-1">
              <header className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">
                  Review order
                </h3>
                <p className="text-xs text-muted-foreground">
                  Confirm details before creating the order.
                </p>
              </header>

              {/* Business-critical summary: total, payment status, fulfillment */}
              <div className="flex flex-col gap-3 rounded-lg bg-foreground px-3 py-3 text-white sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-medium text-white/60">
                    Estimated order value
                  </p>
                  <p className="text-xl font-semibold">
                    Rp {catalogPriceFormatter.format(estimatedOrderTotalIdr)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-1 font-medium text-white ring-1 ring-white/15">
                    {paymentStatusLabelForReview}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-1 font-medium text-white ring-1 ring-white/15">
                    {fulfillmentLabelForReview}
                  </span>
                </div>
              </div>

              {/* Customer + Order items — the two things that matter most,
                  grouped in one card so the eye doesn't hop between six
                  identical-looking boxes. */}
              <div className="rounded-lg bg-card ring-1 ring-border/70">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Customer & order
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep('edit')}
                    className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                  >
                    Edit
                  </button>
                </div>
                <div className="grid gap-3 px-3 py-3 text-xs sm:grid-cols-2">
                  <div>
                    <p className="font-semibold text-foreground">
                      {values.customerName || '—'}
                    </p>
                    <p className="text-muted-foreground">
                      {values.customerPhone || 'No phone provided'}
                    </p>
                  </div>
                  <div>
                    {values.orderItemMode === 'catalog' && selectedCatalogProduct ? (
                      <>
                        <p className="font-semibold text-foreground">
                          {selectedCatalogProduct.name}
                        </p>
                        <p className="text-muted-foreground">
                          Rp{' '}
                          {catalogPriceFormatter.format(
                            getDisplayPriceIdr(selectedCatalogProduct),
                          )}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-semibold text-foreground">
                          {values.orderItemCustomName || 'Custom item'}
                        </p>
                        <p className="text-muted-foreground">
                          {values.orderItemCustomPrice
                            ? `Rp ${values.orderItemCustomPrice}`
                            : 'Price not set'}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Fulfillment — only shows the fields that matter for the
                  chosen type; delivery-only fields never render for pickup. */}
              <div className="rounded-lg bg-card ring-1 ring-border/70">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Fulfillment
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep('edit')}
                    className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                  >
                    Edit
                  </button>
                </div>
                <div className="space-y-1 px-3 py-3 text-xs text-foreground">
                  <p className="font-semibold">{fulfillmentLabelForReview}</p>
                  {values.fulfillmentType === 'delivery' && (
                    <>
                      <p className="text-muted-foreground">
                        {values.deliveryAddress || 'No address set.'}
                      </p>
                      {(values.deliveryDate || values.deliveryTime) && (
                        <p className="text-muted-foreground">
                          {values.deliveryDate}
                          {values.deliveryDate && values.deliveryTime ? ' · ' : ''}
                          {values.deliveryTime}
                        </p>
                      )}
                      {values.deliveryInstructions && (
                        <p className="text-muted-foreground">
                          {values.deliveryInstructions}
                        </p>
                      )}
                      {values.deliveryFee && (
                        <p className="text-muted-foreground">
                          Delivery fee: Rp {values.deliveryFee}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Extras — greeting card, promo, notes, and payment method
                  all live here as a single lower-priority group; rows for
                  anything left empty are skipped instead of printing
                  placeholder copy like "No message." for every field. */}
              {(() => {
                const extraRows: { label: string; value: string }[] = []
                if (values.greetingCardName.trim()) {
                  extraRows.push({ label: 'Name on card', value: values.greetingCardName })
                }
                if (values.giftMessage.trim()) {
                  extraRows.push({ label: 'Message', value: values.giftMessage })
                }
                if (values.promoCode.trim()) {
                  extraRows.push({ label: 'Promo code', value: values.promoCode })
                }
                if (values.notes.trim()) {
                  extraRows.push({ label: 'Internal notes', value: values.notes })
                }

                return (
                  <div className="rounded-lg bg-card ring-1 ring-border/70">
                    <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        Payment & extras
                      </p>
                      <button
                        type="button"
                        onClick={() => setStep('edit')}
                        className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                      >
                        Edit
                      </button>
                    </div>
                    <div className="space-y-2 px-3 py-3 text-xs">
                      <p className="text-foreground">
                        <span className="font-semibold">{paymentMethodLabelForReview}</span>
                        {values.paymentStatus === 'partial' && depositValueForReview > 0 && (
                          <span className="text-muted-foreground">
                            {' '}
                            · Deposit Rp{' '}
                            {catalogPriceFormatter.format(depositValueForReview)}
                          </span>
                        )}
                      </p>
                      {extraRows.length > 0 && (
                        <div className="space-y-1 border-t border-border/50 pt-2">
                          {extraRows.map((row) => (
                            <p key={row.label}>
                              <span className="font-semibold text-foreground">
                                {row.label}:
                              </span>{' '}
                              <span className="text-muted-foreground">{row.value}</span>
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })()}
            </section>
          )}
          </div>

          {/* Footer actions — a real flex sibling of the scroll area now,
              instead of a sticky element nested inside it, so it always
              sits flush at the bottom with no dead gap underneath. */}
          <div className="flex items-center justify-between rounded-b-[24px] border-t border-border bg-card px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:rounded-b-3xl sm:pb-3">
            {step === 'edit' ? (
              <>
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition cursor-pointer hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`inline-flex items-center gap-2 rounded-full pl-4 pr-1.5 py-1.5 text-xs font-medium shadow-ios-sm transition cursor-pointer ${
                    isFormReady
                      ? 'bg-foreground text-background hover:bg-foreground'
                      : 'bg-muted text-muted-foreground hover:bg-muted'
                  }`}
                >
                  <span className={isFormReady ? 'text-background/70' : 'text-muted-foreground'}>
                    Total Rp {catalogPriceFormatter.format(estimatedOrderTotalIdr)}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 font-semibold ${
                      isFormReady ? 'bg-background/15' : 'bg-foreground/10'
                    }`}
                  >
                    Review order
                  </span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setStep('edit')}
                  className="rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition cursor-pointer hover:bg-muted"
                >
                  Back to edit
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-foreground px-4 py-2.5 text-xs font-medium text-background shadow-ios-sm transition cursor-pointer hover:bg-foreground"
                >
                  Confirm & create order
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
