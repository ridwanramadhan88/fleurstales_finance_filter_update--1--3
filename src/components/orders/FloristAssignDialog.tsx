/**
 * @file FloristAssignDialog.tsx
 * @description Small confirmation dialog shown right before an order is
 * advanced to its next status, asking staff to assign (or confirm) the
 * florist working on the order. Shared by OrdersTableView's quick-advance
 * controls (row/card buttons) and OrderDetailsPanel's "Next status" button
 * so both entry points get identical behavior.
 *
 * Florist names are currently a placeholder roster (see MOCK_FLORISTS in
 * ordersTableShared.tsx) — once florist identity comes from employee
 * accounts, only the options passed into the dropdown need to change, this
 * dialog's shape stays the same.
 */

import type { FC } from 'react'
import { useState } from 'react'
import { ArrowRight, User } from 'lucide-react'
import type { OrderStatus, OrderTableRow } from '../../types/orders'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select'
import { getQuickActionLabel, MOCK_FLORISTS } from './ordersTableShared'

export const FloristAssignDialog: FC<{
  order: OrderTableRow
  nextStatus: OrderStatus
  defaultFlorist: string
  onCancel: () => void
  onConfirm: (florist: string) => void
}> = ({ order, nextStatus, defaultFlorist, onCancel, onConfirm }) => {
  const [selectedFlorist, setSelectedFlorist] = useState(defaultFlorist)

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 backdrop-blur-[2px] sm:items-center"
      onClick={(event) => {
        event.stopPropagation()
        onCancel()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Assign florist"
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up w-full max-w-md rounded-t-[24px] bg-card p-5 shadow-ios-lg ring-1 ring-border/70 sm:rounded-3xl"
      >
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <User className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-base font-semibold text-foreground">
              Assign florist
            </h3>
            <p className="text-xs text-muted-foreground">
              Before moving {order.orderNumber} to{' '}
              {getQuickActionLabel(nextStatus)}, pick who's handling it.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-2xs font-semibold text-muted-foreground/70">
            Florist
          </label>
          <Select value={selectedFlorist} onValueChange={setSelectedFlorist}>
            <SelectTrigger className="h-10 w-full rounded-sm border-transparent bg-background/80 px-3 text-sm shadow-none ring-1 ring-border/50">
              <SelectValue placeholder="Select a florist" />
            </SelectTrigger>
            <SelectContent>
              {MOCK_FLORISTS.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full px-5 text-sm font-medium text-muted-foreground transition hover:bg-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectedFlorist}
            onClick={() => onConfirm(selectedFlorist)}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-foreground px-5 text-sm font-medium text-white shadow-ios-sm transition hover:bg-foreground/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Confirm &amp; advance
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  )
}
