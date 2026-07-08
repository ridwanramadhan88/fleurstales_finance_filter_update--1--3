/**
 * @file CustomerVoucherDialog.tsx
 * @description "Manage vouchers" dialog for the Customers tab. Lets staff
 * manually create promo/voucher codes with a percent-off amount, optional
 * date-range + minimum-order rules, and an eligibility rule (everyone,
 * VIP customers only, or a hand-picked list of customers). Backed by
 * voucherStore, which the storefront checkout and admin order intake both
 * read from directly — a code created here is usable everywhere the
 * instant it's saved.
 */

import type { FC } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, Pencil, Search, Ticket } from 'lucide-react'
import { useVoucherStore, type Voucher, type VoucherEligibility } from '../../store/voucherStore'
import { useCustomerStore } from '../../store/customerStore'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog'
import { DatePickerField } from '../ui/date-time-field'
import { toast } from '../../hooks/use-toast'

export interface CustomerVoucherDialogProps {
  open: boolean
  onClose: () => void
  /**
   * When set, the dialog opens straight into the "new voucher" form with
   * eligibility pre-set to "Selected" and this customer already checked —
   * used by the "Assign promo" action on a customer card.
   */
  initialCustomerId?: string | null
}

interface VoucherFormState {
  code: string
  percentOff: string
  startDate: string
  endDate: string
  minOrderIdr: string
  eligibility: VoucherEligibility
  selectedCustomerIds: string[]
}

const emptyFormState: VoucherFormState = {
  code: '',
  percentOff: '',
  startDate: '',
  endDate: '',
  minOrderIdr: '',
  eligibility: 'all',
  selectedCustomerIds: [],
}

const formFromVoucher = (voucher: Voucher): VoucherFormState => ({
  code: voucher.code,
  percentOff: voucher.percentOff.toString(),
  startDate: voucher.startDate ?? '',
  endDate: voucher.endDate ?? '',
  minOrderIdr: voucher.minOrderIdr?.toString() ?? '',
  eligibility: voucher.eligibility,
  selectedCustomerIds: voucher.selectedCustomerIds ?? [],
})

const inputClass =
  'h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-primary/50 focus:ring-2 focus:ring-primary/15'
const labelClass = 'text-xs font-medium text-foreground/90'

