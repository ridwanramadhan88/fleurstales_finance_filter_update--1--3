/**
 * @file CatalogItemFormSheet.tsx
 * @description Popup sheet for creating or editing a Catalog product.
 * Mirrors StockItemFormSheet's visual template (backdrop sheet, sticky
 * header, scrollable form) so product management feels consistent across
 * Stock and Catalog. Product ID and each variant's SKU are system-generated
 * (see catalogIdDomain.ts) and shown read-only once assigned — the form
 * never lets a user type or edit them.
 */

import type { FC, FormEvent, ChangeEvent } from 'react'
import { useEffect, useState } from 'react'
import { Plus, Sparkles, Tag, Trash2, X } from 'lucide-react'
import type {
  CatalogCategory,
  CatalogMaterial,
  CatalogProduct,
  CatalogVariant,
  CatalogVariantStatus,
} from '../../store/catalogStoreTypes'
import type {
  NewCatalogProductInput,
  NewCatalogVariantInput,
} from '../../store/catalogStore'
import { useDismissableModal } from '../../hooks/useDismissableModal'
import { ImageDropInput } from './ImageDropInput'
import { FeaturedChip, PromoChip } from './PromoFeatureChips'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select'

export interface CatalogItemFormSheetProps {
  open: boolean
  onClose: () => void
  product?: CatalogProduct | null
  /** Current shop-configured category names, in display order (from catalogStore). */
  categoryOptions: CatalogCategory[]
  onCreate: (params: NewCatalogProductInput) => void
  onUpdate: (params: {
    productId: string
    name: string
    description?: string
    category: CatalogCategory
    material: CatalogMaterial
    thumbnail?: string
    isCustomizable: boolean
    isFeatured: boolean
    promoLabel?: string
    variants: NewCatalogVariantInput[]
  }) => void
}

interface VariantRow {
  /** Present only when editing an existing, already-saved variant. */
  id?: string
  /** Present + read-only once generated; blank for a brand-new row. */
  sku?: string
  size: string
  price: string
  cost: string
  status: CatalogVariantStatus
}

interface FormState {
  name: string
  description: string
  category: CatalogCategory
  material: CatalogMaterial
  isCustomizable: 'yes' | 'no'
  isFeatured: 'yes' | 'no'
  isPromoEnabled: boolean
  promoPercent: string
  thumbnail?: string
  variants: VariantRow[]
}

/** Parses a stored promoLabel like "-24%" back into a plain percent string ("24"). */
const parsePromoPercent = (promoLabel: string | undefined): string => {
  if (!promoLabel) return ''
  const match = promoLabel.match(/(\d+(\.\d+)?)/)
  return match ? match[1] : ''
}

const emptyVariantRow = (): VariantRow => ({
  size: '',
  price: '',
  cost: '',
  status: 'active',
})

const emptyForm = (defaultCategory: CatalogCategory): FormState => ({
  name: '',
  description: '',
  category: defaultCategory,
  material: 'fresh',
  isCustomizable: 'no',
  isFeatured: 'no',
  isPromoEnabled: false,
  promoPercent: '',
  thumbnail: undefined,
  variants: [emptyVariantRow()],
})

const formFromProduct = (product: CatalogProduct): FormState => ({
  name: product.name,
  description: product.description ?? '',
  category: product.category,
  material: product.material,
  isCustomizable: product.isCustomizable ? 'yes' : 'no',
  isFeatured: product.isFeatured ? 'yes' : 'no',
  isPromoEnabled: Boolean(product.promoLabel),
  promoPercent: parsePromoPercent(product.promoLabel),
  thumbnail: product.thumbnail,
  variants: product.variants.map((variant) => ({
    id: variant.id,
    sku: variant.sku,
    size: variant.size,
    price: variant.price.toString(),
    cost: variant.cost?.toString() ?? '',
    status: variant.status,
  })),
})

const inputClass =
  'h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15'
const readOnlyInputClass =
  'h-10 w-full rounded-lg border border-border bg-muted px-3 text-sm text-muted-foreground'
const selectTriggerClass =
  'h-10 rounded-lg border border-border bg-card px-3 text-sm shadow-none'
const labelClass = 'text-xs font-medium text-foreground/90'

