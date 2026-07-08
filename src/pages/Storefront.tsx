/**
 * @file Storefront.tsx
 * @description Public customer-facing online store — the future
 * fleurstales.com home page, demoed here as a Login-screen entry point
 * since there's no real domain routing yet. No authentication, no role:
 * anyone can browse. Reuses the same catalogStore/catalogDomain as the
 * internal Catalog admin page (single source of truth for products) but
 * renders a customer-appropriate view: no Edit affordances, an "Add to
 * cart" action instead, and a lightweight in-memory cart badge for demo
 * purposes only (no real checkout yet).
 */

import type { FC } from 'react'
import { useMemo, useState } from 'react'
import { ArrowLeft, Flower2, Search, ShoppingBag } from 'lucide-react'
import { useCatalogStore } from '../store/catalogStore'
import {
  filterCatalogProducts,
  getAvailableCategories,
  getAvailableSubCategories,
  getDisplayPriceIdr,
  getFeaturedProducts,
  getPromoProducts,
  type CatalogCategoryFilter,
  type CatalogSubCategoryFilter,
} from '../domain/catalogDomain'
import { CatalogFiltersBar } from '../components/catalog/CatalogFiltersBar'
import { StorefrontProductCard } from '../components/storefront/StorefrontProductCard'
import { CartDrawer, type CartLine } from '../components/storefront/CartDrawer'
import { StorefrontProductDetailSheet } from '../components/storefront/StorefrontProductDetailSheet'
import type { CatalogVariant } from '../store/catalogStoreTypes'
import { toast } from '../hooks/use-toast'

const currencyFormatter = new Intl.NumberFormat('id-ID')

export interface StorefrontPageProps {
  /** Returns to the staff login screen. */
  onBackToLogin: () => void
}

