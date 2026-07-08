/**
 * @file CatalogFiltersBar.tsx
 * @description Catalog's filter card: a "FILTERS" header row (search on
 * desktop + sort + the archived/all overflow menu), category as a
 * horizontally scrollable chip row, and a flower-type dropdown stacked
 * directly underneath it (only shown when relevant). On mobile/tablet,
 * search instead lives in the main top bar (see TopBar / CatalogTabContent).
 */

import type { FC } from 'react'
import { ArrowDownUp, Layers, MoreHorizontal } from 'lucide-react'
import type { CatalogCategory, CatalogMaterial } from '../../store/catalogStoreTypes'
import {
  CATALOG_SORT_LABELS,
  type CatalogCategoryFilter,
  type CatalogSortOption,
  type CatalogStatusFilter,
  type CatalogSubCategoryFilter,
} from '../../domain/catalogDomain'
import { FilterChip } from '../ui/chip'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'
import { FiltersBarShell, FiltersSearchInput } from '../ui/filters-bar-shell'

const SUBCATEGORY_LABELS: Record<CatalogMaterial, string> = {
  fresh: 'Fresh',
  artificial: 'Artificial',
}

const SORT_OPTIONS: CatalogSortOption[] = [
  'name_asc',
  'name_desc',
  'price_asc',
  'price_desc',
  'featured_first',
]

const STATUS_MENU_OPTIONS: { id: CatalogStatusFilter; label: string }[] = [
  { id: 'active', label: 'Active products' },
  { id: 'archived', label: 'Archived products' },
  { id: 'all', label: 'All products' },
]

export interface CatalogFiltersBarProps {
  /** Omit to hide the status overflow menu entirely (e.g. public storefront). */
  statusFilter?: CatalogStatusFilter
  onStatusFilterChange?: (value: CatalogStatusFilter) => void
  categoryFilter: CatalogCategoryFilter
  onCategoryFilterChange: (value: CatalogCategoryFilter) => void
  availableCategories: CatalogCategory[]
  subCategoryFilter: CatalogSubCategoryFilter
  onSubCategoryFilterChange: (value: CatalogSubCategoryFilter) => void
  availableSubCategories: CatalogMaterial[]
  /** Omit to hide the sort control entirely (e.g. public storefront). */
  sortOption?: CatalogSortOption
  onSortOptionChange?: (value: CatalogSortOption) => void
  /**
   * Search query, shown inline here on desktop only (`lg:` and up); on
   * smaller screens the same query is edited from the main top bar instead.
   * Omit to hide the desktop search field entirely (e.g. public storefront).
   */
  searchQuery?: string
  onSearchQueryChange?: (value: string) => void
}

export const CatalogFiltersBar: FC<CatalogFiltersBarProps> = ({
  statusFilter,
  onStatusFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  availableCategories,
  subCategoryFilter,
  onSubCategoryFilterChange,
  availableSubCategories,
  sortOption,
  onSortOptionChange,
  searchQuery,
  onSearchQueryChange,
}) => {
  const isNonDefaultStatus = statusFilter !== undefined && statusFilter !== 'active'

  return (
    <FiltersBarShell
      ariaLabel="Catalog filters"
      middle={
        onSearchQueryChange && (
          <FiltersSearchInput
            value={searchQuery}
            onChange={onSearchQueryChange}
            placeholder="Search products, SKU..."
          />
        )
      }
      controls={
        <>
          {sortOption && onSortOptionChange && (
            <Select
              value={sortOption}
              onValueChange={(value) => onSortOptionChange(value as CatalogSortOption)}
            >
              <SelectTrigger
                className="h-9 w-auto gap-1.5 rounded-full border border-border bg-background px-3 py-0 text-xs font-medium shadow-ios-sm"
                aria-label="Sort products"
              >
                <ArrowDownUp className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {SORT_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {CATALOG_SORT_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {statusFilter && onStatusFilterChange && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="More product views"
                  className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition ${
                    isNonDefaultStatus
                      ? 'border-primary/30 bg-primary/10 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <MoreHorizontal className="h-4 w-4" />
                  {isNonDefaultStatus && (
                    <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-primary" />
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {STATUS_MENU_OPTIONS.map((option) => (
                  <DropdownMenuItem
                    key={option.id}
                    onClick={() => onStatusFilterChange(option.id)}
                    className={
                      statusFilter === option.id ? 'font-semibold text-foreground' : ''
                    }
                  >
                    {option.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </>
      }
    >
      {/* Category chips */}
      <div className="no-scrollbar flex min-w-0 justify-start gap-1.5 overflow-x-auto pb-0.5 sm:gap-2">
        <FilterChip
          active={categoryFilter === 'all'}
          onClick={() => onCategoryFilterChange('all')}
          className="shrink-0"
        >
          All
        </FilterChip>
        {availableCategories.map((category) => (
          <FilterChip
            key={category}
            active={categoryFilter === category}
            onClick={() => onCategoryFilterChange(category)}
            className="shrink-0"
          >
            {category}
          </FilterChip>
        ))}
      </div>

      {/* Flower type dropdown — stacked directly under category, and only
          shown when the current category actually has sub-types. */}
      {availableSubCategories.length > 0 && (
        <Select
          value={subCategoryFilter}
          onValueChange={(value) =>
            onSubCategoryFilterChange(value as CatalogSubCategoryFilter)
          }
        >
          <SelectTrigger className="h-9 w-full gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs shadow-ios-sm">
            <Layers className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <SelectValue placeholder="All types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {availableSubCategories.map((subCategory) => (
              <SelectItem key={subCategory} value={subCategory}>
                {SUBCATEGORY_LABELS[subCategory]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FiltersBarShell>
  )
}

export default CatalogFiltersBar
