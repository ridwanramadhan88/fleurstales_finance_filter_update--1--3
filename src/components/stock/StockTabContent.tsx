/**
 * @file StockTabContent.tsx
 * @description Inventory sub-tab content inside the merged Product tab.
 * Structure:
 * 1. Overview — StockSummaryCards.
 * 2. Filter category — StockFiltersBar (status + category).
 * 3. Simple list — StockItemRow per item (no inline controls).
 * 4. Add item — opens StockItemFormSheet in create mode.
 * 5. Manage (bulk) — select rows, Archive / Delete in bulk via BulkActionBar.
 * 6. Row tap — opens StockItemDetailSheet with full info + Edit.
 *
 * Data flow: stockStore (data) → stockDomain (logic) → UI (this file).
 */

import type { FC } from 'react'
import { useMemo, useState } from 'react'
import type { BranchFilter } from '../../types/orders'
import { useStockStore } from '../../store/stockStore'
import type { StockItem } from '../../store/stockStore'
import { useUserStore } from '../../store/userStore'
import { StockSummaryCards } from './StockSummaryCards'
import {
  StockFiltersBar,
  type StockStatusFilter,
  type StockTypeFilter,
} from './StockFiltersBar'
import { StockItemRow } from './StockItemRow'
import { StockItemDetailSheet } from './StockItemDetailSheet'
import { StockItemFormSheet } from './StockItemFormSheet'
import { BulkActionBar } from '../product/BulkActionBar'
import { getBranchStockContext } from '../../domain/stockDomain'
import { canEditSection } from '../../config/permissions'
import { ListPlus, ListChecks } from 'lucide-react'

/**
 * @description Props for the StockTabContent component.
 */
export interface StockTabContentProps {
  /** Active branch context from the main layout. */
  activeBranch: BranchFilter
  /** Search query owned by the main top bar (matches item name). */
  searchQuery?: string
  /** Handler fired when the search query should change (desktop filter bar). */
  onSearchQueryChange?: (value: string) => void
}

/**
 * @description Main Inventory content wired to the stock store.
 */
