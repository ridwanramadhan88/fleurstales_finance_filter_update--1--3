/**
 * @file CatalogTabContent.tsx
 * @description Product Catalog sub-tab content inside the merged Product tab.
 * Structure:
 * 1. Overview — simple stat row (total, active, featured, promo).
 * 2. Filter category — CatalogFiltersBar (search + status + category).
 * 3. Simple list — CatalogProductRow per product (no inline controls).
 * 4. Add item — opens CatalogItemFormSheet in create mode (with image drop input).
 * 5. Manage (bulk) — select rows, Archive / Delete in bulk via BulkActionBar.
 * 6. Row tap — opens CatalogProductDetailSheet with full info + Edit.
 *
 * Data flow: catalogStore (data) → catalogDomain (filter/search logic) → UI (this file).
 */

import type { ChangeEvent, FC } from 'react'
import { useMemo, useRef, useState } from 'react'
import { useCatalogStore } from '../../store/catalogStore'
import type { CatalogProduct } from '../../store/catalogStoreTypes'
import { useUserStore } from '../../store/userStore'
import { canEditSection } from '../../config/permissions'
import {
  filterCatalogProducts,
  getAvailableCategories,
  getAvailableSubCategories,
  getCatalogOverviewStats,
  sortCatalogProducts,
  type CatalogCategoryFilter,
  type CatalogSortOption,
  type CatalogStatusFilter,
  type CatalogSubCategoryFilter,
} from '../../domain/catalogDomain'
import { CatalogFiltersBar } from './CatalogFiltersBar'
import { CatalogProductRow } from './CatalogProductRow'
import { CatalogProductDetailSheet } from './CatalogProductDetailSheet'
import { CatalogItemFormSheet } from './CatalogItemFormSheet'
import { BulkActionBar } from '../product/BulkActionBar'
import { ListPlus, ListChecks, Download, Upload, MoreHorizontal, FileText, Tags, Sparkles } from 'lucide-react'
import { CatalogCategoriesDialog } from './CatalogCategoriesDialog'
import { CatalogPromoFeatureDialog } from './CatalogPromoFeatureDialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'
import { toast } from '../../hooks/use-toast'
import { buildCatalogCsvTemplate } from '../../domain/catalogCsvDomain'

const currencyFormatter = new Intl.NumberFormat('id-ID')

