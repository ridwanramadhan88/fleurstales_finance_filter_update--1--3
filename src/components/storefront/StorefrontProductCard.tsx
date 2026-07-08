/**
 * @file StorefrontProductCard.tsx
 * @description Customer-facing product card for the public online store.
 * Visually distinct from CatalogProductCard (that one is the internal
 * admin/manage view with an Edit action) — this one is for browsing and
 * adding to cart, matching the familiar food-delivery card pattern from
 * the reference screenshots (image, rating-style meta, price w/ promo
 * strikethrough, "Add" button, "Customizable" tag).
 */

import type { FC } from 'react'
import { ImageOff, Plus } from 'lucide-react'
import type { CatalogProduct } from '../../store/catalogStoreTypes'
import { getDisplayPriceIdr } from '../../domain/catalogDomain'

export interface StorefrontProductCardProps {
  product: CatalogProduct
  formatter: Intl.NumberFormat
  onAddToCart: () => void
  onOpenDetail: () => void
}

export const StorefrontProductCard: FC<StorefrontProductCardProps> = ({
  product,
  formatter,
  onAddToCart,
  onOpenDetail,
}) => {
  const displayPriceIdr = getDisplayPriceIdr(product)
  const hasVariants = product.variants.length > 1

  return (
    <article
      onClick={onOpenDetail}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onOpenDetail()
        }
      }}
      className="tap-scale flex h-full cursor-pointer flex-col overflow-hidden rounded-xs border border-border/70 bg-card shadow-ios-sm text-left"
    >
      <div className="relative aspect-square w-full bg-muted">
        {product.thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.thumbnail}
            alt={product.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-muted-foreground/40">
            <ImageOff className="h-6 w-6" strokeWidth={1.5} />
            <span className="text-2xs font-medium">No photo yet</span>
          </div>
        )}
        {product.promoLabel && (
          <span className="absolute left-2 top-2 rounded-full bg-destructive/10 px-2 py-0.5 text-2xs font-medium text-destructive ring-1 ring-destructive/15">
            {product.promoLabel}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-foreground">
          {product.name}
        </h3>
        <p className="line-clamp-2 min-h-[2rem] text-2xs text-muted-foreground">
          {product.description ?? ''}
        </p>

        <div className="mt-1 flex flex-col">
          <span
            className={`text-2xs leading-4 text-muted-foreground/60 line-through ${
              product.originalPriceIdr ? '' : 'invisible'
            }`}
          >
            {formatter.format(product.originalPriceIdr ?? 0)}
          </span>
          <span className="text-sm font-semibold text-foreground">
            {hasVariants ? 'From ' : ''}
            {formatter.format(displayPriceIdr)}
          </span>
        </div>

        <div className="mt-2 flex flex-1 items-end justify-between gap-2">
          {product.isCustomizable ? (
            <span className="text-2xs text-muted-foreground">Customizable</span>
          ) : (
            <span className="text-2xs text-transparent">·</span>
          )}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              onAddToCart()
            }}
            className="tap-scale inline-flex items-center gap-1 rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-white shadow-ios-sm hover:bg-foreground/90"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
        </div>
      </div>
    </article>
  )
}

export default StorefrontProductCard
