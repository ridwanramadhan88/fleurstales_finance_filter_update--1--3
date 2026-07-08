/**
 * @file catalogStore.ts
 * @description Raw state + CRUD for the product Catalog. Mirrors the shape
 * of stockStore: this file only holds data and simple mutations; filtering,
 * search, and featured-selection logic live in domain/catalogDomain.ts.
 *
 * Product ID and variant SKU are system-generated identifiers per the
 * Product Catalog System Specification v2.0: they are always produced here
 * (never accepted from callers), are read-only once set, and — for Product
 * ID — never reused even after a product is deleted (see `deletedProductIds`).
 */

import { create } from 'zustand'
import type {
  CatalogCategoryConfig,
  CatalogMaterial,
  CatalogProduct,
  CatalogVariant,
} from './catalogStoreTypes'
import {
  generateCategoryPrefix,
  generateProductId,
  generateSku,
} from '../domain/catalogIdDomain'
import {
  exportCatalogCsv,
  parseCatalogCsv,
  productMatchKey,
  type CsvParseError,
} from '../domain/catalogCsvDomain'

/** Draft shape for creating a product: identifiers are assigned by the store. */
export type NewCatalogProductInput = Omit<CatalogProduct, 'id' | 'productId' | 'variants'> & {
  variants: NewCatalogVariantInput[]
}
export type NewCatalogVariantInput = Omit<CatalogVariant, 'id' | 'sku'> & {
  /** Only set when editing an existing variant; omitted for a brand-new one. */
  id?: string
  /** Only set when editing an existing variant; a new SKU is generated when absent. */
  sku?: string
}

export interface CsvImportSummary {
  createdProducts: number
  updatedProducts: number
  createdVariants: number
  updatedVariants: number
  errors: CsvParseError[]
}

/** Result of a category mutation, so the UI can show a specific reason on failure. */
export type CategoryMutationResult =
  | { ok: true }
  | { ok: false; reason: string }

