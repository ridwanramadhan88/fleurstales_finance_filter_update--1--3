/**
 * @file orderRuntimeStore.ts
 * @description Shared runtime store for order-level UI state:
 * - Live patches applied on top of base orders (status, florist, payment, etc.).
 * - Activity timeline events (status changes, payment updates, assignments).
 * This enables multiple views (Admin detail page, TV dashboard, tables)
 * to stay in sync without a backend yet.
 */

import { create } from 'zustand'
import type { OrderTableRow } from '../types/orders'

/**
 * @description Allowed activity kinds for an order timeline event.
 */
export type OrderActivityKind =
  | 'created'
  | 'status'
  | 'payment'
  | 'assignment'
  | 'fulfillment'
  | 'note'
  | 'system'

/**
 * @description A single activity event displayed in the order timeline.
 */
export interface OrderActivityEvent {
  /** Unique id for React rendering. */
  id: string
  /** Semantic kind of activity (status, payment, assignment, etc.). */
  kind: OrderActivityKind
  /** Human-readable description shown in the timeline. */
  description: string
  /** ISO timestamp when the event occurred. */
  at: string
  /** Actor responsible for the change (user name or "System"). */
  actor: string
}

/**
 * @description Internal state for runtime order patches and activity timelines.
 */
interface OrderRuntimeState {
  /**
   * Per-order patches applied on top of the base order rows.
   * Keyed by orderNumber for simplicity in this demo.
   */
  patches: Record<string, Partial<OrderTableRow>>
  /**
   * Per-order activity timeline entries, newest first.
   */
  activities: Record<string, OrderActivityEvent[]>
  /**
   * @description Applies a partial update to an order.
   * The base order remains immutable; patches are layered at render time.
   */
  updateOrder: (orderNumber: string, patch: Partial<OrderTableRow>) => void
  /**
   * @description Appends a new activity event to an order's timeline.
   */
  addActivity: (
    orderNumber: string,
    event: Omit<OrderActivityEvent, 'id' | 'at'>,
  ) => void
}

/**
 * @description Shared runtime store for live order patches and timeline events.
 */
export const useOrderRuntimeStore = create<OrderRuntimeState>((set) => ({
  patches: {},
  activities: {},
  updateOrder: (orderNumber: string, patch: Partial<OrderTableRow>) =>
    set((state) => ({
      patches: {
        ...state.patches,
        [orderNumber]: {
          ...(state.patches[orderNumber] ?? {}),
          ...patch,
        },
      },
    })),
  addActivity: (orderNumber: string, event) => {
    const id = `${orderNumber}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`
    const nowIso = new Date().toISOString()

    set((state) => {
      const existing = state.activities[orderNumber] ?? []
      const nextEvent: OrderActivityEvent = {
        id,
        at: nowIso,
        ...event,
      }

      return {
        activities: {
          ...state.activities,
          [orderNumber]: [nextEvent, ...existing],
        },
      }
    })
  },
}))