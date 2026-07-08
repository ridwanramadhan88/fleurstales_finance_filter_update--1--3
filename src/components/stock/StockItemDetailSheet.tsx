/**
 * @file StockItemDetailSheet.tsx
 * @description Detail popup for a single stock item, opened by tapping a row
 * in the Inventory list. Shows full item info plus transfer / loss controls
 * (previously inline on the list card), and an Edit button that opens
 * StockItemFormSheet. Read-only when the role can't edit Stock.
 */

import type { FC, FormEvent } from 'react'
import { useState } from 'react'
import { ArrowRightLeft, AlertTriangle, Pencil, Archive, ArchiveRestore, X } from 'lucide-react'
import type {
  StockItem,
  StockTransfer,
  StockEvent,
  StockEventKind,
  StockTransferStatus,
} from '../../store/stockStore'
import {
  getActiveTransferForItem,
  getFreshnessStateForItem,
  getStockRiskLevel,
  getStockStatusGroup,
} from '../../domain/stockDomain'
import { useDismissableModal } from '../../hooks/useDismissableModal'

export interface StockItemDetailSheetProps {
  open: boolean
  item: StockItem | null
  transfers: StockTransfer[]
  events: StockEvent[]
  onClose: () => void
  onRequestTransfer: (params: {
    itemId: string
    fromBranch: StockItem['branch']
    toBranch: StockItem['branch']
    quantity: number
  }) => void
  onAdvanceTransferStatus: (transferId: string) => void
  onRecordLoss: (params: {
    itemId: string
    quantity: number
    kind: StockEventKind
    reason: string
  }) => void
  onEditRequest: () => void
  onToggleArchive: (isArchived: boolean) => void
  canEdit?: boolean
}

const subCategoryLabelMap: Record<
  NonNullable<StockItem['subCategory']>,
  string
> = {
  fresh_flower: 'Fresh flower',
  artificial_flower: 'Artificial flower',
}

/**
 * @description Full detail view + mutating controls for one stock item.
 */
