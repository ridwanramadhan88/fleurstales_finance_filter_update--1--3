/**
 * @file StockItemFormSheet.tsx
 * @description Popup sheet for creating or editing a stock/product item.
 * Mirrors the visual template of NewOrderSheet (full-screen backdrop on
 * mobile, centered card on desktop, sticky header + scrollable form +
 * sticky footer actions) so product management feels consistent with
 * order intake.
 */

import type { FC, FormEvent, ChangeEvent } from 'react'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import type { BranchId } from '../../types/orders'
import type {
  StockCategory,
  StockItem,
  StockSubCategory,
} from '../../store/stockStore'
import { useDismissableModal } from '../../hooks/useDismissableModal'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select'
import { DatePickerField } from '../ui/date-time-field'

/**
 * @description Props for the StockItemFormSheet component.
 */
export interface StockItemFormSheetProps {
  /** Controls visibility of the sheet. */
  open: boolean
  /** Callback when the sheet should be closed without saving. */
  onClose: () => void
  /** Active branch context, used when creating a new item. */
  activeBranch: BranchId
  /** Existing item to edit; omit (or pass null) to create a new item. */
  item?: StockItem | null
  /** Called with the new item's fields on create. */
  onCreate: (params: {
    name: string
    branch: BranchId
    category: StockCategory
    subCategory?: StockSubCategory
    availableQty: number
    reservedQty: number
    unit: string
    lowStockThreshold: number
    isPerishable: boolean
    expiryDate?: string
  }) => void
  /** Called with the updated fields on edit. */
  onUpdate: (params: {
    itemId: string
    name: string
    availableQty: number
    reservedQty: number
    lowStockThreshold: number
    unit: string
    category: StockCategory
    subCategory?: StockSubCategory
    isPerishable: boolean
    expiryDate?: string
  }) => void
}

/**
 * @description Categories that use a fresh/artificial flower sub-category.
 */
const FLOWER_PRODUCT_CATEGORIES: StockCategory[] = ['Arrangement', 'Bouquet']

/**
 * @description Local form state shape, kept as strings for controlled inputs.
 */
interface FormState {
  name: string
  category: StockCategory
  subCategory: StockSubCategory
  availableQty: string
  reservedQty: string
  unit: string
  lowStockThreshold: string
  isPerishable: 'yes' | 'no'
  expiryDate: string
}

const emptyFormState = (category: StockCategory = 'Arrangement'): FormState => ({
  name: '',
  category,
  subCategory: 'fresh_flower',
  availableQty: '',
  reservedQty: '',
  unit: 'stems',
  lowStockThreshold: '',
  isPerishable: 'yes',
  expiryDate: '',
})

const formStateFromItem = (item: StockItem): FormState => ({
  name: item.name,
  category: item.category,
  subCategory: item.subCategory ?? 'fresh_flower',
  availableQty: item.availableQty.toString(),
  reservedQty: item.reservedQty.toString(),
  unit: item.unit,
  lowStockThreshold: item.lowStockThreshold.toString(),
  isPerishable: item.isPerishable ? 'yes' : 'no',
  expiryDate: item.expiryDate ?? '',
})

const inputClass =
  'h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15'

const selectTriggerClass =
  'h-10 rounded-lg border border-border bg-card px-3 text-sm shadow-none'

const labelClass = 'text-xs font-medium text-foreground/90'

/**
 * @description Popup sheet used for both creating and editing stock items.
 */