export const CatalogItemFormSheet: FC<CatalogItemFormSheetProps> = ({
  open,
  onClose,
  product,
  categoryOptions,
  onCreate,
  onUpdate,
}) => {
  const isEditMode = Boolean(product)
  const defaultCategory = categoryOptions[0] ?? ''
  const [form, setForm] = useState<FormState>(() =>
    product ? formFromProduct(product) : emptyForm(defaultCategory),
  )
  const [promoFeatureOpen, setPromoFeatureOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm(product ? formFromProduct(product) : emptyForm(defaultCategory))
    setPromoFeatureOpen(false)
  }, [open, product])

  const handleClose = () => onClose()
  useDismissableModal(open, handleClose)

  if (!open) return null

  const handleTextChange =
    <K extends keyof FormState>(field: K) =>
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const { value } = event.target
      setForm((previous) => ({ ...previous, [field]: value as FormState[K] }))
    }

  const updateVariant = (index: number, patch: Partial<VariantRow>) => {
    setForm((previous) => ({
      ...previous,
      variants: previous.variants.map((row, i) =>
        i === index ? { ...row, ...patch } : row,
      ),
    }))
  }

  const addVariantRow = () => {
    setForm((previous) => ({
      ...previous,
      variants: [...previous.variants, emptyVariantRow()],
    }))
  }

  const removeVariantRow = (index: number) => {
    setForm((previous) => ({
      ...previous,
      variants: previous.variants.filter((_, i) => i !== index),
    }))
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!form.name.trim()) return
    if (form.variants.length === 0) return

    const parsedVariants: NewCatalogVariantInput[] = []
    for (const row of form.variants) {
      if (!row.size.trim()) return
      const price = Number.parseInt(row.price, 10)
      if (!Number.isFinite(price) || price < 0) return
      const costParsed = Number.parseInt(row.cost, 10)
      const cost = Number.isFinite(costParsed) && costParsed >= 0 ? costParsed : undefined

      parsedVariants.push({
        size: row.size.trim(),
        price,
        cost,
        status: row.status,
        ...(row.id ? { id: row.id } : {}),
        ...(row.sku ? { sku: row.sku } : {}),
      })
    }

    const trimmedPercent = form.promoPercent.trim()
    const promoLabel =
      form.isPromoEnabled && trimmedPercent ? `-${trimmedPercent}%` : undefined

    if (isEditMode && product) {
      onUpdate({
        productId: product.id,
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        category: form.category,
        material: form.material,
        thumbnail: form.thumbnail,
        isCustomizable: form.isCustomizable === 'yes',
        isFeatured: form.isFeatured === 'yes',
        promoLabel,
        variants: parsedVariants,
      })
    } else {
      onCreate({
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        category: form.category,
        material: form.material,
        thumbnail: form.thumbnail,
        isActive: true,
        isCustomizable: form.isCustomizable === 'yes',
        isFeatured: form.isFeatured === 'yes',
        promoLabel,
        variants: parsedVariants,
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
        <div className="flex items-center justify-between border-b border-border/70 px-5 py-3.5">
          <h2 className="text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl">
            {isEditMode ? 'Edit product' : 'New product'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="tap-scale inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-border transition hover:bg-accent hover:text-foreground"
            aria-label="Close product form"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto px-5 pt-4 sm:max-h-[65vh]"
        >
          <ImageDropInput
            value={form.thumbnail}
            onChange={(value) =>
              setForm((previous) => ({ ...previous, thumbnail: value }))
            }
          />

          {isEditMode && product && (
            <div className="space-y-1">
              <label className={labelClass}>Product ID</label>
              <input value={product.productId} disabled className={readOnlyInputClass} />
            </div>
          )}

          <div className="space-y-1">
            <label className={labelClass}>Name</label>
            <input
              value={form.name}
              onChange={handleTextChange('name')}
              placeholder="Hand Bouquet – Classic"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className={labelClass}>Category</label>
              <Select
                value={form.category}
                onValueChange={(value) =>
                  setForm((previous) => ({
                    ...previous,
                    category: value as CatalogCategory,
                  }))
                }
              >
                <SelectTrigger className={selectTriggerClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categoryOptions.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {categoryOptions.length === 0 && (
                <p className="text-[11px] text-destructive">
                  No categories yet — add one from "Manage categories" first.
                </p>
              )}
            </div>
            <div className="space-y-1">
              <label className={labelClass}>Material</label>
              <Select
                value={form.material}
                onValueChange={(value) =>
                  setForm((previous) => ({
                    ...previous,
                    material: value as CatalogMaterial,
                  }))
                }
              >
                <SelectTrigger className={selectTriggerClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fresh">Fresh</SelectItem>
                  <SelectItem value="artificial">Artificial</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <label className={labelClass}>Description</label>
            <textarea
              value={form.description}
              onChange={handleTextChange('description')}
              placeholder="Short description shown on the product card"
              rows={2}
              className={`${inputClass} h-auto resize-none py-2`}
            />
          </div>

          <div className="space-y-1">
            <label className={labelClass}>Customizable</label>
            <Select
              value={form.isCustomizable}
              onValueChange={(value) =>
                setForm((previous) => ({
                  ...previous,
                  isCustomizable: value as 'yes' | 'no',
                }))
              }
            >
              <SelectTrigger className={selectTriggerClass}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="no">No</SelectItem>
                <SelectItem value="yes">Yes</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Collapsed by default — Featured toggle + promo % off, so the
              main form stays short and this reads as an optional extra. */}
          <div className="rounded-lg border border-border/70 bg-muted p-3">
            <button
              type="button"
              onClick={() => setPromoFeatureOpen((previous) => !previous)}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <span className="text-xs font-semibold text-muted-foreground">
                Promo & feature
              </span>
              <span className="flex items-center gap-1.5">
                {form.isFeatured === 'yes' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-info/10 px-2 py-0.5 text-2xs font-medium text-info ring-1 ring-info/25">
                    <Sparkles className="h-3 w-3" />
                    Featured
                  </span>
                )}
                {form.isPromoEnabled && form.promoPercent.trim() && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-2xs font-medium text-destructive ring-1 ring-destructive/25">
                    <Tag className="h-3 w-3" />
                    -{form.promoPercent.trim()}%
                  </span>
                )}
                <span className="text-sm text-muted-foreground">
                  {promoFeatureOpen ? '−' : '+'}
                </span>
              </span>
            </button>

            {promoFeatureOpen && (
              <div className="mt-3 space-y-3">
                <div className="space-y-1.5">
                  <label className={labelClass}>Featured</label>
                  <FeaturedChip
                    active={form.isFeatured === 'yes'}
                    onToggle={() =>
                      setForm((previous) => ({
                        ...previous,
                        isFeatured: previous.isFeatured === 'yes' ? 'no' : 'yes',
                      }))
                    }
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Featured products are highlighted at the top of the storefront.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className={labelClass}>Promo</label>
                  <PromoChip
                    active={form.isPromoEnabled}
                    onToggle={() =>
                      setForm((previous) => ({
                        ...previous,
                        isPromoEnabled: !previous.isPromoEnabled,
                      }))
                    }
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Shown as a discount badge on the storefront, e.g. "-20%".
                  </p>
                  {form.isPromoEnabled && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={form.promoPercent}
                        onChange={(event) =>
                          setForm((previous) => ({
                            ...previous,
                            promoPercent: event.target.value,
                          }))
                        }
                        placeholder="e.g. 20"
                        className={`${inputClass} max-w-[110px]`}
                      />
                      <span className="text-sm font-medium text-foreground/80">
                        % off
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-lg border border-border/70 bg-muted p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">
                Variants
              </span>
              <button
                type="button"
                onClick={addVariantRow}
                className="tap-scale inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-2xs font-medium text-white hover:bg-primary/90"
              >
                <Plus className="h-3 w-3" />
                Add size
              </button>
            </div>

            {form.variants.map((row, index) => (
              <div
                key={row.id ?? `new-${index}`}
                className="space-y-2 rounded-lg border border-border/60 bg-card p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-2xs text-muted-foreground">
                    {row.sku ? row.sku : 'SKU generated on save'}
                  </span>
                  {form.variants.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeVariantRow(index)}
                      className="tap-scale text-muted-foreground hover:text-destructive"
                      aria-label="Remove size"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={row.size}
                    onChange={(event) => updateVariant(index, { size: event.target.value })}
                    placeholder="Size (e.g. 05R)"
                    className={inputClass}
                  />
                  <Select
                    value={row.status}
                    onValueChange={(value) =>
                      updateVariant(index, { status: value as CatalogVariantStatus })
                    }
                  >
                    <SelectTrigger className={selectTriggerClass}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={row.price}
                    onChange={(event) => updateVariant(index, { price: event.target.value })}
                    placeholder="Price"
                    className={inputClass}
                  />
                  <input
                    type="number"
                    min={0}
                    value={row.cost}
                    onChange={(event) => updateVariant(index, { cost: event.target.value })}
                    placeholder="Cost (opt.)"
                    className={inputClass}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Stock is tracked in the Stock module and updates automatically from orders.
                </p>
              </div>
            ))}
          </div>

          <div className="sticky bottom-0 -mx-5 mt-2 flex justify-end gap-2 border-t border-border bg-card px-5 pb-4 pt-3">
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

export default CatalogItemFormSheet