export const StockItemDetailSheet: FC<StockItemDetailSheetProps> = ({
  open,
  item,
  transfers,
  events,
  onClose,
  onRequestTransfer,
  onAdvanceTransferStatus,
  onRecordLoss,
  onEditRequest,
  onToggleArchive,
  canEdit = true,
}) => {
  const [lossQty, setLossQty] = useState('0')
  const [lossReason, setLossReason] = useState('')

  useDismissableModal(open, onClose)

  if (!open || !item) return null

  const freshness = getFreshnessStateForItem(item)
  const statusGroup = getStockStatusGroup(item, transfers)
  const riskLevel = getStockRiskLevel(item, transfers)
  const activeTransfer = getActiveTransferForItem(item.id, transfers)

  const riskBadgeClass =
    riskLevel === 'red'
      ? 'bg-destructive/10 text-destructive ring-destructive/15'
      : riskLevel === 'yellow'
        ? 'bg-warning/10 text-warning ring-warning/15'
        : 'bg-success/10 text-success ring-success/15'

  const statusLabelMap: Record<typeof statusGroup, string> = {
    active: 'Active',
    low: 'Low stock',
    expired: 'Expired',
    in_transit: 'In transit',
  }
  const freshnessLabelMap: Record<typeof freshness, string> = {
    fresh: 'Fresh',
    near_expiry: 'Near expiry',
    expired: 'Expired',
  }
  const transferStatusLabelMap: Record<StockTransferStatus, string> = {
    requested: 'Requested',
    in_transit: 'In transit',
    received: 'Received',
    cancelled: 'Cancelled',
  }

  const parseNumber = (value: string, fallback: number): number => {
    const trimmed = value.trim()
    if (!trimmed) return fallback
    const parsed = Number.parseInt(trimmed, 10)
    return Number.isNaN(parsed) || parsed < 0 ? fallback : parsed
  }

  const handleSubmitLoss = (event: FormEvent) => {
    event.preventDefault()
    const qty = parseNumber(lossQty, 0)
    if (qty <= 0) return
    onRecordLoss({
      itemId: item.id,
      quantity: qty,
      kind: 'loss',
      reason: lossReason.trim() || 'Adjustment',
    })
    setLossQty('0')
    setLossReason('')
  }

  const availableLabel = `${item.availableQty} ${item.unit}`
  const reservedLabel =
    item.reservedQty > 0 ? `${item.reservedQty} reserved` : 'No reservations'

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/32 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up w-full max-w-lg rounded-t-[24px] bg-card shadow-ios-lg ring-1 ring-border/70 sm:max-h-[90vh] sm:overflow-y-auto sm:rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-border/70 px-5 py-3.5">
          <div className="space-y-0.5">
            <h2 className="text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl">
              {item.name}
            </h2>
            <p className="text-xs text-muted-foreground">
              {item.category}
              {item.subCategory && ` · ${subCategoryLabelMap[item.subCategory]}`}
              {' · '}
              {item.branch}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tap-scale inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-border transition hover:bg-accent hover:text-foreground"
            aria-label="Close item detail"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          {/* Status */}
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-2xs font-medium ${riskBadgeClass} ring-1`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {statusLabelMap[statusGroup]}
            </span>
            <span className="text-2xs text-muted-foreground">
              Freshness: {freshnessLabelMap[freshness]}
            </span>
          </div>

          {/* Quantities */}
          <section className="grid grid-cols-2 gap-2">
            <div className="rounded-xs bg-muted px-3 py-2">
              <p className="text-2xs font-semibold text-muted-foreground/70">
                Available
              </p>
              <p className="text-sm font-semibold text-foreground">
                {availableLabel}
              </p>
              <p className="text-2xs text-muted-foreground">{reservedLabel}</p>
            </div>
            <div className="rounded-xs bg-muted px-3 py-2">
              <p className="text-2xs font-semibold text-muted-foreground/70">
                Threshold
              </p>
              <p className="text-sm font-semibold text-foreground">
                {item.lowStockThreshold} {item.unit}
              </p>
              {item.isPerishable && item.expiryDate && (
                <p className="text-2xs text-muted-foreground">
                  Expiry: {item.expiryDate}
                </p>
              )}
            </div>
          </section>

          {/* Transfer and loss controls */}
          <section className="space-y-2 rounded-xs bg-muted px-3 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-white">
                  <ArrowRightLeft className="h-3 w-3" />
                </span>
                <p className="text-2xs font-semibold text-foreground/90">
                  Transfers
                </p>
              </div>
              {activeTransfer ? (
                <span className="text-2xs text-muted-foreground">
                  {transferStatusLabelMap[activeTransfer.status]} ·{' '}
                  {activeTransfer.quantity} {item.unit}
                </span>
              ) : (
                <span className="text-2xs text-muted-foreground/70">
                  No active transfer
                </span>
              )}
            </div>

            {canEdit &&
              (activeTransfer ? (
                <button
                  type="button"
                  onClick={() => onAdvanceTransferStatus(activeTransfer.id)}
                  className="w-full cursor-pointer rounded-full bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90"
                >
                  Advance transfer status
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onRequestTransfer({
                      itemId: item.id,
                      fromBranch: item.branch,
                      toBranch:
                        item.branch === 'Kedamaian' ? 'Pahoman' : 'Kedamaian',
                      quantity: Math.min(item.availableQty, 10),
                    })
                  }
                  className="w-full cursor-pointer rounded-full bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90"
                >
                  Request transfer suggestion
                </button>
              ))}

            {canEdit && (
              <form
                className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.9fr)]"
                onSubmit={handleSubmitLoss}
              >
                <div className="space-y-0.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Loss / write-off
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={lossQty}
                    onChange={(event) => setLossQty(event.target.value)}
                    className="h-9 w-full rounded-sm border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                  />
                </div>
                <div className="space-y-0.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Reason
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={lossReason}
                      onChange={(event) => setLossReason(event.target.value)}
                      className="h-9 flex-1 rounded-sm border border-border bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                      placeholder="Damaged, expired…"
                    />
                    <button
                      type="submit"
                      className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm bg-destructive/10 text-destructive ring-1 ring-destructive/15 hover:bg-destructive/15"
                      aria-label="Record loss"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </form>
            )}
          </section>

          <p className="text-2xs text-muted-foreground/70">
            {events.length} audit event{events.length === 1 ? '' : 's'} on record.
          </p>
        </div>

        {/* Footer actions */}
        <div className="sticky bottom-0 z-10 flex flex-row flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-5 pb-3 pt-2 sm:pb-3">
          <div className="flex items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => onToggleArchive(!item.isArchived)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground sm:min-h-0 sm:text-xs"
              >
                {item.isArchived ? (
                  <>
                    <ArchiveRestore className="h-3.5 w-3.5" />
                    Unarchive
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5" />
                    Archive
                  </>
                )}
              </button>
            )}
          </div>
          <div className="flex flex-1 flex-wrap items-center justify-end gap-1">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center px-3 text-sm font-medium text-muted-foreground transition hover:text-foreground sm:min-h-0 sm:text-xs"
            >
              Close
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={onEditRequest}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-primary px-5 text-sm font-medium text-white shadow-ios-sm transition hover:bg-primary/90 sm:min-h-0 sm:text-xs"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit item
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default StockItemDetailSheet