export const CustomerVoucherDialog: FC<CustomerVoucherDialogProps> = ({
  open,
  onClose,
  initialCustomerId = null,
}) => {
  const vouchers = useVoucherStore((state) => state.vouchers)
  const addVoucher = useVoucherStore((state) => state.addVoucher)
  const updateVoucher = useVoucherStore((state) => state.updateVoucher)
  const deleteVoucher = useVoucherStore((state) => state.deleteVoucher)
  const setVoucherActive = useVoucherStore((state) => state.setVoucherActive)
  const customers = useCustomerStore((state) => state.customers)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<VoucherFormState>(emptyFormState)
  const [customerQuery, setCustomerQuery] = useState('')

  /**
   * @description When opened via "Assign promo" on a customer card, jump
   * straight into a fresh voucher form with that customer pre-selected.
   */
  useEffect(() => {
    if (open && initialCustomerId) {
      setEditingId(null)
      setCustomerQuery('')
      setForm({
        ...emptyFormState,
        eligibility: 'selected',
        selectedCustomerIds: [initialCustomerId],
      })
      setFormOpen(true)
    }
    if (!open) {
      setCustomerQuery('')
    }
  }, [open, initialCustomerId])

  const filteredCustomersForSelection = useMemo(() => {
    const query = customerQuery.trim().toLowerCase()
    if (!query) return customers
    return customers.filter((customer) =>
      `${customer.name} ${customer.phone} ${customer.email ?? ''}`
        .toLowerCase()
        .includes(query),
    )
  }, [customers, customerQuery])

  const sortedVouchers = useMemo(
    () => [...vouchers].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [vouchers],
  )

  const startCreate = () => {
    setEditingId(null)
    setForm(emptyFormState)
    setFormOpen(true)
  }

  const startEdit = (voucher: Voucher) => {
    setEditingId(voucher.id)
    setForm(formFromVoucher(voucher))
    setFormOpen(true)
  }

  const cancelForm = () => {
    setFormOpen(false)
    setEditingId(null)
    setForm(emptyFormState)
  }

  const toggleSelectedCustomer = (customerId: string) => {
    setForm((previous) => {
      const has = previous.selectedCustomerIds.includes(customerId)
      return {
        ...previous,
        selectedCustomerIds: has
          ? previous.selectedCustomerIds.filter((id) => id !== customerId)
          : [...previous.selectedCustomerIds, customerId],
      }
    })
  }

  const handleSave = () => {
    const percentOff = Number.parseInt(form.percentOff, 10)
    const minOrderParsed = Number.parseInt(form.minOrderIdr, 10)
    const payload = {
      code: form.code,
      percentOff,
      startDate: form.startDate || undefined,
      endDate: form.endDate || undefined,
      minOrderIdr: Number.isFinite(minOrderParsed) && minOrderParsed > 0 ? minOrderParsed : undefined,
      eligibility: form.eligibility,
      selectedCustomerIds:
        form.eligibility === 'selected' ? form.selectedCustomerIds : undefined,
      isActive: true,
    }

    if (editingId) {
      const result = updateVoucher(editingId, payload)
      if (!result.ok) {
        toast({ description: result.reason })
        return
      }
      toast({ description: `Voucher "${payload.code.toUpperCase()}" updated.` })
    } else {
      const result = addVoucher(payload)
      if (!result.ok) {
        toast({ description: result.reason })
        return
      }
      toast({ description: `Voucher "${result.voucher.code}" created.` })
    }
    cancelForm()
  }

  const handleDelete = (voucher: Voucher) => {
    const confirmed = window.confirm(`Delete voucher "${voucher.code}"? This can't be undone.`)
    if (!confirmed) return
    deleteVoucher(voucher.id)
    toast({ description: `Deleted voucher "${voucher.code}".` })
  }

  const eligibilityLabel = (voucher: Voucher) => {
    if (voucher.eligibility === 'vip') return 'VIP only'
    if (voucher.eligibility === 'selected') {
      const count = voucher.selectedCustomerIds?.length ?? 0
      return `${count} selected customer${count === 1 ? '' : 's'}`
    }
    return 'All customers'
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          cancelForm()
          onClose()
        }
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Manage vouchers</DialogTitle>
          <DialogDescription>
            Create promo codes with a percent-off amount, optional date and
            minimum-order rules, and who can use them.
          </DialogDescription>
        </DialogHeader>

        {!formOpen ? (
          <>
            <div className="max-h-[50vh] space-y-2 overflow-y-auto">
              {sortedVouchers.length === 0 && (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No vouchers yet. Create one below.
                </p>
              )}
              {sortedVouchers.map((voucher) => (
                <div
                  key={voucher.id}
                  className="space-y-1.5 rounded-lg border border-border/70 bg-card px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                        <Ticket className="h-3 w-3" />
                        {voucher.code}
                      </span>
                      <span className="text-xs font-medium text-foreground/80">
                        -{voucher.percentOff}% off
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setVoucherActive(voucher.id, !voucher.isActive)}
                        className={`tap-scale rounded-full px-2 py-0.5 text-2xs font-medium ${
                          voucher.isActive
                            ? 'bg-success/15 text-success'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {voucher.isActive ? 'Active' : 'Inactive'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(voucher)}
                        aria-label={`Edit ${voucher.code}`}
                        className="tap-scale flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(voucher)}
                        aria-label={`Delete ${voucher.code}`}
                        className="tap-scale flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {eligibilityLabel(voucher)}
                    {voucher.minOrderIdr
                      ? ` · Min. order Rp ${voucher.minOrderIdr.toLocaleString('id-ID')}`
                      : ''}
                    {voucher.startDate || voucher.endDate
                      ? ` · ${voucher.startDate ?? 'Any'} → ${voucher.endDate ?? 'No end'}`
                      : ''}
                  </p>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={startCreate}
              className="tap-scale inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90"
            >
              <Plus className="h-3.5 w-3.5" />
              New voucher
            </button>
          </>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1">
              <label className={labelClass}>Voucher code</label>
              <input
                value={form.code}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, code: event.target.value }))
                }
                placeholder="e.g. BDAY20"
                className={`${inputClass} uppercase`}
              />
            </div>

            <div className="space-y-1">
              <label className={labelClass}>% off</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={form.percentOff}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, percentOff: event.target.value }))
                  }
                  placeholder="e.g. 20"
                  className={`${inputClass} max-w-[110px]`}
                />
                <span className="text-sm text-muted-foreground">% off order subtotal</span>
              </div>
            </div>

            {/* Date-offering rule */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className={labelClass}>Start date (optional)</label>
                <DatePickerField
                  value={form.startDate}
                  onChange={(value) => setForm((previous) => ({ ...previous, startDate: value }))}
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className={labelClass}>End date (optional)</label>
                <DatePickerField
                  value={form.endDate}
                  onChange={(value) => setForm((previous) => ({ ...previous, endDate: value }))}
                  className="h-9 text-sm"
                />
              </div>
            </div>

            {/* Minimum order rule */}
            <div className="space-y-1">
              <label className={labelClass}>Minimum order (optional)</label>
              <input
                type="number"
                min={0}
                value={form.minOrderIdr}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, minOrderIdr: event.target.value }))
                }
                placeholder="e.g. 200000"
                className={inputClass}
              />
            </div>

            {/* Eligibility rule */}
            <div className="space-y-1.5">
              <label className={labelClass}>Who can use this voucher</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'all' as const, label: 'Everyone' },
                    { id: 'vip' as const, label: 'VIP only' },
                    { id: 'selected' as const, label: 'Selected' },
                  ]
                ).map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setForm((previous) => ({ ...previous, eligibility: id }))}
                    className={`tap-scale rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                      form.eligibility === id
                        ? 'border-primary bg-primary/5 text-foreground'
                        : 'border-border bg-card text-foreground/80 hover:bg-accent'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {form.eligibility === 'selected' && (
                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <input
                      value={customerQuery}
                      onChange={(event) => setCustomerQuery(event.target.value)}
                      placeholder="Search name, phone, or email…"
                      className="h-8 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-xs outline-none placeholder:text-muted-foreground/60 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                    />
                  </div>
                  {form.selectedCustomerIds.length > 0 && (
                    <p className="px-0.5 text-2xs text-muted-foreground">
                      {form.selectedCustomerIds.length} customer
                      {form.selectedCustomerIds.length === 1 ? '' : 's'} selected
                    </p>
                  )}
                  <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border/70 bg-muted p-2">
                    {customers.length === 0 && (
                      <p className="px-1 py-2 text-2xs text-muted-foreground">No customers yet.</p>
                    )}
                    {customers.length > 0 && filteredCustomersForSelection.length === 0 && (
                      <p className="px-1 py-2 text-2xs text-muted-foreground">
                        No customers match "{customerQuery}".
                      </p>
                    )}
                    {filteredCustomersForSelection.map((customer) => (
                      <label
                        key={customer.id}
                        className="flex items-center gap-2 rounded-md px-1.5 py-1 text-xs hover:bg-accent"
                      >
                        <input
                          type="checkbox"
                          checked={form.selectedCustomerIds.includes(customer.id)}
                          onChange={() => toggleSelectedCustomer(customer.id)}
                          className="h-3.5 w-3.5 rounded border-border accent-primary"
                        />
                        <span className="truncate">{customer.name}</span>
                        <span className="ml-auto shrink-0 text-2xs text-muted-foreground">
                          {customer.phone}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="-mx-6 -mb-6 flex justify-end gap-2 border-t border-border bg-card px-6 py-4">
              <button
                type="button"
                onClick={cancelForm}
                className="rounded-full px-5 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90"
              >
                {editingId ? 'Save changes' : 'Create voucher'}
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default CustomerVoucherDialog