const uuid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id_${Date.now()}_${Math.random().toString(16).slice(2)}`

interface CatalogStoreState {
  products: CatalogProduct[]
  /** Product IDs that once existed and were deleted — kept so their number is never reused. */
  deletedProductIds: string[]
  /** User-managed top-level categories, in display order. */
  categories: CatalogCategoryConfig[]
  /** Adds a new category with an auto-generated, permanent prefix. Fails if the name is blank or already taken. */
  addCategory: (name: string) => CategoryMutationResult
  /** Renames a category. The permanent ID prefix is unaffected. Fails if blank or the new name collides with another category. */
  renameCategory: (id: string, name: string) => CategoryMutationResult
  /** Deletes a category. Fails if any product still uses it — move or delete those products first. */
  deleteCategory: (id: string) => CategoryMutationResult
  addProduct: (product: NewCatalogProductInput) => void
  updateProduct: (
    productId: string,
    patch: Partial<Omit<CatalogProduct, 'id' | 'productId' | 'variants'>> & {
      variants?: NewCatalogVariantInput[]
    },
  ) => void
  setProductActive: (productId: string, isActive: boolean) => void
  /** Bulk archive/unarchive (toggles isActive) for the bulk-manage toolbar. */
  setProductsActive: (productIds: string[], isActive: boolean) => void
  /** Bulk permanent delete for the bulk-manage toolbar. */
  deleteProducts: (productIds: string[]) => void
  /** Parses and applies a CSV import per the spec's match/create/update rules. */
  importCsv: (csvText: string) => CsvImportSummary
  /** Serializes the current catalog to CSV (Product ID + SKU included for reporting only). */
  exportCsv: () => string
}

const buildProduct = (
  input: NewCatalogProductInput,
  categoryPrefix: string,
  existingProductIds: string[],
  existingSkus: string[],
): CatalogProduct => {
  const productId = generateProductId(categoryPrefix, existingProductIds)
  const skusInUse = [...existingSkus]

  const variants: CatalogVariant[] = input.variants.map((variant) => {
    const sku = generateSku(
      categoryPrefix,
      input.material,
      input.name,
      variant.size,
      skusInUse,
    )
    skusInUse.push(sku)
    return { ...variant, id: uuid(), sku }
  })

  return { ...input, id: uuid(), productId, variants }
}

const allSkus = (products: CatalogProduct[]): string[] =>
  products.flatMap((product) => product.variants.map((variant) => variant.sku))

const allProductIds = (
  products: CatalogProduct[],
  deletedProductIds: string[],
): string[] => [...products.map((product) => product.productId), ...deletedProductIds]

const SEED_CATEGORIES: CatalogCategoryConfig[] = [
  { id: 'cat_bouquets', name: 'Bouquets', prefix: 'BOQ' },
  { id: 'cat_flower_boxes', name: 'Flower Boxes', prefix: 'BOX' },
  { id: 'cat_flower_vases', name: 'Flower Vases', prefix: 'VAS' },
  { id: 'cat_standing_flowers', name: 'Standing Flowers', prefix: 'STD' },
  { id: 'cat_wedding_flowers', name: 'Wedding Flowers', prefix: 'WED' },
]

const SEED_PRODUCTS: CatalogProduct[] = [
  {
    id: 'hand_bouquet_classic',
    productId: 'BOQ-000001',
    category: 'Bouquets',
    material: 'fresh',
    name: 'Hand Bouquet – Classic',
    description: 'Fresh mixed roses wrapped in classic kraft paper.',
    variants: [
      {
        id: 'hand_bouquet_classic_std',
        sku: 'BOQ-FRE-HBC-STD-001',
        size: 'Standard',
        price: 250_000,
        cost: 120_000,
        status: 'active',
      },
    ],
    isActive: true,
    isFeatured: true,
    isCustomizable: true,
  },
  {
    id: 'table_arrangement_medium',
    productId: 'VAS-000001',
    category: 'Flower Vases',
    material: 'fresh',
    name: 'Table Arrangement – Medium',
    description: 'Seasonal flowers arranged in a ceramic vase.',
    variants: [
      {
        id: 'table_arrangement_medium_m',
        sku: 'VAS-FRE-TAM-M-001',
        size: 'Medium',
        price: 350_000,
        cost: 180_000,
        status: 'active',
      },
    ],
    isActive: true,
    isFeatured: true,
    isCustomizable: true,
  },
  {
    id: 'flower_box_premium',
    productId: 'BOX-000001',
    category: 'Flower Boxes',
    material: 'fresh',
    name: 'Flower Box – Premium',
    description: 'Premium box arrangement with imported roses.',
    variants: [
      {
        id: 'flower_box_premium_std',
        sku: 'BOX-FRE-FBP-STD-001',
        size: 'Standard',
        price: 450_000,
        cost: 260_000,
        status: 'active',
      },
    ],
    originalPriceIdr: 520_000,
    promoLabel: '-13%',
    isActive: true,
    isFeatured: true,
    isCustomizable: true,
  },
  {
    id: 'sunflower_bouquet',
    productId: 'BOQ-000002',
    category: 'Bouquets',
    material: 'fresh',
    name: 'Sunflower Bouquet',
    description: 'Bright sunflowers with eucalyptus filler.',
    variants: [
      {
        id: 'sunflower_bouquet_std',
        sku: 'BOQ-FRE-SB-STD-001',
        size: 'Standard',
        price: 180_000,
        cost: 90_000,
        status: 'active',
      },
    ],
    originalPriceIdr: 220_000,
    promoLabel: 'Promo',
    isActive: true,
    isCustomizable: true,
  },
  {
    id: 'artificial_orchid_arrangement',
    productId: 'VAS-000002',
    category: 'Flower Vases',
    material: 'artificial',
    name: 'Artificial Orchid Arrangement',
    description: 'Long-lasting silk orchid centerpiece.',
    variants: [
      {
        id: 'artificial_orchid_arrangement_std',
        sku: 'VAS-ART-AOA-STD-001',
        size: 'Standard',
        price: 300_000,
        cost: 150_000,
        status: 'active',
      },
    ],
    isActive: true,
    isCustomizable: false,
  },
  {
    id: 'standing_flower_grand',
    productId: 'STD-000001',
    category: 'Standing Flowers',
    material: 'fresh',
    name: 'Standing Flower – Grand Opening',
    description: 'Tall standing flower arrangement for openings and events.',
    variants: [
      {
        id: 'standing_flower_grand_l',
        sku: 'STD-FRE-SFG-L-001',
        size: 'Large',
        price: 850_000,
        cost: 450_000,
        status: 'active',
      },
    ],
    isActive: true,
    isCustomizable: false,
  },
]

export const useCatalogStore = create<CatalogStoreState>((set, get) => ({
  products: SEED_PRODUCTS,
  deletedProductIds: [],
  categories: SEED_CATEGORIES,

  addCategory: (name) => {
    const trimmed = name.trim()
    if (!trimmed) return { ok: false, reason: 'Category name is required.' }

    const { categories } = get()
    const collision = categories.some(
      (category) => category.name.toLowerCase() === trimmed.toLowerCase(),
    )
    if (collision) return { ok: false, reason: `"${trimmed}" already exists.` }

    const prefix = generateCategoryPrefix(
      trimmed,
      categories.map((category) => category.prefix),
    )
    set((state) => ({
      categories: [...state.categories, { id: uuid(), name: trimmed, prefix }],
    }))
    return { ok: true }
  },

  renameCategory: (id, name) => {
    const trimmed = name.trim()
    if (!trimmed) return { ok: false, reason: 'Category name is required.' }

    const { categories } = get()
    const collision = categories.some(
      (category) => category.id !== id && category.name.toLowerCase() === trimmed.toLowerCase(),
    )
    if (collision) return { ok: false, reason: `"${trimmed}" already exists.` }

    const target = categories.find((category) => category.id === id)
    if (!target) return { ok: false, reason: 'Category not found.' }
    const previousName = target.name

    set((state) => ({
      categories: state.categories.map((category) =>
        category.id === id ? { ...category, name: trimmed } : category,
      ),
      // Existing products keep referring to the category by name, so a
      // rename must update them too — the permanent prefix is untouched.
      products: state.products.map((product) =>
        product.category === previousName ? { ...product, category: trimmed } : product,
      ),
    }))
    return { ok: true }
  },

  deleteCategory: (id) => {
    const { categories, products } = get()
    const target = categories.find((category) => category.id === id)
    if (!target) return { ok: false, reason: 'Category not found.' }

    const inUse = products.some((product) => product.category === target.name)
    if (inUse) {
      return {
        ok: false,
        reason: `"${target.name}" is still used by one or more products. Move or delete them first.`,
      }
    }

    set((state) => ({
      categories: state.categories.filter((category) => category.id !== id),
    }))
    return { ok: true }
  },

  addProduct: (product) =>
    set((state) => {
      const categoryConfig = state.categories.find((c) => c.name === product.category)
      const prefix = categoryConfig?.prefix ?? generateCategoryPrefix(product.category, [])
      return {
        products: [
          ...state.products,
          buildProduct(
            product,
            prefix,
            allProductIds(state.products, state.deletedProductIds),
            allSkus(state.products),
          ),
        ],
      }
    }),

  updateProduct: (productId, patch) =>
    set((state) => {
      // Product ID and internal id are assigned once and never accepted from a patch.
      const safePatch = { ...patch }

      return {
        products: state.products.map((product) => {
          if (product.id !== productId) return product
          const { variants: variantPatch, ...rest } = safePatch
          const merged: CatalogProduct = { ...product, ...rest }

          // If variants were replaced/added without a SKU (e.g. a new size
          // added in the edit form), generate one; existing SKUs on
          // unchanged variants are preserved as-is (read-only after creation).
          if (variantPatch) {
            const skusInUse = allSkus(state.products).filter(
              (sku) => !product.variants.some((v) => v.sku === sku),
            )
            const categoryPrefix =
              state.categories.find((c) => c.name === merged.category)?.prefix ??
              generateCategoryPrefix(merged.category, [])
            merged.variants = variantPatch.map((variant) => {
              if (variant.sku) {
                skusInUse.push(variant.sku)
                return { ...variant, id: variant.id ?? uuid(), sku: variant.sku }
              }
              const sku = generateSku(
                categoryPrefix,
                merged.material,
                merged.name,
                variant.size,
                skusInUse,
              )
              skusInUse.push(sku)
              return { ...variant, id: variant.id ?? uuid(), sku }
            })
          }

          return merged
        }),
      }
    }),

  setProductActive: (productId, isActive) =>
    set((state) => ({
      products: state.products.map((product) =>
        product.id === productId ? { ...product, isActive } : product,
      ),
    })),

  setProductsActive: (productIds, isActive) => {
    const idSet = new Set(productIds)
    set((state) => ({
      products: state.products.map((product) =>
        idSet.has(product.id) ? { ...product, isActive } : product,
      ),
    }))
  },

  deleteProducts: (productIds) => {
    const idSet = new Set(productIds)
    set((state) => {
      const removed = state.products.filter((product) => idSet.has(product.id))
      return {
        products: state.products.filter((product) => !idSet.has(product.id)),
        // Product ID sequence numbers are never reused, even after deletion.
        deletedProductIds: [
          ...state.deletedProductIds,
          ...removed.map((product) => product.productId),
        ],
      }
    })
  },

  importCsv: (csvText) => {
    const categoryNames = get().categories.map((category) => category.name)
    const { rows, errors } = parseCatalogCsv(csvText, categoryNames)
    const summary: CsvImportSummary = {
      createdProducts: 0,
      updatedProducts: 0,
      createdVariants: 0,
      updatedVariants: 0,
      errors,
    }

    set((state) => {
      let products = [...state.products]
      const deletedProductIds = state.deletedProductIds
      const touchedProducts = new Set<string>()
      const prefixForCategory = (category: string): string =>
        state.categories.find((c) => c.name === category)?.prefix ??
        generateCategoryPrefix(category, [])

      for (const row of rows) {
        const key = productMatchKey(row.category, row.material, row.productName)
        const existingIndex = products.findIndex(
          (product) =>
            productMatchKey(product.category, product.material, product.name) === key,
        )

        if (existingIndex === -1) {
          // Create new product + first variant.
          const newProduct = buildProduct(
            {
              category: row.category,
              material: row.material as CatalogMaterial,
              name: row.productName,
              isActive: true,
              variants: [
                {
                  size: row.size,
                  price: row.price,
                  status: 'active',
                },
              ],
            },
            prefixForCategory(row.category),
            allProductIds(products, deletedProductIds),
            allSkus(products),
          )
          products = [...products, newProduct]
          summary.createdProducts += 1
          summary.createdVariants += 1
          touchedProducts.add(newProduct.id)
          continue
        }

        const existing = products[existingIndex]
        if (!touchedProducts.has(existing.id)) {
          summary.updatedProducts += 1
          touchedProducts.add(existing.id)
        }

        const variantIndex = existing.variants.findIndex(
          (variant) => variant.size.toLowerCase() === row.size.toLowerCase(),
        )

        if (variantIndex === -1) {
          const sku = generateSku(
            prefixForCategory(existing.category),
            existing.material,
            existing.name,
            row.size,
            allSkus(products),
          )
          const newVariant: CatalogVariant = {
            id: uuid(),
            sku,
            size: row.size,
            price: row.price,
            status: 'active',
          }
          const updated = { ...existing, variants: [...existing.variants, newVariant] }
          products = products.map((product, index) =>
            index === existingIndex ? updated : product,
          )
          summary.createdVariants += 1
        } else {
          const updatedVariant = {
            ...existing.variants[variantIndex],
            price: row.price,
          }
          const updated = {
            ...existing,
            variants: existing.variants.map((variant, index) =>
              index === variantIndex ? updatedVariant : variant,
            ),
          }
          products = products.map((product, index) =>
            index === existingIndex ? updated : product,
          )
          summary.updatedVariants += 1
        }
      }

      return { products }
    })

    return summary
  },

  exportCsv: () => exportCatalogCsv(get().products),
}))

export type { CatalogProduct, CatalogVariant, CatalogCategoryConfig } from './catalogStoreTypes'
