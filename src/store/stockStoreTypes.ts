/**
 * @file stockStoreTypes.ts
 * @description Shared type definitions for the stock store, domain, and events.
 * Store modules only hold raw state and CRUD logic; these types are reused by
 * domain and orchestration layers to avoid circular dependencies.
 */

import type { BranchId } from '../types/orders'

/**
 * @description Supported stock product categories.
 */
export type StockCategory =
  | 'Arrangement'
  | 'Bouquet'
  | 'Flowers'
  | 'Supplies'
  | 'Other'

/**
 * @description Sub-category used only for Arrangement and Bouquet products,
 * indicating whether the flowers used are fresh or artificial.
 */
export type StockSubCategory = 'fresh_flower' | 'artificial_flower'

/**
 * @description Operational status of a stock item.
 */
export type StockItemStatus = 'active' | 'low' | 'expired' | 'in_transit'

/**
 * @description Freshness / risk level for perishable items.
 */
export type StockFreshness = 'fresh' | 'near_expiry' | 'expired'

/**
 * @description Status of a branch transfer.
 */
export type StockTransferStatus =
  | 'requested'
  | 'in_transit'
  | 'received'
  | 'cancelled'

/**
 * @description Single stock item as shown in the Stock view.
 */
export interface StockItem {
  /** Unique identifier for this stock line. */
  id: string
  /** Human-friendly product name (e.g. "White Rose"). */
  name: string
  /** Branch this stock physically belongs to. */
  branch: BranchId
  /** Logical grouping for filters. */
  category: StockCategory
  /** Fresh vs artificial flower, applicable only when category is Arrangement or Bouquet. */
  subCategory?: StockSubCategory
  /** Available (unreserved) quantity. */
  availableQty: number
  /** Reserved quantity (already tied to orders). */
  reservedQty: number
  /** Display unit (stems, bunches, rolls, etc.). */
  unit: string
  /** Threshold at or below which the item is considered low stock. */
  lowStockThreshold: number
  /** Whether freshness / expiry applies. */
  isPerishable: boolean
  /** Optional ISO date string representing expiry. */
  expiryDate?: string
  /** Whether this item has been archived (hidden from the active list, kept for history). */
  isArchived?: boolean
}

/**
 * @description Transfer record between branches for a specific stock item.
 */
export interface StockTransfer {
  id: string
  itemId: string
  fromBranch: BranchId
  toBranch: BranchId
  quantity: number
  status: StockTransferStatus
  createdAt: string
  updatedAt: string
  actor: string
}

/**
 * @description Types of stock loss / write-off events.
 */
export type StockEventKind = 'loss' | 'write_off' | 'expiry_adjustment' | 'sale'

/**
 * @description A single audit event for a stock item (loss, write-off, expiry).
 */
export interface StockEvent {
  id: string
  itemId: string
  kind: StockEventKind
  quantity: number
  reason: string
  actor: string
  createdAt: string
}
