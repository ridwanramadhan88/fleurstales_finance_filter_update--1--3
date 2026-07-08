/**
 * @file CartDrawer.tsx
 * @description Storefront cart + checkout panel. On checkout, this writes
 * directly into the same ordersStore / customerStore the internal admin
 * app reads from (both are Zustand singletons shared across the whole SPA),
 * so a customer placing an order here shows up in the internal Orders tab
 * immediately — no separate sync step, because there's only one store.
 *
 * The created order uses source: 'customer_app' and orderType:
 * 'admin_created' (which maps to status 'pending_verification'), so staff
 * see it land in the same "needs verification" queue as other online
 * orders rather than silently auto-confirming.
 *
 * Flow: Cart -> Details (customer + fulfillment + date & time, mirroring
 * the admin New Order intake) -> Review (item/delivery/voucher breakdown +
 * payment method) -> Summary (order recap + payment instructions for the
 * chosen method, sourced from paymentSettingsStore).
 */

import type { FC } from 'react'
import { Fragment, useMemo, useState } from 'react'
import {
  Banknote,
  Building2,
  Minus,
  Plus,
  ShoppingBag,
  X,
} from 'lucide-react'
import type { BranchId } from '../../types/orders'
import { useOrdersStore } from '../../store/ordersStore'
import { useCustomerStore } from '../../store/customerStore'
import { usePaymentSettingsStore } from '../../store/paymentSettingsStore'
import { useVoucherStore } from '../../store/voucherStore'
import { validateVoucherCode } from '../../domain/voucherDomain'
import { useDismissableModal } from '../../hooks/useDismissableModal'
import { DatePickerField, TimeSelectField } from '../ui/date-time-field'

export interface CartLine {
  lineId: string
  productId: string
  name: string
  unitPriceIdr: number
  quantity: number
}

export interface CartDrawerProps {
  open: boolean
  onClose: () => void
  lines: CartLine[]
  onIncrement: (lineId: string) => void
  onDecrement: (lineId: string) => void
  onOrderPlaced: (orderNumber: string) => void
  formatter: Intl.NumberFormat
}

type CheckoutStep = 'cart' | 'details' | 'review' | 'summary'

type PaymentMethod = 'cash' | 'transfer'

const BRANCH_OPTIONS: BranchId[] = ['Kedamaian', 'Pahoman']

/** Flat delivery fee template — a real setup would price this by distance/zone. */
const DELIVERY_FEE_IDR = 15_000

const STEP_LABELS: Record<CheckoutStep, string> = {
  cart: '1. Cart',
  details: '2. Details',
  review: '3. Review',
  summary: '4. Payment',
}

const STEP_ORDER: CheckoutStep[] = ['cart', 'details', 'review', 'summary']

/**
 * @description Shared input styling so every checkout step looks consistent
 * with the rest of the storefront (and echoes the admin intake form's
 * fields, just in the storefront's rounded/card visual language).
 */
const inputClass =
  'h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15'
const labelClass = 'text-xs font-medium text-foreground/90'

