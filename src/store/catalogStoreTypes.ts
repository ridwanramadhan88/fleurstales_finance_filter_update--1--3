/**
 * @file catalogStoreTypes.ts
 * @description Shared type definitions for the product Catalog — the
 * customer-facing menu of sellable products (bouquets, boxes, vases,
 * standing flowers, wedding flowers), organized as master products with
 * one or more variants. Per Product Catalog System Specification v2.0:
 * Product ID (per master product) and SKU (per variant) are both
 * system-generated, read-only, and permanent.
 */

/**
 * @description Categories are now user-managed data (see catalogStore's
 * `categories` state) rather than a fixed union, so shops can add/rename/
 * remove their own top-level product categories without a code change.
 * The type stays a plain string — validity is checked at runtime against
 * the current category list, not by the compiler.
 */
export type CatalogCategory = string

/**
 * @description A single user-managed top-level category. `prefix` is
 * generated once when the category is created and never changes — it's
 * baked into every Product ID/SKU created under that category, so renaming
 * or reordering categories later must never alter it.
 */
export interface CatalogCategoryConfig {
  id: string
  name: string
  prefix: string
}

/**
 * @description Every category supports the same Fresh/Artificial material
 * split (spec's two-level hierarchy).
 */
export type CatalogMaterial = 'fresh' | 'artificial'

/**
 * @description Operational status of a variant (spec: Status is part of
 * the Variant Model, independent of the master product's isActive flag).
 */
export type CatalogVariantStatus = 'active' | 'inactive'

/**
 * @description A single size/variant of a master product. SKU is
 * auto-generated on save from Category + Material + Product + Size and
 * never changes afterward. On-hand quantity is NOT tracked here — real
 * inventory lives in the Stock module (see stockStoreTypes.ts) and is
 * linked via the parent product's `linkedStockItemIds`; a catalog variant
 * is available to sell as long as its linked Stock item has quantity, with
 * deductions happening automatically when an order is placed (see
 * core/events/orderInventorySync.ts).
 */
export interface CatalogVariant {
  /** Internal UUID primary key — stable even if the SKU format changes. */
  id: string
  /** Auto-generated, read-only, unique. E.g. "BOQ-FRE-RSB-05R-001". */
  sku: string
  /** Size label, e.g. "05R", "Small", "Medium". */
  size: string
  /** Sell price in IDR for this variant. */
  price: number
  /** Optional cost price in IDR — Finance-only field, used for margin reporting. */
  cost?: number
  status: CatalogVariantStatus
}

/**
 * @description A sellable master product in the Catalog. Product ID is
 * generated once when the product is created, is read-only, and is never
 * reused even after deletion.
 */
export interface CatalogProduct {
  /** Internal UUID primary key. Display identifier is `productId`, not this. */
  id: string
  /** Auto-generated, read-only, permanent. E.g. "BOQ-000001". */
  productId: string
  category: CatalogCategory
  material: CatalogMaterial
  name: string
  description?: string
  /** Thumbnail shown in lists/cards. */
  thumbnail?: string
  /** Additional gallery images shown in product detail. */
  gallery?: string[]
  /** One product may contain multiple variants; always at least one. */
  variants: CatalogVariant[]
  /** Whether to surface this product in the Featured section. */
  isFeatured?: boolean
  /** Whether the product is currently sellable. Retired products stay for history. */
  isActive: boolean
  /** Optional promo label, e.g. "-24%" or "Promo" (kept from prior storefront UI). */
  promoLabel?: string
  originalPriceIdr?: number
  /** Whether the product supports customization (e.g. wrapping, note). */
  isCustomizable?: boolean
  /** Stock items consumed when this product sells (branch-level Stock module link, unrelated to the per-variant `stock` field). Preserved for Orders' inventory-deduction sync. */
  linkedStockItemIds?: string[]
}
