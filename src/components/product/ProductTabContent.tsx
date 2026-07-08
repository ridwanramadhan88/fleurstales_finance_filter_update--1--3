/**
 * @file ProductTabContent.tsx
 * @description Main "Product" tab shell — the merged home for everything
 * related to catalog & stock. Replaces the old standalone "Stock" tab.
 *
 * Contains two sub-tabs:
 * - Inventory: branch-scoped stock levels, transfers, loss/write-off
 *   (previously StockTabContent, unchanged internally).
 * - Product Catalog: sellable product definitions, pricing, featured/promo
 *   flags (previously the standalone CatalogTabContent).
 *
 * The active sub-tab can be controlled externally (e.g. a dashboard
 * shortcut that wants to deep-link straight into "Product Catalog") or left
 * uncontrolled, defaulting to Inventory.
 */

import type { FC } from 'react'
import { useState } from 'react'
import { Boxes, BookOpen } from 'lucide-react'
import type { BranchFilter } from '../../types/orders'
import { StockTabContent } from '../stock/StockTabContent'
import { CatalogTabContent } from '../catalog/CatalogTabContent'

/**
 * @description Identifiers for the two sub-tabs inside the Product tab.
 */
export type ProductSubTabId = 'inventory' | 'catalog'

/**
 * @description Props for the ProductTabContent component.
 */
export interface ProductTabContentProps {
  /** Active branch context from the main layout, forwarded to Inventory. */
  activeBranch: BranchFilter
  /**
   * Optional controlled sub-tab value. When provided (together with
   * onSubTabChange), the parent owns which sub-tab is active — used so a
   * dashboard shortcut can deep-link straight into "Product Catalog".
   */
  activeSubTab?: ProductSubTabId
  /** Fires when the person switches sub-tabs, whether controlled or not. */
  onSubTabChange?: (tab: ProductSubTabId) => void
  /**
   * Search query owned by the main top bar. Applies to whichever sub-tab is
   * active: item name in Inventory, product name/SKU in Product Catalog.
   */
  searchQuery: string
  /** Handler fired when the search query should change. */
  onSearchQueryChange: (value: string) => void
}

/**
 * @description Merged Product tab: Inventory + Product Catalog under one
 * roof, so day-to-day stock ops and catalog/pricing management live in the
 * same place instead of being split across two top-level nav entries.
 */
export const ProductTabContent: FC<ProductTabContentProps> = ({
  activeBranch,
  activeSubTab,
  onSubTabChange,
  searchQuery,
  onSearchQueryChange,
}) => {
  // Falls back to internal state when the parent doesn't control the
  // sub-tab, so this component still works if mounted standalone.
  const [internalSubTab, setInternalSubTab] =
    useState<ProductSubTabId>('inventory')
  const currentSubTab = activeSubTab ?? internalSubTab

  const handleSubTabChange = (tab: ProductSubTabId) => {
    setInternalSubTab(tab)
    onSubTabChange?.(tab)
  }

  const subTabs: { id: ProductSubTabId; label: string; icon: FC<{ className?: string }> }[] = [
    { id: 'inventory', label: 'Inventory', icon: Boxes },
    { id: 'catalog', label: 'Catalog', icon: BookOpen },
  ]

  return (
    <section className="space-y-3 sm:space-y-4">
      {/* Sub-tab segmented control */}
      <div
        className="inline-flex w-full gap-1 rounded-full bg-muted p-1 sm:w-auto"
        role="tablist"
        aria-label="Product section"
      >
        {subTabs.map((tab) => {
          const Icon = tab.icon
          const isActive = tab.id === currentSubTab
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSubTabChange(tab.id)}
              className={`tap-scale inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-[-0.01em] transition-all sm:flex-none ${
                isActive
                  ? 'bg-card text-foreground shadow-ios-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {currentSubTab === 'inventory' && (
        <StockTabContent
          activeBranch={activeBranch}
          searchQuery={searchQuery}
          onSearchQueryChange={onSearchQueryChange}
        />
      )}

      {currentSubTab === 'catalog' && (
        <CatalogTabContent
          searchQuery={searchQuery}
          onSearchQueryChange={onSearchQueryChange}
        />
      )}
    </section>
  )
}

export default ProductTabContent