export const CartDrawer: FC<CartDrawerProps> = ({
  open,
  onClose,
  lines,
  onIncrement,
  onDecrement,
  onOrderPlaced,
  formatter,
}) => {
  const [step, setStep] = useState<CheckoutStep>('cart')

  // Details step state
  const [customerName, setCustomerName] = useState('')
  const [phone, setPhone] = useState('')
  const [birthday, setBirthday] = useState('')
  const [showBirthdayField, setShowBirthdayField] = useState(false)
  const [branch, setBranch] = useState<BranchId>('Kedamaian')
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery')
  const [deliveryDate, setDeliveryDate] = useState('')
  const [deliveryTime, setDeliveryTime] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [giftMessage, setGiftMessage] = useState('')
  const [detailsError, setDetailsError] = useState<string | null>(null)

  // Review step state
  const [voucherCode, setVoucherCode] = useState('')
  const [appliedVoucherCode, setAppliedVoucherCode] = useState<string | null>(null)
  const [voucherMessage, setVoucherMessage] = useState<string | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('transfer')

  const [placedOrderNumber, setPlacedOrderNumber] = useState<string | null>(null)

  const createOrder = useOrdersStore((state) => state.createOrder)
  const customers = useCustomerStore((state) => state.customers)
  const addCustomer = useCustomerStore((state) => state.addCustomer)
  const updateCustomer = useCustomerStore((state) => state.updateCustomer)

  const bankAccounts = usePaymentSettingsStore((state) => state.bankAccounts)
  const paymentInstructions = usePaymentSettingsStore(
    (state) => state.paymentInstructions,
  )
  const vouchers = useVoucherStore((state) => state.vouchers)

  useDismissableModal(open, onClose)

  const itemsTotalIdr = useMemo(
    () => lines.reduce((sum, line) => sum + line.unitPriceIdr * line.quantity, 0),
    [lines],
  )
  const itemCount = useMemo(
    () => lines.reduce((sum, line) => sum + line.quantity, 0),
    [lines],
  )
  const deliveryFeeIdr = fulfillment === 'delivery' ? DELIVERY_FEE_IDR : 0

  // Re-validate the applied voucher against the *current* customer + cart
  // context on every render (rather than freezing the discount at the
  // moment it was applied), so e.g. removing items that drop the order
  // below a minimum silently invalidates it instead of over-discounting.
  const matchedCustomerForVoucher = customers.find(
    (customer) => customer.phone === phone.trim(),
  )
  const voucherValidation = appliedVoucherCode
    ? validateVoucherCode(appliedVoucherCode, vouchers, {
        orderSubtotalIdr: itemsTotalIdr,
        customer: matchedCustomerForVoucher,
      })
    : null
  const discountIdr =
    voucherValidation?.ok && voucherValidation.discountIdr
      ? voucherValidation.discountIdr
      : 0

  const grandTotalIdr = itemsTotalIdr - discountIdr + deliveryFeeIdr

  if (!open) return null

  const handleApplyVoucher = () => {
    const result = validateVoucherCode(voucherCode, vouchers, {
      orderSubtotalIdr: itemsTotalIdr,
      customer: matchedCustomerForVoucher,
    })
    if (!result.ok || !result.voucher) {
      setAppliedVoucherCode(null)
      setVoucherMessage(result.reason ?? 'This voucher code is not valid.')
      return
    }
    setAppliedVoucherCode(result.voucher.code)
    setVoucherMessage(`Voucher "${result.voucher.code}" applied — -${result.voucher.percentOff}% off.`)
  }

  const handleRemoveVoucher = () => {
    setAppliedVoucherCode(null)
    setVoucherCode('')
    setVoucherMessage(null)
  }

  const resetForm = () => {
    setStep('cart')
    setCustomerName('')
    setPhone('')
    setBirthday('')
    setShowBirthdayField(false)
    setDeliveryDate('')
    setDeliveryTime('')
    setDeliveryAddress('')
    setGiftMessage('')
    setVoucherCode('')
    setAppliedVoucherCode(null)
    setVoucherMessage(null)
    setPaymentMethod('transfer')
    setPlacedOrderNumber(null)
  }

  const handleContinueFromDetails = () => {
    if (!customerName.trim() || !phone.trim()) {
      setDetailsError('Please fill in your name and phone number.')
      return
    }
    if (fulfillment === 'delivery' && !deliveryAddress.trim()) {
      setDetailsError('Please add a delivery address.')
      return
    }
    if (!deliveryDate) {
      setDetailsError(
        fulfillment === 'delivery'
          ? 'Please choose a delivery date.'
          : 'Please choose a pickup date.',
      )
      return
    }
    setDetailsError(null)
    setStep('review')
  }

  const handleConfirmOrder = () => {
    if (lines.length === 0) return

    // Reuse an existing customer record by phone instead of creating a
    // duplicate on every order, since phone is the CRM's identifier (v1).
    const trimmedBirthday = birthday.trim()
    const existingCustomer = customers.find(
      (customer) => customer.phone === phone.trim(),
    )
    if (!existingCustomer) {
      addCustomer({
        name: customerName.trim(),
        phone: phone.trim(),
        preferredBranch: branch,
        birthday: trimmedBirthday || undefined,
      })
    } else if (trimmedBirthday && !existingCustomer.birthday) {
      // Don't overwrite a birthday already on file — only fill it in if
      // the customer hadn't shared one before.
      updateCustomer(existingCustomer.id, { birthday: trimmedBirthday })
    }

    const productSummary =
      lines.length === 1
        ? `${lines[0].name} x${lines[0].quantity}`
        : `${lines[0].name} +${lines.length - 1} more`

    const paymentMethodLabel =
      paymentMethod === 'cash' ? 'Cash' : 'Bank transfer'

    const order = createOrder({
      branch,
      customerName: customerName.trim(),
      orderType: 'admin_created',
      fulfillmentType: fulfillment,
      depositAmount: 0,
      notes: `Placed via online store · ${itemCount} item(s) · Payment: ${paymentMethodLabel}`,
      totalIdr: grandTotalIdr,
      source: 'customer_app',
      // Orders currently model a single product reference per row. A
      // single-product cart links straight to Catalog (productId) so it
      // resolves live everywhere; multi-item carts fall back to a summary
      // label until Orders supports true multi-line items.
      productId: lines.length === 1 ? lines[0].productId : undefined,
      productName: lines.length === 1 ? undefined : productSummary,
      etaDate: deliveryDate || undefined,
      etaLabel: deliveryTime ? `${deliveryDate} · ${deliveryTime}` : undefined,
      giftMessage: giftMessage.trim() || undefined,
      deliveryAddress:
        fulfillment === 'delivery' ? deliveryAddress.trim() || undefined : undefined,
      promoCode: appliedVoucherCode ?? undefined,
    })

    setPlacedOrderNumber(order.orderNumber)
    onOrderPlaced(order.orderNumber)
    setStep('summary')
  }

  const handleClose = () => {
    onClose()
    // Only reset once an order has actually been placed — otherwise closing
    // mid-checkout to double check the cart shouldn't wipe the form.
    if (placedOrderNumber) {
      resetForm()
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/32 px-0 backdrop-blur-[2px] sm:items-stretch sm:justify-end"
      onClick={handleClose}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up flex max-h-[88vh] w-full max-w-md flex-col rounded-t-[24px] bg-card shadow-ios-lg ring-1 ring-border/70 sm:h-full sm:max-h-none sm:animate-none sm:rounded-none sm:rounded-l-[28px] sm:border-l sm:border-border"
      >
        <div className="flex items-center justify-between border-b border-border/70 px-5 py-3.5">
          <h2 className="flex items-center gap-2 text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl">
            <ShoppingBag className="h-4 w-4" />
            {step === 'cart' && 'Your cart'}
            {step === 'details' && 'Delivery details'}
            {step === 'review' && 'Review order'}
            {step === 'summary' && 'Order summary'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="tap-scale inline-flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Close cart"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Step indicator so it's always clear where checkout stands. */}
        <div className="flex items-center gap-1.5 border-b border-border/70 bg-muted px-5 py-2 text-2xs font-medium text-muted-foreground">
          {STEP_ORDER.map((stepId, index) => (
            <Fragment key={stepId}>
              <span className={step === stepId ? 'text-foreground' : ''}>
                {STEP_LABELS[stepId]}
              </span>
              {index < STEP_ORDER.length - 1 && (
                <span className="h-px flex-1 bg-border" />
              )}
            </Fragment>
          ))}
        </div>

        {/* STEP 1: Cart */}
        {step === 'cart' && (
          <>
            <div className="flex-1 space-y-2 overflow-y-auto px-5 py-4">
              {lines.length === 0 ? (
                <p className="rounded-lg bg-muted px-3 py-6 text-center text-sm text-muted-foreground">
                  Your cart is empty. Add something from the store.
                </p>
              ) : (
                lines.map((line) => (
                  <div
                    key={line.lineId}
                    className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {line.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatter.format(line.unitPriceIdr)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onDecrement(line.lineId)}
                        className="tap-scale inline-flex h-7 w-7 items-center justify-center rounded-full bg-card text-muted-foreground ring-1 ring-border hover:text-foreground"
                        aria-label={`Remove one ${line.name}`}
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center text-sm font-medium text-foreground">
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onIncrement(line.lineId)}
                        className="tap-scale inline-flex h-7 w-7 items-center justify-center rounded-full bg-card text-muted-foreground ring-1 ring-border hover:text-foreground"
                        aria-label={`Add one more ${line.name}`}
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3 border-t border-border/70 bg-muted px-5 py-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-semibold text-foreground">
                  {formatter.format(itemsTotalIdr)}
                </span>
              </div>
              <button
                type="button"
                disabled={lines.length === 0}
                onClick={() => setStep('details')}
                className="tap-scale flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-[0_14px_26px_-14px_hsl(var(--primary)/0.85)] transition disabled:cursor-not-allowed disabled:opacity-40"
              >
                Continue to checkout
                {itemCount > 0 && (
                  <span className="rounded-full bg-primary-foreground/20 px-2 py-0.5 text-2xs">
                    {itemCount} item{itemCount > 1 ? 's' : ''}
                  </span>
                )}
              </button>
            </div>
          </>
        )}

        {/* STEP 2: Details — customer, fulfillment, date & time, gift message */}
        {step === 'details' && (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <section className="rounded-lg bg-muted px-3 py-3">
                <h3 className="text-2xs font-semibold text-muted-foreground">
                  Your details
                </h3>
                <div className="mt-3 space-y-3">
                  <div className="space-y-1">
                    <label className={labelClass}>
                      Name<span className="text-destructive">*</span>
                    </label>
                    <input
                      value={customerName}
                      onChange={(event) => setCustomerName(event.target.value)}
                      placeholder="Full name"
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelClass}>
                      WhatsApp / phone<span className="text-destructive">*</span>
                    </label>
                    <input
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="08xx-xxxx-xxxx"
                      className={inputClass}
                    />
                  </div>

                  {/* Optional birthday — used to send a birthday promo. */}
                  <div className="space-y-1.5">
                    {!showBirthdayField ? (
                      <button
                        type="button"
                        onClick={() => setShowBirthdayField(true)}
                        className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                      >
                        + Add birthday (optional)
                      </button>
                    ) : (
                      <div className="space-y-1">
                        <label className={labelClass}>Birthday (optional)</label>
                        <DatePickerField
                          value={birthday}
                          onChange={setBirthday}
                          className="h-10 text-sm"
                        />
                        <p className="text-2xs text-muted-foreground">
                          Share your birthday and we'll send you a special
                          promo when it comes around 🎂
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className={labelClass}>Branch</label>
                      <select
                        value={branch}
                        onChange={(event) => setBranch(event.target.value as BranchId)}
                        className={inputClass}
                      >
                        {BRANCH_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>Fulfillment</label>
                      <select
                        value={fulfillment}
                        onChange={(event) =>
                          setFulfillment(event.target.value as 'delivery' | 'pickup')
                        }
                        className={inputClass}
                      >
                        <option value="delivery">Delivery</option>
                        <option value="pickup">Pickup</option>
                      </select>
                    </div>
                  </div>
                </div>
              </section>

              {/* Date & time — mirrors the admin New Order intake's schedule fields. */}
              <section className="rounded-lg bg-muted px-3 py-3">
                <h3 className="text-2xs font-semibold text-muted-foreground">
                  {fulfillment === 'delivery' ? 'Delivery schedule' : 'Pickup schedule'}
                </h3>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className={labelClass}>Date</label>
                    <DatePickerField
                      value={deliveryDate}
                      onChange={setDeliveryDate}
                      className="h-10 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelClass}>Time</label>
                    <TimeSelectField
                      value={deliveryTime}
                      onChange={setDeliveryTime}
                      className="h-10 text-sm"
                    />
                  </div>
                </div>
                {fulfillment === 'delivery' && (
                  <div className="mt-3 space-y-1">
                    <label className={labelClass}>
                      Delivery address<span className="text-destructive">*</span>
                    </label>
                    <input
                      value={deliveryAddress}
                      onChange={(event) => setDeliveryAddress(event.target.value)}
                      placeholder="Street, city, landmark"
                      className={inputClass}
                    />
                  </div>
                )}
              </section>

              <section className="rounded-lg bg-muted px-3 py-3">
                <h3 className="text-2xs font-semibold text-muted-foreground">
                  Greeting card
                </h3>
                <div className="mt-3 space-y-1">
                  <label className={labelClass}>Message (optional)</label>
                  <textarea
                    value={giftMessage}
                    onChange={(event) => setGiftMessage(event.target.value)}
                    placeholder="What should the card say?"
                    className="min-h-[64px] w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                  />
                </div>
              </section>

              {detailsError && (
                <p className="text-xs text-destructive">{detailsError}</p>
              )}
            </div>

            <div className="flex gap-2 border-t border-border/70 bg-muted px-5 py-4">
              <button
                type="button"
                onClick={() => setStep('cart')}
                className="rounded-full px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleContinueFromDetails}
                className="tap-scale flex flex-1 items-center justify-center rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-[0_14px_26px_-14px_hsl(var(--primary)/0.85)] transition"
              >
                Review order
              </button>
            </div>
          </>
        )}

        {/* STEP 3: Review — price breakdown, voucher code, payment method */}
        {step === 'review' && (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <section className="space-y-1.5 rounded-lg bg-muted px-3 py-3">
                <h3 className="text-2xs font-semibold text-muted-foreground">
                  Items
                </h3>
                {lines.map((line) => (
                  <div
                    key={line.lineId}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-foreground/90">
                      {line.name} × {line.quantity}
                    </span>
                    <span className="font-medium text-foreground">
                      {formatter.format(line.unitPriceIdr * line.quantity)}
                    </span>
                  </div>
                ))}
              </section>

              <section className="space-y-1.5 rounded-lg bg-muted px-3 py-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="text-foreground">
                    {formatter.format(itemsTotalIdr)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {fulfillment === 'delivery' ? 'Delivery fee' : 'Pickup fee'}
                  </span>
                  <span className="text-foreground">
                    {fulfillment === 'delivery'
                      ? formatter.format(deliveryFeeIdr)
                      : 'Free'}
                  </span>
                </div>
                {discountIdr > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      Voucher ({appliedVoucherCode})
                    </span>
                    <span className="text-success">
                      -{formatter.format(discountIdr)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-border/70 pt-1.5 text-sm font-semibold">
                  <span className="text-foreground">Total</span>
                  <span className="text-foreground">
                    {formatter.format(grandTotalIdr)}
                  </span>
                </div>
              </section>

              <section className="space-y-1.5 rounded-lg bg-muted px-3 py-3">
                <h3 className="text-2xs font-semibold text-muted-foreground">
                  Voucher code
                </h3>
                {appliedVoucherCode ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-success/10 px-3 py-2">
                    <p className="text-sm font-medium text-success">
                      "{appliedVoucherCode}" applied
                    </p>
                    <button
                      type="button"
                      onClick={handleRemoveVoucher}
                      className="tap-scale text-xs font-medium text-muted-foreground underline-offset-2 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <input
                      value={voucherCode}
                      onChange={(event) => {
                        setVoucherCode(event.target.value)
                        setVoucherMessage(null)
                      }}
                      placeholder="Enter code (optional)"
                      className={`${inputClass} uppercase`}
                    />
                    <button
                      type="button"
                      onClick={handleApplyVoucher}
                      disabled={!voucherCode.trim()}
                      className="tap-scale shrink-0 rounded-lg bg-foreground px-3.5 py-2 text-xs font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Apply
                    </button>
                  </div>
                )}
                {voucherMessage && !appliedVoucherCode && (
                  <p className="text-xs text-destructive">{voucherMessage}</p>
                )}
              </section>

              <section className="space-y-2 rounded-lg bg-muted px-3 py-3">
                <h3 className="text-2xs font-semibold text-muted-foreground">
                  Payment method
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  {(
                    [
                      { id: 'transfer' as const, label: 'Bank transfer', Icon: Building2 },
                      { id: 'cash' as const, label: 'Cash on delivery/pickup', Icon: Banknote },
                    ]
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPaymentMethod(id)}
                      className={`tap-scale flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                        paymentMethod === id
                          ? 'border-primary bg-primary/5 text-foreground'
                          : 'border-border bg-card text-foreground/90 hover:bg-accent'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="font-medium">{label}</span>
                      {paymentMethod === id && (
                        <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-2xs font-semibold text-primary-foreground">
                          Selected
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                {/* Live preview so instructions show up as soon as a method
                    is picked, not only after the order is placed. */}
                <div className="space-y-2 pt-1">
                  {paymentMethod === 'transfer' && (
                    <div className="space-y-2">
                      {bankAccounts.map((account) => (
                        <div
                          key={account.id}
                          className="rounded-lg bg-card px-3 py-2 ring-1 ring-border"
                        >
                          <p className="text-sm font-semibold text-foreground">
                            {account.bankName || 'Bank'}
                          </p>
                          <p className="text-sm text-foreground/90">
                            {account.accountNumber}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            a.n. {account.accountHolder}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {paymentMethod === 'cash' && (
                    <p className="rounded-lg bg-card px-3 py-2 text-sm text-foreground/90 ring-1 ring-border">
                      Please prepare {formatter.format(grandTotalIdr)} in cash
                      for our courier or at pickup.
                    </p>
                  )}
                </div>
              </section>
            </div>

            <div className="flex gap-2 border-t border-border/70 bg-muted px-5 py-4">
              <button
                type="button"
                onClick={() => setStep('details')}
                className="rounded-full px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleConfirmOrder}
                className="tap-scale flex flex-1 items-center justify-center rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-[0_14px_26px_-14px_hsl(var(--primary)/0.85)] transition"
              >
                Place order · {formatter.format(grandTotalIdr)}
              </button>
            </div>
          </>
        )}

        {/* STEP 4: Summary — order recap + payment instructions */}
        {step === 'summary' && (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <section className="space-y-1 rounded-lg bg-success/10 px-3 py-3 text-success">
                <p className="text-sm font-semibold">Order placed!</p>
                <p className="text-xs">
                  Order {placedOrderNumber} is pending staff verification. We'll
                  confirm as soon as your payment is verified.
                </p>
              </section>

              <section className="space-y-1.5 rounded-lg bg-muted px-3 py-3">
                <h3 className="text-2xs font-semibold text-muted-foreground">
                  Order summary
                </h3>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="text-foreground">
                    {formatter.format(itemsTotalIdr)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {fulfillment === 'delivery' ? 'Delivery fee' : 'Pickup fee'}
                  </span>
                  <span className="text-foreground">
                    {fulfillment === 'delivery'
                      ? formatter.format(deliveryFeeIdr)
                      : 'Free'}
                  </span>
                </div>
                {appliedVoucherCode && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      Voucher ({appliedVoucherCode})
                    </span>
                    <span className="text-success">
                      -{formatter.format(discountIdr)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-border/70 pt-1.5 text-sm font-semibold">
                  <span className="text-foreground">Total to pay</span>
                  <span className="text-foreground">
                    {formatter.format(grandTotalIdr)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {fulfillment === 'delivery' ? 'Delivery' : 'Pickup'} on
                  </span>
                  <span className="text-foreground/90">
                    {deliveryDate || '—'}
                    {deliveryTime ? ` · ${deliveryTime}` : ''}
                  </span>
                </div>
              </section>

              {/* Payment instructions, driven by the owner-editable template. */}
              <section className="space-y-2 rounded-lg bg-muted px-3 py-3">
                <h3 className="text-2xs font-semibold text-muted-foreground">
                  Payment instructions
                </h3>

                {paymentMethod === 'transfer' && (
                  <div className="space-y-2">
                    {bankAccounts.map((account) => (
                      <div
                        key={account.id}
                        className="rounded-lg bg-card px-3 py-2 ring-1 ring-border"
                      >
                        <p className="text-sm font-semibold text-foreground">
                          {account.bankName || 'Bank'}
                        </p>
                        <p className="text-sm text-foreground/90">
                          {account.accountNumber}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          a.n. {account.accountHolder}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {paymentMethod === 'cash' && (
                  <p className="rounded-lg bg-card px-3 py-2 text-sm text-foreground/90 ring-1 ring-border">
                    Please prepare {formatter.format(grandTotalIdr)} in cash for
                    our courier or at pickup.
                  </p>
                )}

                <p className="text-xs text-muted-foreground">
                  {paymentInstructions}
                </p>
              </section>
            </div>

            <div className="border-t border-border/70 bg-muted px-5 py-4">
              <button
                type="button"
                onClick={handleClose}
                className="tap-scale flex w-full items-center justify-center rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-[0_14px_26px_-14px_hsl(var(--primary)/0.85)] transition"
              >
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default CartDrawer