/** Triggers a browser download of a CSV string (same pattern as Reports export). */
const downloadCsv = (filename: string, csv: string) => {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * @description Props for the CatalogTabContent component.
 */
export interface CatalogTabContentProps {
  /**
   * Search query owned by the main top bar (see TopBar / Home), so search
   * for products lives in one global place instead of a per-tab field.
   */
  searchQuery: string
  /** Handler fired when the search query should change, e.g. via "Clear filters". */
  onSearchQueryChange: (value: string) => void
}

export const CatalogTabContent: FC<CatalogTabContentProps> = ({
  searchQuery,
  onSearchQueryChange,
}) => {
  const products = useCatalogStore((state) => state.products)
  const addProduct = useCatalogStore((state) => state.addProduct)
  const updateProduct = useCatalogStore((state) => state.updateProduct)
  const setProductActive = useCatalogStore((state) => state.setProductActive)
  const setProductsActive = useCatalogStore((state) => state.setProductsActive)
  const deleteProducts = useCatalogStore((state) => state.deleteProducts)
  const importCsv = useCatalogStore((state) => state.importCsv)
  const exportCsv = useCatalogStore((state) => state.exportCsv)
  const categories = useCatalogStore((state) => state.categories)
  const csvInputRef = useRef<HTMLInputElement | null>(null)

  const userRole = useUserStore((state) => state.role)
  const canEdit = canEditSection(userRole, 'catalog')

  const [statusFilter, setStatusFilter] = useState<CatalogStatusFilter>('active')
  const [categoryFilter, setCategoryFilter] = useState<CatalogCategoryFilter>('all')
  const [subCategoryFilter, setSubCategoryFilter] =
    useState<CatalogSubCategoryFilter>('all')
  const [sortOption, setSortOption] = useState<CatalogSortOption>('name_asc')
  const [sheetTarget, setSheetTarget] = useState<CatalogProduct | 'new' | null>(
    null,
  )
  const [detailProductId, setDetailProductId] = useState<string | null>(null)
  const [manageMode, setManageMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [categoriesDialogOpen, setCategoriesDialogOpen] = useState(false)
  const [promoFeatureDialogOpen, setPromoFeatureDialogOpen] = useState(false)
  const [quickFilter, setQuickFilter] = useState<'featured' | 'promo' | null>(null)

  const overview = useMemo(() => getCatalogOverviewStats(products), [products])

  const categoryNames = useMemo(() => categories.map((category) => category.name), [categories])

  const availableCategories = useMemo(
    () => getAvailableCategories(products, categoryNames),
    [products, categoryNames],
  )
  const availableSubCategories = useMemo(
    () => getAvailableSubCategories(products, categoryFilter),
    [products, categoryFilter],
  )

  const filteredProducts = useMemo(() => {
    const filtered = filterCatalogProducts(products, {
      category: categoryFilter,
      subCategory: subCategoryFilter,
      query: searchQuery,
      status: statusFilter,
    })
    const quickFiltered =
      quickFilter === 'featured'
        ? filtered.filter((product) => product.isFeatured)
        : quickFilter === 'promo'
          ? filtered.filter((product) => Boolean(product.promoLabel))
          : filtered
    return sortCatalogProducts(quickFiltered, sortOption)
  }, [
    products,
    categoryFilter,
    subCategoryFilter,
    searchQuery,
    statusFilter,
    sortOption,
    quickFilter,
  ])

  /** Toggles a stat-card quick filter; re-clicking the active one clears it. */
  const handleQuickFilterToggle = (filter: 'featured' | 'promo') => {
    setQuickFilter((previous) => (previous === filter ? null : filter))
    setStatusFilter('active')
  }

  const detailProduct = detailProductId
    ? (products.find((product) => product.id === detailProductId) ?? null)
    : null

  const toggleManageMode = () => {
    setManageMode((previous) => !previous)
    setSelectedIds(new Set())
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const allSelected =
    filteredProducts.length > 0 && selectedIds.size === filteredProducts.length

  const toggleSelectAll = () => {
    setSelectedIds(
      allSelected ? new Set() : new Set(filteredProducts.map((product) => product.id)),
    )
  }

  const handleBulkActive = (isActive: boolean) => {
    setProductsActive(Array.from(selectedIds), isActive)
    setSelectedIds(new Set())
  }

  const handleBulkDelete = () => {
    const count = selectedIds.size
    if (count === 0) return
    const confirmed = window.confirm(
      `Delete ${count} product${count === 1 ? '' : 's'}? This can't be undone.`,
    )
    if (!confirmed) return
    deleteProducts(Array.from(selectedIds))
    setSelectedIds(new Set())
  }

  const showingArchivedView = statusFilter === 'archived'

  const handleExportCsv = () => {
    downloadCsv('fleurstales-catalog.csv', exportCsv())
  }

  const handleDownloadTemplate = () => {
    downloadCsv('fleurstales-catalog-template.csv', buildCatalogCsvTemplate(categoryNames))
  }

  const handleImportFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    file.text().then((text) => {
      const summary = importCsv(text)
      if (summary.errors.length > 0) {
        toast({
          description: `Imported with ${summary.errors.length} row error(s): ${summary.errors
            .slice(0, 2)
            .map((error) => `Row ${error.row}: ${error.message}`)
            .join('; ')}`,
        })
      } else {
        toast({
          description: `Imported: ${summary.createdProducts} new product(s), ${summary.updatedProducts} updated, ${summary.createdVariants} new variant(s), ${summary.updatedVariants} variant(s) updated.`,
        })
      }
    })
  }

  return (
    <div className="space-y-3 pb-6">
      {/* 1. Overview */}
      <section aria-label="Catalog overview">
        <header className="mb-2">
          <h2 className="text-xs font-semibold text-muted-foreground">
            Catalog overview
          </h2>
        </header>
        <div className="grid grid-cols-2 gap-3 min-[420px]:gap-4 sm:grid-cols-4">
          <div className="rounded-lg bg-muted px-4 py-3">
            <p className="text-2xs font-semibold text-muted-foreground/70">
              Total products
            </p>
            <p className="mt-1.5 text-2xl font-semibold text-foreground">
              {overview.totalProducts}
            </p>
          </div>
          <div className="rounded-lg bg-muted px-4 py-3">
            <p className="text-2xs font-semibold text-muted-foreground/70">
              Active
            </p>
            <p className="mt-1.5 text-2xl font-semibold text-foreground">
              {overview.activeCount}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleQuickFilterToggle('featured')}
            aria-pressed={quickFilter === 'featured'}
            className={`tap-scale rounded-lg px-4 py-3 text-left transition ${
              quickFilter === 'featured'
                ? 'bg-primary/10 ring-1 ring-primary/40'
                : 'bg-muted hover:bg-accent'
            }`}
          >
            <p className="text-2xs font-semibold text-muted-foreground/70">
              Featured
            </p>
            <p className="mt-1.5 text-2xl font-semibold text-foreground">
              {overview.featuredCount}
            </p>
          </button>
          <button
            type="button"
            onClick={() => handleQuickFilterToggle('promo')}
            aria-pressed={quickFilter === 'promo'}
            className={`tap-scale rounded-lg px-4 py-3 text-left transition ${
              quickFilter === 'promo'
                ? 'bg-primary/10 ring-1 ring-primary/40'
                : 'bg-muted hover:bg-accent'
            }`}
          >
            <p className="text-2xs font-semibold text-muted-foreground/70">
              On promo
            </p>
            <p className="mt-1.5 text-2xl font-semibold text-foreground">
              {overview.promoCount}
            </p>
          </button>
        </div>
        {quickFilter && (
          <button
            type="button"
            onClick={() => setQuickFilter(null)}
            className="tap-scale mt-2 inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-2xs font-medium text-foreground/80 hover:text-foreground"
          >
            Showing {quickFilter === 'featured' ? 'featured' : 'on promo'} products only · Clear
          </button>
        )}
      </section>

      {/* 2. Filters */}
      <CatalogFiltersBar
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        categoryFilter={categoryFilter}
        onCategoryFilterChange={(value) => {
          setCategoryFilter(value)
          setSubCategoryFilter('all')
        }}
        availableCategories={availableCategories}
        subCategoryFilter={subCategoryFilter}
        onSubCategoryFilterChange={setSubCategoryFilter}
        availableSubCategories={availableSubCategories}
        sortOption={sortOption}
        onSortOptionChange={setSortOption}
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
      />

      {/* Toolbar: count, Manage toggle, Add item */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          {filteredProducts.length} product{filteredProducts.length === 1 ? '' : 's'}
        </p>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleImportFile}
            />

            {manageMode ? (
              <button
                type="button"
                onClick={toggleManageMode}
                className="tap-scale inline-flex items-center gap-1.5 rounded-full bg-foreground px-3 py-2 text-xs font-medium text-white transition"
              >
                <ListChecks className="h-3.5 w-3.5" />
                Done
              </button>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="More catalog actions"
                    className="tap-scale inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition hover:text-foreground"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => csvInputRef.current?.click()}>
                    <Upload className="mr-2 h-3.5 w-3.5" />
                    Import CSV
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleExportCsv}>
                    <Download className="mr-2 h-3.5 w-3.5" />
                    Export CSV
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleDownloadTemplate}>
                    <FileText className="mr-2 h-3.5 w-3.5" />
                    Download CSV template
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setCategoriesDialogOpen(true)}>
                    <Tags className="mr-2 h-3.5 w-3.5" />
                    Manage categories
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setPromoFeatureDialogOpen(true)}>
                    <Sparkles className="mr-2 h-3.5 w-3.5" />
                    Promo & feature list
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={toggleManageMode}>
                    <ListChecks className="mr-2 h-3.5 w-3.5" />
                    Manage
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {!manageMode && (
              <button
                type="button"
                onClick={() => setSheetTarget('new')}
                className="tap-scale inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-white shadow-ios-sm hover:bg-primary/90"
              >
                <ListPlus className="h-3.5 w-3.5" />
                Add item
              </button>
            )}
          </div>
        )}
      </div>

      {/* 5. Bulk manage toolbar */}
      {manageMode && (
        <BulkActionBar
          selectedCount={selectedIds.size}
          totalCount={filteredProducts.length}
          allSelected={allSelected}
          onToggleSelectAll={toggleSelectAll}
          onArchive={!showingArchivedView ? () => handleBulkActive(false) : undefined}
          onUnarchive={showingArchivedView ? () => handleBulkActive(true) : undefined}
          onDelete={handleBulkDelete}
          onDone={toggleManageMode}
        />
      )}

      {/* 3. Simple product list */}
      <section aria-label="Catalog products" className="space-y-1.5">
        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg bg-card px-3 py-6 text-center ring-1 ring-border/60">
            <p className="text-xs text-muted-foreground">
              No products match these filters. Try a different search or category.
            </p>
            <button
              type="button"
              onClick={() => {
                onSearchQueryChange('')
                setCategoryFilter('all')
                setSubCategoryFilter('all')
                setStatusFilter('active')
              }}
              className="tap-scale rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
            >
              Clear filters
            </button>
          </div>
        ) : (
          filteredProducts.map((product) => (
            <CatalogProductRow
              key={product.id}
              product={product}
              formatter={currencyFormatter}
              manageMode={manageMode}
              selected={selectedIds.has(product.id)}
              onToggleSelect={() => toggleSelect(product.id)}
              onOpenDetail={() => setDetailProductId(product.id)}
            />
          ))
        )}
      </section>

      {/* 6. Detail sheet */}
      <CatalogProductDetailSheet
        open={detailProductId !== null}
        product={detailProduct}
        formatter={currencyFormatter}
        onClose={() => setDetailProductId(null)}
        onEditRequest={() => {
          if (detailProduct) setSheetTarget(detailProduct)
          setDetailProductId(null)
        }}
        onToggleActive={(isActive) => {
          if (detailProduct) setProductActive(detailProduct.id, isActive)
        }}
        canEdit={canEdit}
      />

      {/* 4. Add / edit product popup */}
      <CatalogItemFormSheet
        open={sheetTarget !== null}
        onClose={() => setSheetTarget(null)}
        product={sheetTarget !== 'new' ? sheetTarget : null}
        categoryOptions={categoryNames}
        onCreate={(params) => addProduct(params)}
        onUpdate={({ productId, ...patch }) => updateProduct(productId, patch)}
      />

      {/* Manage categories dialog */}
      <CatalogCategoriesDialog
        open={categoriesDialogOpen}
        onClose={() => setCategoriesDialogOpen(false)}
      />

      {/* Promo & feature list dialog */}
      <CatalogPromoFeatureDialog
        open={promoFeatureDialogOpen}
        onClose={() => setPromoFeatureDialogOpen(false)}
      />
    </div>
  )
}

export default CatalogTabContent
