/**
 * @file BulkActionBar.tsx
 * @description Shared toolbar shown when "Manage" mode is active on a list
 * (Inventory or Product Catalog). Surfaces the current selection count and
 * bulk actions (Archive/Unarchive, Delete). Kept generic/presentational so
 * both Stock and Catalog can reuse it without duplicating markup.
 */

import type { FC } from 'react'
import { Archive, ArchiveRestore, Trash2, X } from 'lucide-react'

export interface BulkActionBarProps {
  /** Number of currently selected rows. */
  selectedCount: number
  /** Total rows in the current (filtered) view, for the "select all" label. */
  totalCount: number
  /** Whether every row in the current view is selected. */
  allSelected: boolean
  /** Toggles selecting all rows in the current view. */
  onToggleSelectAll: () => void
  /** Archives the current selection. Omit to hide the Archive action. */
  onArchive?: () => void
  /** Restores (unarchives) the current selection. Omit to hide. */
  onUnarchive?: () => void
  /** Permanently deletes the current selection. */
  onDelete: () => void
  /** Exits bulk-manage mode. */
  onDone: () => void
}

/**
 * @description Sticky-feeling inline toolbar for bulk operations on a list.
 */
export const BulkActionBar: FC<BulkActionBarProps> = ({
  selectedCount,
  totalCount,
  allSelected,
  onToggleSelectAll,
  onArchive,
  onUnarchive,
  onDelete,
  onDone,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xs bg-foreground px-3 py-2.5 text-white shadow-ios-sm">
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs font-medium">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={onToggleSelectAll}
            className="h-3.5 w-3.5 rounded-xs accent-white"
          />
          Select all ({totalCount})
        </label>
        <span className="text-2xs text-white/70">
          {selectedCount} selected
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        {onArchive && (
          <button
            type="button"
            onClick={onArchive}
            disabled={selectedCount === 0}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-white/90 transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Archive className="h-3.5 w-3.5" />
            Archive
          </button>
        )}
        {onUnarchive && (
          <button
            type="button"
            onClick={onUnarchive}
            disabled={selectedCount === 0}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-white/90 transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArchiveRestore className="h-3.5 w-3.5" />
            Unarchive
          </button>
        )}
        <button
          type="button"
          onClick={onDelete}
          disabled={selectedCount === 0}
          className="inline-flex items-center gap-1 rounded-full bg-destructive/90 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-destructive disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete
        </button>
        <button
          type="button"
          onClick={onDone}
          aria-label="Exit manage mode"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-white/80 transition hover:bg-white/15"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

export default BulkActionBar
