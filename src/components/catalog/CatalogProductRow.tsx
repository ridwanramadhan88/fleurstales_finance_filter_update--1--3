/**
 * @file CatalogProductRow.tsx
 * @description Compact single-line row for a catalog product in the
 * Product Catalog list. Replaces the previous image-grid card in the list
 * itself — full detail (description, variants, image) now lives in
 * CatalogProductDetailSheet, opened on tap.
 */

import type { FC } from 'react'
import { ChevronRight, ImageOff } from 'lucide-react'
import type { CatalogProduct } from '../../store/catalogStoreTypes'
import { getDisplayPriceIdr } from '../../domain/catalogDomain'

export interface CatalogProductRowProps {
  product: CatalogProduct
  formatter: Intl.NumberFormat
  manageMode: boolean
  selected: boolean
  onToggleSelect: () => void
  onOpenDetail: () => void
}

/**
 * @description One compact, tappable row per catalog product.
 */
export const CatalogProductRow: FC<CatalogProductRowProps> = ({
  product,
  formatter,
  manageMode,
  selected,
  onToggleSelect,
  onOpenDetail,
}) => {
  const displayPriceIdr = getDisplayPriceIdr(product)
  const hasVariants = product.variants.length > 1

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => (manageMode ? onToggleSelect() : onOpenDetail())}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          manageMode ? onToggleSelect() : onOpenDetail()
        }
      }}
      className={`flex cursor-pointer items-center gap-3 rounded-xs border border-border/70 bg-card px-3 py-2.5 shadow-ios-sm transition hover:bg-accent/40 ${
        !product.isActive ? 'opacity-60' : ''
      }`}
    >
      {manageMode && (
        <input
          type="checkbox"
          checked={selected}
          onChange={(event) => {
            event.stopPropagation()
            onToggleSelect()
          }}
          onClick={(event) => event.stopPropagation()}
          className="h-4 w-4 shrink-0 rounded-xs accent-foreground"
        />
      )}

      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md bg-muted">
        {product.thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.thumbnail}
            alt={product.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground/40">
            <ImageOff className="h-4 w-4" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {product.name}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-xs text-muted-foreground">
            {product.productId}
          </span>
          <span className="inline-flex shrink-0 items-center rounded-full bg-muted px-2 py-0.5 text-2xs font-medium text-muted-foreground">
            {product.category}
          </span>
          {!product.isActive && (
            <span className="inline-flex shrink-0 items-center rounded-full bg-muted-foreground/10 px-2 py-0.5 text-2xs font-medium text-muted-foreground">
              Archived
            </span>
          )}
          {product.promoLabel && (
            <span className="inline-flex shrink-0 items-center rounded-full bg-destructive/10 px-2 py-0.5 text-2xs font-medium text-destructive">
              {product.promoLabel}
            </span>
          )}
        </div>
      </div>

      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold text-foreground">
          {hasVariants ? 'From ' : ''}
          {formatter.format(displayPriceIdr)}
        </p>
        {product.isFeatured && (
          <p className="text-2xs font-medium text-primary">★ Featured</p>
        )}
      </div>

      {!manageMode && (
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50" />
      )}
    </div>
  )
}

export default CatalogProductRow
