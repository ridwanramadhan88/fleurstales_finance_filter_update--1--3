/**
 * @file CatalogPromoFeatureDialog.tsx
 * @description "Promo & feature list" dialog for the Catalog tab. Gives a
 * single place to see and manage which active products are Featured and
 * which are running a percent-off promo, without opening each product's
 * edit form individually. Mirrors CatalogCategoriesDialog's popup pattern.
 * Featured / Promo use the same blue / red chip styling as the product
 * form sheet's "Promo & feature" section (see PromoFeatureChips.tsx).
 */

import type { FC } from 'react'
import { useMemo, useState } from 'react'
import { Search, Sparkles, Tag } from 'lucide-react'
import { useCatalogStore } from '../../store/catalogStore'
import { FeaturedChip, PromoChip } from './PromoFeatureChips'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog'

export interface CatalogPromoFeatureDialogProps {
  open: boolean
  onClose: () => void
}

/** Parses a stored promoLabel like "-24%" back into a plain percent string ("24"). */
const parsePromoPercent = (promoLabel: string | undefined): string => {
  if (!promoLabel) return ''
  const match = promoLabel.match(/(\d+(\.\d+)?)/)
  return match ? match[1] : ''
}

export const CatalogPromoFeatureDialog: FC<CatalogPromoFeatureDialogProps> = ({
  open,
  onClose,
}) => {
  const products = useCatalogStore((state) => state.products)
  const updateProduct = useCatalogStore((state) => state.updateProduct)
  const [query, setQuery] = useState('')

  const activeProducts = useMemo(
    () =>
      products
        .filter((product) => product.isActive)
        .filter((product) =>
          product.name.toLowerCase().includes(query.trim().toLowerCase()),
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [products, query],
  )

  const featuredCount = products.filter(
    (product) => product.isActive && product.isFeatured,
  ).length
  const promoCount = products.filter(
    (product) => product.isActive && Boolean(product.promoLabel),
  ).length

  const toggleFeatured = (productId: string, isFeatured: boolean) => {
    updateProduct(productId, { isFeatured })
  }

  const togglePromo = (productId: string, enabled: boolean, currentPercent: string) => {
    if (!enabled) {
      updateProduct(productId, { promoLabel: undefined })
      return
    }
    const percent = currentPercent.trim() || '10'
    updateProduct(productId, { promoLabel: `-${percent}%` })
  }

  const setPromoPercent = (productId: string, percent: string) => {
    const trimmed = percent.trim()
    updateProduct(productId, { promoLabel: trimmed ? `-${trimmed}%` : undefined })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-w-lg gap-3">
        <DialogHeader>
          <DialogTitle>Promo & feature list</DialogTitle>
          <DialogDescription>
            Manage which active products are Featured and which have a
            percent-off promo running.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 text-2xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-info/10 px-2.5 py-1 font-medium text-info ring-1 ring-info/25">
            <Sparkles className="h-3 w-3" />
            {featuredCount} featured
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-1 font-medium text-destructive ring-1 ring-destructive/25">
            <Tag className="h-3 w-3" />
            {promoCount} on promo
          </span>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products…"
            className="h-9 w-full rounded-full border border-border bg-background pl-8 pr-3 text-sm outline-none placeholder:text-muted-foreground/60 focus:border-primary/50"
          />
        </div>

        <div className="max-h-[50vh] space-y-2 overflow-y-auto">
          {activeProducts.length === 0 && (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No active products match your search.
            </p>
          )}
          {activeProducts.map((product) => {
            const promoEnabled = Boolean(product.promoLabel)
            const promoPercent = parsePromoPercent(product.promoLabel)
            return (
              <div
                key={product.id}
                className="space-y-2 rounded-lg border border-border/70 bg-card px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {product.name}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {product.productId}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <FeaturedChip
                    active={Boolean(product.isFeatured)}
                    onToggle={() =>
                      toggleFeatured(product.id, !product.isFeatured)
                    }
                  />
                  <PromoChip
                    active={promoEnabled}
                    onToggle={() =>
                      togglePromo(product.id, !promoEnabled, promoPercent)
                    }
                  />
                  {promoEnabled && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={promoPercent}
                        onChange={(event) =>
                          setPromoPercent(product.id, event.target.value)
                        }
                        placeholder="10"
                        className="h-7 w-16 rounded-md border border-border bg-background px-2 text-xs outline-none focus:border-primary/50"
                      />
                      <span className="text-xs text-muted-foreground">% off</span>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default CatalogPromoFeatureDialog