export const StockTabContent: FC<StockTabContentProps> = ({
  activeBranch,
  searchQuery = '',
  onSearchQueryChange,
}) => {
  const [statusFilter, setStatusFilter] = useState<StockStatusFilter>('all')
  const [typeFilter, setTypeFilter] = useState<StockTypeFilter>('all')

  /** Controls the add/edit product sheet. */
  const [sheetTarget, setSheetTarget] = useState<StockItem | 'new' | null>(
    null,
  )
  /** Item currently shown in the detail sheet, if any. */
  const [detailItemId, setDetailItemId] = useState<string | null>(null)
  /** Bulk-manage mode + current selection. */
  const [manageMode, setManageMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  const actorName = useUserStore((state) => state.name)
  const userRole = useUserStore((state) => state.role)
  const canEdit = canEditSection(userRole, 'stock')

  const items = useStockStore((state) => state.items)
  const transfers = useStockStore((state) => state.transfers)
  const events = useStockStore((state) => state.events)
  const requestTransfer = useStockStore((state) => state.requestTransfer)
  const updateTransferStatus = useStockStore(
    (state) => state.updateTransferStatus,
  )
  const recordLossOrWriteOff = useStockStore(
    (state) => state.recordLossOrWriteOff,
  )
  const addItem = useStockStore((state) => state.addItem)
  const updateItem = useStockStore((state) => state.updateItem)
  const archiveItems = useStockStore((state) => state.archiveItems)
  const deleteItems = useStockStore((state) => state.deleteItems)

  /**
   * @description Branch-scoped stock context and filtered items from the domain layer.
   */
  const {
    branchItems,
    branchTransfers,
    branchEvents,
    filteredItems,
  } = useMemo(
    () =>
      getBranchStockContext({
        items,
        transfers,
        events,
        branch: activeBranch,
        statusFilter,
        typeFilter,
        searchQuery,
      }),
    [items, transfers, events, activeBranch, statusFilter, typeFilter, searchQuery],
  )

  const nonArchivedBranchItems = useMemo(
    () => branchItems.filter((item) => !item.isArchived),
    [branchItems],
  )

  const detailItem = detailItemId
    ? (items.find((item) => item.id === detailItemId) ?? null)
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
    filteredItems.length > 0 && selectedIds.size === filteredItems.length

  const toggleSelectAll = () => {
    setSelectedIds(allSelected ? new Set() : new Set(filteredItems.map((item) => item.id)))
  }

  const handleBulkArchive = (archived: boolean) => {
    archiveItems(Array.from(selectedIds), archived)
    setSelectedIds(new Set())
  }

  const handleBulkDelete = () => {
    const count = selectedIds.size
    if (count === 0) return
    const confirmed = window.confirm(
      `Delete ${count} item${count === 1 ? '' : 's'}? This can't be undone.`,
    )
    if (!confirmed) return
    deleteItems(Array.from(selectedIds))
    setSelectedIds(new Set())
  }

  const branchLabel = activeBranch === 'All' ? 'All branches' : activeBranch
  const showingArchivedView = statusFilter === 'archived'

  return (
    <section className="space-y-3">
      {/* 1. Overview */}
      <StockSummaryCards
        items={nonArchivedBranchItems}
        transfers={branchTransfers}
        onSelectStatus={setStatusFilter}
      />

      {/* 2. Filter type (+ status) */}
      <StockFiltersBar
        branchLabel={branchLabel}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        typeFilter={typeFilter}
        onTypeFilterChange={setTypeFilter}
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
      />

      {/* Toolbar: item count, Manage toggle, Add item */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Showing {filteredItems.length} of {nonArchivedBranchItems.length} items
          {showingArchivedView && ' (archived)'}
        </p>
        {canEdit && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleManageMode}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${
                manageMode
                  ? 'bg-foreground text-white shadow-ios-sm'
                  : 'border border-border bg-card text-muted-foreground hover:bg-accent'
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" />
              {manageMode ? 'Done' : 'Manage'}
            </button>
            <button
              type="button"
              onClick={() => setSheetTarget('new')}
              className="inline-flex items-center gap-1.5 cursor-pointer rounded-full bg-primary px-4 py-2 text-sm font-medium text-white shadow-ios-sm hover:bg-primary/90"
            >
              <ListPlus className="h-3.5 w-3.5" />
              Add item
            </button>
          </div>
        )}
      </div>

      {/* 5. Bulk manage toolbar */}
      {manageMode && (
        <BulkActionBar
          selectedCount={selectedIds.size}
          totalCount={filteredItems.length}
          allSelected={allSelected}
          onToggleSelectAll={toggleSelectAll}
          onArchive={!showingArchivedView ? () => handleBulkArchive(true) : undefined}
          onUnarchive={showingArchivedView ? () => handleBulkArchive(false) : undefined}
          onDelete={handleBulkDelete}
          onDone={toggleManageMode}
        />
      )}

      {/* 3. Simple item list */}
      <section aria-label="Stock items" className="space-y-2">
        {filteredItems.length === 0 ? (
          <p className="rounded-lg bg-card px-3 py-3 text-xs text-muted-foreground ring-1 ring-border/60">
            No stock items match these filters. Try changing status, category, or search.
          </p>
        ) : (
          <div className="space-y-1.5">
            {filteredItems.map((item) => (
              <StockItemRow
                key={item.id}
                item={item}
                transfers={branchTransfers.filter(
                  (transfer) => transfer.itemId === item.id,
                )}
                manageMode={manageMode}
                selected={selectedIds.has(item.id)}
                onToggleSelect={() => toggleSelect(item.id)}
                onOpenDetail={() => setDetailItemId(item.id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* 6. Detail sheet */}
      <StockItemDetailSheet
        open={detailItemId !== null}
        item={detailItem}
        transfers={
          detailItem
            ? branchTransfers.filter((transfer) => transfer.itemId === detailItem.id)
            : []
        }
        events={
          detailItem
            ? branchEvents.filter((event) => event.itemId === detailItem.id)
            : []
        }
        onClose={() => setDetailItemId(null)}
        onRequestTransfer={({ itemId, fromBranch, toBranch, quantity }) =>
          requestTransfer({ itemId, fromBranch, toBranch, quantity, actor: actorName })
        }
        onAdvanceTransferStatus={(transferId) =>
          updateTransferStatus({ transferId, status: 'in_transit', actor: actorName })
        }
        onRecordLoss={({ itemId, quantity, kind, reason }) =>
          recordLossOrWriteOff({ itemId, quantity, kind, reason, actor: actorName })
        }
        onEditRequest={() => {
          if (detailItem) setSheetTarget(detailItem)
          setDetailItemId(null)
        }}
        onToggleArchive={(isArchived) => {
          if (detailItem) archiveItems([detailItem.id], isArchived)
        }}
        canEdit={canEdit}
      />

      {/* 4. Add / edit item popup */}
      <StockItemFormSheet
        open={sheetTarget !== null}
        onClose={() => setSheetTarget(null)}
        // Creating/editing a stock item always needs one real branch, even
        // while viewing the 'All' rollup — default to Kedamaian in that case.
        activeBranch={activeBranch === 'All' ? 'Kedamaian' : activeBranch}
        item={sheetTarget !== 'new' ? sheetTarget : null}
        onCreate={(params) => addItem(params)}
        onUpdate={(params) => {
          const { itemId, ...patch } = params
          updateItem(itemId, patch)
        }}
      />
    </section>
  )
}

export default StockTabContent
