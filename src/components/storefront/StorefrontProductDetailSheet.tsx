/**
 * @file StorefrontProductDetailSheet.tsx
 * @description Customer-facing product detail view, opened by tapping any
 * storefront product card. Shows the full (non-truncated) description,
 * variant picker when the product has size/color options, a quantity
 * stepper, and an "Add to cart" action — everything the compact card can't
 * fit. Mirrors CartDrawer's bottom-sheet-on-mobile / side-panel-on-desktop
 * shell for a consistent feel across the storefront.
 */

import type { FC } from 'react'
import { useEffect, useState } from 'react'
import { ImageOff, Minus, Plus, X } from 'lucide-react'
import type { CatalogProduct, CatalogVariant } from '../../store/catalogStoreTypes'
import { useDismissableModal } from '../../hooks/useDismissableModal'
import { getDisplayPriceIdr } from '../../domain/catalogDomain'

export interface StorefrontProductDetailSheetProps {
  product: CatalogProduct | null
  onClose: () => void
  formatter: Intl.NumberFormat
  /** Called with the product id, chosen variant (if any), and quantity. */
  onAddToCart: (
    productId: string,
    quantity: number,
    variant?: CatalogVariant,
  ) => void
}

export const StorefrontProductDetailSheet: FC<StorefrontProductDetailSheetProps> = ({
  product,
  onClose,
  formatter,
  onAddToCart,
}) => {
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null)
  const [quantity, setQuantity] = useState(1)

  const open = Boolean(product)
  useDismissableModal(open, onClose)

  // Reset local selection state whenever a different product is opened.
  useEffect(() => {
    if (product) {
      setSelectedVariantId(product.variants?.[0]?.id ?? null)
      setQuantity(1)
    }
  }, [product])

  if (!product) return null

  const selectedVariant = product.variants?.find(
    (variant) => variant.id === selectedVariantId,
  )
  const unitPriceIdr = selectedVariant?.price ?? getDisplayPriceIdr(product)
  const totalIdr = unitPriceIdr * quantity

  const handleAdd = () => {
    onAddToCart(product.id, quantity, selectedVariant)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/32 px-0 backdrop-blur-[2px] sm:items-center sm:px-4"
      onClick={onClose}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-[24px] bg-card shadow-ios-lg ring-1 ring-border/70 sm:rounded-3xl"
      >
        <div className="relative">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-[24px] bg-muted sm:rounded-t-3xl">
            {product.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.thumbnail}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-muted-foreground/40">
                <ImageOff className="h-8 w-8" strokeWidth={1.5} />
                <span className="text-2xs font-medium">No photo yet</span>
              </div>
            )}
            {product.promoLabel && (
              <span className="absolute left-3 top-3 rounded-full bg-destructive/10 px-2.5 py-1 text-2xs font-medium text-destructive ring-1 ring-destructive/15">
                {product.promoLabel}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tap-scale absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-card/90 text-foreground shadow-ios-sm backdrop-blur hover:bg-card"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl">
              {product.name}
            </h2>
            {product.description && (
              <p className="text-sm leading-relaxed text-muted-foreground">
                {product.description}
              </p>
            )}
          </div>

          <div className="flex items-baseline gap-2">
            {product.originalPriceIdr && !selectedVariant && (
              <span className="text-sm text-muted-foreground/60 line-through">
                {formatter.format(product.originalPriceIdr)}
              </span>
            )}
            <span className="text-xl font-semibold text-foreground">
              {formatter.format(unitPriceIdr)}
            </span>
          </div>

          {product.isCustomizable && (
            <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
              This product is customizable — leave a note at checkout for any
              special requests.
            </p>
          )}

          {product.variants.length > 1 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-foreground/90">Options</p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((variant) => (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedVariantId(variant.id)}
                    className={`tap-scale rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                      selectedVariantId === variant.id
                        ? 'border-foreground bg-foreground text-white'
                        : 'border-border bg-card text-foreground hover:bg-accent'
                    }`}
                  >
                    {variant.size} · {formatter.format(variant.price)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-foreground/90">Quantity</p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                className="tap-scale inline-flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-border hover:text-foreground"
                aria-label="Decrease quantity"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-5 text-center text-sm font-medium text-foreground">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((value) => value + 1)}
                className="tap-scale inline-flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-border hover:text-foreground"
                aria-label="Increase quantity"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t border-border/70 bg-muted px-5 py-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Total</span>
            <span className="font-semibold text-foreground">
              {formatter.format(totalIdr)}
            </span>
          </div>
          <button
            type="button"
            onClick={handleAdd}
            className="tap-scale flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-[0_14px_26px_-14px_hsl(var(--primary)/0.85)] transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Add to cart
          </button>
        </div>
      </div>
    </div>
  )
}

export default StorefrontProductDetailSheet