export const StorefrontPage: FC<StorefrontPageProps> = ({ onBackToLogin }) => {
  const products = useCatalogStore((state) => state.products)
  const categories = useCatalogStore((state) => state.categories)

  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<CatalogCategoryFilter>('all')
  const [subCategoryFilter, setSubCategoryFilter] =
    useState<CatalogSubCategoryFilter>('all')
  const [cartLines, setCartLines] = useState<CartLine[]>([])
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [lastOrderNumber, setLastOrderNumber] = useState<string | null>(null)
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null)

  const selectedProduct = useMemo(
    () => products.find((product) => product.id === selectedProductId) ?? null,
    [products, selectedProductId],
  )

  const categoryNames = useMemo(() => categories.map((category) => category.name), [categories])

  const availableCategories = useMemo(
    () => getAvailableCategories(products, categoryNames),
    [products, categoryNames],
  )
  const availableSubCategories = useMemo(
    () => getAvailableSubCategories(products, categoryFilter),
    [products, categoryFilter],
  )
  const featuredProducts = useMemo(() => getFeaturedProducts(products), [products])
  const promoProducts = useMemo(() => getPromoProducts(products), [products])

  const filteredProducts = useMemo(
    () =>
      filterCatalogProducts(products, {
        category: categoryFilter,
        subCategory: subCategoryFilter,
        query,
      }),
    [products, categoryFilter, subCategoryFilter, query],
  )

  const isFiltering =
    query.trim().length > 0 || categoryFilter !== 'all' || subCategoryFilter !== 'all'

  const cartCount = cartLines.reduce((sum, line) => sum + line.quantity, 0)
  const cartTotalIdr = cartLines.reduce(
    (sum, line) => sum + line.unitPriceIdr * line.quantity,
    0,
  )

  const handleAddToCart = (
    productId: string,
    quantity = 1,
    variant?: CatalogVariant,
  ) => {
    const product = products.find((item) => item.id === productId)
    if (!product) return

    const lineId = variant ? `${productId}__${variant.id}` : productId
    const unitPriceIdr = variant?.price ?? getDisplayPriceIdr(product)
    const name = variant ? `${product.name} (${variant.size})` : product.name

    setCartLines((previous) => {
      const existing = previous.find((line) => line.lineId === lineId)
      if (existing) {
        return previous.map((line) =>
          line.lineId === lineId
            ? { ...line, quantity: line.quantity + quantity }
            : line,
        )
      }
      return [
        ...previous,
        {
          lineId,
          productId,
          name,
          unitPriceIdr,
          quantity,
        },
      ]
    })
    setLastOrderNumber(null)
    if (!isCartOpen) {
      toast({
        description: `Added ${name} to cart.`,
      })
    }
  }

  const handleLineQuantityChange = (lineId: string, delta: number) => {
    setCartLines((previous) =>
      previous
        .map((line) =>
          line.lineId === lineId
            ? { ...line, quantity: line.quantity + delta }
            : line,
        )
        .filter((line) => line.quantity > 0),
    )
  }

  const handleOrderPlaced = (orderNumber: string) => {
    setCartLines([])
    // Keep the drawer open here — CartDrawer switches itself to the
    // 'summary' step (payment instructions) right after this fires, and
    // closing it now would skip straight past that step. The drawer closes
    // itself when the user taps "Done" on the summary step.
    setLastOrderNumber(orderNumber)
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Storefront header — brand-forward, no staff chrome. Compact bar on
          mobile, a wider bar with room to breathe (and an inline cart label)
          on desktop. */}
      <header className="sticky top-0 z-10 border-b border-border/70 bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 lg:px-8 lg:py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToLogin}
              className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="Back to staff login"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-foreground text-background lg:h-9 lg:w-9">
                <Flower2 className="h-4 w-4 lg:h-5 lg:w-5" strokeWidth={2.4} />
              </span>
              <span className="font-display text-sm font-semibold tracking-[-0.015em] lg:text-base">
                Fleurstales
              </span>
            </div>
          </div>

          {/* Search moves into the header on desktop, where there's room
              for it next to the logo instead of stacked below the hero. */}
          <div className="relative mx-8 hidden max-w-md flex-1 lg:block">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search products, SKU..."
              className="h-10 w-full rounded-full border border-border bg-background pl-9 pr-4 text-sm text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="tap-scale relative inline-flex h-9 items-center justify-center gap-2 rounded-full bg-muted px-3 text-muted-foreground hover:bg-accent hover:text-foreground lg:h-10 lg:px-4"
            aria-label="Cart"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden text-sm font-medium lg:inline">Cart</span>
            {cartCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground lg:static lg:h-5 lg:w-5 lg:text-xs">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5 pb-24 lg:space-y-7 lg:px-8 lg:py-8">
        {lastOrderNumber && (
          <div className="rounded-xs bg-success/10 px-4 py-3 text-sm text-success ring-1 ring-success/20">
            Order <span className="font-semibold">{lastOrderNumber}</span> placed!
            Staff will verify it shortly — you'll see it appear in the internal
            Orders tab right away.
          </div>
        )}

        <div className="lg:rounded-2xl lg:bg-card lg:px-8 lg:py-9 lg:shadow-ios-sm lg:ring-1 lg:ring-border/60">
          <h1 className="font-display text-xl font-semibold tracking-[-0.015em] lg:text-3xl">
            Fresh flowers, delivered
          </h1>
          <p className="text-xs text-muted-foreground lg:mt-1.5 lg:text-sm">
            Browse our bouquets, arrangements, and gifting boxes.
          </p>
        </div>

        {/* Search stays here on mobile/tablet; hidden on desktop where the
            header copy above already covers it. */}
        <div className="relative lg:hidden">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products, SKU..."
            className="h-10 w-full rounded-full border border-border bg-card pl-9 pr-4 text-sm text-foreground shadow-ios-sm outline-none placeholder:text-muted-foreground/60 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
          />
        </div>

        <CatalogFiltersBar
          categoryFilter={categoryFilter}
          onCategoryFilterChange={(value) => {
            setCategoryFilter(value)
            setSubCategoryFilter('all')
          }}
          availableCategories={availableCategories}
          subCategoryFilter={subCategoryFilter}
          onSubCategoryFilterChange={setSubCategoryFilter}
          availableSubCategories={availableSubCategories}
        />

        {!isFiltering && featuredProducts.length > 0 && (
          <section aria-label="Featured products" className="space-y-2">
            <h2 className="text-xs font-semibold text-muted-foreground">
              Featured
            </h2>
            <div className="relative -mx-4 lg:mx-0">
              <div className="no-scrollbar flex snap-x items-stretch gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 lg:gap-4 lg:px-0">
                {featuredProducts.map((product) => (
                  <div
                    key={product.id}
                    className="w-[46%] min-w-[168px] shrink-0 snap-start sm:w-56 lg:w-64"
                  >
                    <StorefrontProductCard
                      product={product}
                      formatter={currencyFormatter}
                      onAddToCart={() => handleAddToCart(product.id)}
                      onOpenDetail={() => setSelectedProductId(product.id)}
                    />
                  </div>
                ))}
              </div>
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent lg:hidden"
              />
            </div>
          </section>
        )}

        {!isFiltering && promoProducts.length > 0 && (
          <section aria-label="Promo products" className="space-y-2">
            <h2 className="text-xs font-semibold text-muted-foreground">
              Promo
            </h2>
            <div className="relative -mx-4 lg:mx-0">
              <div className="no-scrollbar flex snap-x items-stretch gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 lg:gap-4 lg:px-0">
                {promoProducts.map((product) => (
                  <div
                    key={product.id}
                    className="w-[46%] min-w-[168px] shrink-0 snap-start sm:w-56 lg:w-64"
                  >
                    <StorefrontProductCard
                      product={product}
                      formatter={currencyFormatter}
                      onAddToCart={() => handleAddToCart(product.id)}
                      onOpenDetail={() => setSelectedProductId(product.id)}
                    />
                  </div>
                ))}
              </div>
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent lg:hidden"
              />
            </div>
          </section>
        )}

        <section aria-label="All products" className="space-y-2">
          <h2 className="text-xs font-semibold text-muted-foreground">
            {isFiltering ? `Results (${filteredProducts.length})` : 'All products'}
          </h2>
          {filteredProducts.length === 0 ? (
            <p className="rounded-lg bg-card px-3 py-3 text-xs text-muted-foreground ring-1 ring-border/60">
              No products match these filters. Try a different search or category.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5">
              {filteredProducts.map((product) => (
                <StorefrontProductCard
                  key={product.id}
                  product={product}
                  formatter={currencyFormatter}
                  onAddToCart={() => handleAddToCart(product.id)}
                  onOpenDetail={() => setSelectedProductId(product.id)}
                />
              ))}
            </div>
          )}
        </section>

        <p className="pt-2 text-center text-2xs text-muted-foreground">
          Demo storefront — payment isn't wired up yet, but orders placed
          here are real and appear in the staff Orders tab.{' '}
          <button
            type="button"
            onClick={onBackToLogin}
            className="underline underline-offset-2 hover:text-foreground"
          >
            Back to staff login
          </button>
        </p>
      </main>

      {/* Floating mini-cart bar: appears once something is in the cart,
          shows item count + running total, and opens the full cart on tap. */}
      {cartCount > 0 && !isCartOpen && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-4 sm:pb-6">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="tap-scale animate-sheet-up flex w-full max-w-md items-center justify-between gap-3 rounded-full bg-foreground px-4 py-3 text-background shadow-ios-lg ring-1 ring-black/5"
            aria-label={`Open cart, ${cartCount} item${cartCount === 1 ? '' : 's'}`}
          >
            <span className="flex items-center gap-2">
              <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-background/15">
                <ShoppingBag className="h-4 w-4" />
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                  {cartCount}
                </span>
              </span>
              <span className="text-sm font-medium">
                {cartCount} {cartCount === 1 ? 'item' : 'items'}
              </span>
            </span>
            <span className="text-sm font-semibold">
              {currencyFormatter.format(cartTotalIdr)}
            </span>
          </button>
        </div>
      )}

      <CartDrawer
        open={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        lines={cartLines}
        onIncrement={(lineId) => handleLineQuantityChange(lineId, 1)}
        onDecrement={(lineId) => handleLineQuantityChange(lineId, -1)}
        onOrderPlaced={handleOrderPlaced}
        formatter={currencyFormatter}
      />

      <StorefrontProductDetailSheet
        product={selectedProduct}
        onClose={() => setSelectedProductId(null)}
        formatter={currencyFormatter}
        onAddToCart={(productId, quantity, variant) =>
          handleAddToCart(productId, quantity, variant)
        }
      />
    </div>
  )
}

export default StorefrontPage