export const StockItemFormSheet: FC<StockItemFormSheetProps> = ({
  open,
  onClose,
  activeBranch,
  item,
  onCreate,
  onUpdate,
}) => {
  const isEditMode = Boolean(item)

  const [form, setForm] = useState<FormState>(() =>
    item ? formStateFromItem(item) : emptyFormState(),
  )

  // Re-sync form state whenever the sheet is (re)opened for a given item.
  useEffect(() => {
    if (!open) return
    setForm(item ? formStateFromItem(item) : emptyFormState())
  }, [open, item])

  const handleClose = () => {
    onClose()
  }

  useDismissableModal(open, handleClose)

  if (!open) return null

  const showSubCategory = FLOWER_PRODUCT_CATEGORIES.includes(form.category)

  const handleChange =
    <K extends keyof FormState>(field: K) =>
    (event: ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target
      setForm((previous) => ({ ...previous, [field]: value as FormState[K] }))
    }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()

    if (!form.name.trim()) return

    const availableQtyParsed = Number.parseInt(form.availableQty, 10)
    if (!Number.isFinite(availableQtyParsed) || availableQtyParsed < 0) return

    const reservedQtyParsed = Number.parseInt(form.reservedQty, 10)
    const reservedSafe =
      Number.isFinite(reservedQtyParsed) && reservedQtyParsed >= 0
        ? reservedQtyParsed
        : 0

    const lowThresholdParsed = Number.parseInt(form.lowStockThreshold, 10)
    const lowThresholdSafe =
      Number.isFinite(lowThresholdParsed) && lowThresholdParsed >= 0
        ? lowThresholdParsed
        : 0

    const isPerishableBool = form.isPerishable === 'yes'
    const expiry =
      isPerishableBool && form.expiryDate.trim().length > 0
        ? form.expiryDate.trim()
        : undefined

    const subCategory = showSubCategory ? form.subCategory : undefined

    if (isEditMode && item) {
      onUpdate({
        itemId: item.id,
        name: form.name.trim(),
        availableQty: availableQtyParsed,
        reservedQty: reservedSafe,
        lowStockThreshold: lowThresholdSafe,
        unit: form.unit.trim() || 'units',
        category: form.category,
        subCategory,
        isPerishable: isPerishableBool,
        expiryDate: expiry,
      })
    } else {
      onCreate({
        name: form.name.trim(),
        branch: activeBranch,
        category: form.category,
        subCategory,
        availableQty: availableQtyParsed,
        reservedQty: reservedSafe,
        unit: form.unit.trim() || 'units',
        lowStockThreshold: lowThresholdSafe,
        isPerishable: isPerishableBool,
        expiryDate: expiry,
      })
    }

    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/32 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={handleClose}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up w-full max-w-2xl rounded-t-[24px] bg-card shadow-ios-lg ring-1 ring-border/70 sm:max-h-[90vh] sm:rounded-3xl sm:overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/70 px-5 py-3.5">
          <div className="space-y-0.5">
            <h2 className="text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl">
              {isEditMode ? 'Edit product' : 'New product'}
            </h2>
            <p className="text-xs text-muted-foreground">{activeBranch}</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="tap-scale inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-border transition hover:bg-accent hover:text-foreground"
            aria-label="Close product form"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto px-5 pt-4 sm:max-h-[65vh]"
        >
          <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
            {/* Left column: identity */}
            <div className="space-y-3">
              <section className="space-y-1.5 rounded-lg bg-muted px-3 py-3">
                <p className="text-xs font-semibold text-muted-foreground">
                  Product
                </p>
                <div className="space-y-1">
                  <label className={labelClass}>Name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={handleChange('name')}
                    placeholder="e.g. Table Arrangement – Medium"
                    className={inputClass}
                    autoFocus
                  />
                </div>
                <div className="space-y-1">
                  <label className={labelClass}>Category</label>
                  <Select
                    value={form.category}
                    onValueChange={(value) =>
                      setForm((previous) => ({
                        ...previous,
                        category: value as StockCategory,
                      }))
                    }
                  >
                    <SelectTrigger className={selectTriggerClass}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Arrangement">Arrangement</SelectItem>
                      <SelectItem value="Bouquet">Bouquet</SelectItem>
                      <SelectItem value="Flowers">Flowers</SelectItem>
                      <SelectItem value="Supplies">Supplies</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {showSubCategory && (
                  <div className="space-y-1">
                    <label className={labelClass}>Flower type</label>
                    <Select
                      value={form.subCategory}
                      onValueChange={(value) =>
                        setForm((previous) => ({
                          ...previous,
                          subCategory: value as StockSubCategory,
                        }))
                      }
                    >
                      <SelectTrigger className={selectTriggerClass}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fresh_flower">
                          Fresh flower
                        </SelectItem>
                        <SelectItem value="artificial_flower">
                          Artificial flower
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="space-y-1">
                  <label className={labelClass}>Unit</label>
                  <input
                    type="text"
                    value={form.unit}
                    onChange={handleChange('unit')}
                    placeholder="stems, pieces, rolls…"
                    className={inputClass}
                  />
                </div>
              </section>
            </div>

            {/* Right column: quantities + freshness */}
            <div className="space-y-3">
              <section className="space-y-1.5 rounded-lg bg-muted px-3 py-3">
                <p className="text-xs font-semibold text-muted-foreground">
                  Quantities
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className={labelClass}>Available qty</label>
                    <input
                      type="number"
                      min={0}
                      value={form.availableQty}
                      onChange={handleChange('availableQty')}
                      placeholder="0"
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelClass}>Reserved qty</label>
                    <input
                      type="number"
                      min={0}
                      value={form.reservedQty}
                      onChange={handleChange('reservedQty')}
                      placeholder="0"
                      className={inputClass}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className={labelClass}>Low stock threshold</label>
                  <input
                    type="number"
                    min={0}
                    value={form.lowStockThreshold}
                    onChange={handleChange('lowStockThreshold')}
                    placeholder="0"
                    className={inputClass}
                  />
                </div>
              </section>

              <section className="space-y-1.5 rounded-lg bg-muted px-3 py-3">
                <p className="text-xs font-semibold text-muted-foreground">
                  Freshness
                </p>
                <div className="space-y-1">
                  <label className={labelClass}>Perishable</label>
                  <Select
                    value={form.isPerishable}
                    onValueChange={(value) =>
                      setForm((previous) => ({
                        ...previous,
                        isPerishable: value as 'yes' | 'no',
                      }))
                    }
                  >
                    <SelectTrigger className={selectTriggerClass}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="yes">Yes</SelectItem>
                      <SelectItem value="no">No</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {form.isPerishable === 'yes' && (
                  <div className="space-y-1">
                    <label className={labelClass}>Expiry date</label>
                    <DatePickerField
                      value={form.expiryDate}
                      onChange={(value) =>
                        setForm((previous) => ({
                          ...previous,
                          expiryDate: value,
                        }))
                      }
                      className="h-10 rounded-lg bg-card text-sm"
                    />
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Footer actions */}
          <div className="sticky bottom-0 -mx-5 mt-1 flex justify-end gap-2 border-t border-border bg-card px-5 pb-4 pt-3">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-full px-5 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-white shadow-ios-sm hover:bg-primary/90"
            >
              {isEditMode ? 'Save changes' : 'Add product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default StockItemFormSheet
