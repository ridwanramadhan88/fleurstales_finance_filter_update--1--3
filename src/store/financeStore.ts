/**
 * @file financeStore.ts
 * @description Lightweight in-memory finance store with:
 * - Income/expense transactions per branch.
 * - Payment verification workflow (pending → verified/rejected).
 *
 * This file is the data layer (single source of truth) and only contains:
 * - Raw state.
 * - CRUD-style mutations.
 *
 * All business / derived logic (summaries, filters) lives in the domain
 * layer (see src/domain/financeDomain.ts).
 */

import { create } from 'zustand'
import type { BranchId } from '../types/orders'
import type {
  FinanceTransaction,
  FinanceCategory,
  FinancePaymentMethod,
  FinanceTransactionStatus,
  FinanceTransactionType,
} from './financeStoreTypes'

/**
 * @description Internal state for the finance store (raw data + CRUD only).
 */
interface FinanceStoreState {
  transactions: FinanceTransaction[]
  /**
   * @description Records a new income or expense transaction.
   * New transactions start as 'pending' unless explicitly created verified
   * (e.g. system-recorded order payments could skip verification later).
   */
  addTransaction: (params: {
    type: FinanceTransactionType
    category: FinanceCategory
    branch: BranchId
    amount: number
    method: FinancePaymentMethod
    description: string
    orderNumber?: string
    actor: string
  }) => void
  /**
   * @description Moves a transaction to 'verified' or 'rejected'.
   */
  setTransactionStatus: (params: {
    transactionId: string
    status: FinanceTransactionStatus
    actor: string
  }) => void
}

/**
 * @description Returns a compact ISO timestamp string for "now".
 */
const nowIso = (): string => new Date().toISOString()

/**
 * @description Initial demo transactions so the Finance module isn't empty
 * on first load.
 */
const INITIAL_TRANSACTIONS: FinanceTransaction[] = [
  {
    id: 'txn-seed-1',
    type: 'income',
    category: 'order_payment',
    branch: 'Kedamaian',
    amount: 850000,
    method: 'transfer',
    status: 'pending',
    description: 'Payment received for order #KDM-1042',
    orderNumber: 'KDM-1042',
    actor: 'Budi',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
  {
    id: 'txn-seed-2',
    type: 'expense',
    category: 'supplies',
    branch: 'Kedamaian',
    amount: 220000,
    method: 'cash',
    status: 'verified',
    description: 'Wrapping paper & floral foam restock',
    actor: 'Budi',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
  {
    id: 'txn-seed-3',
    type: 'expense',
    category: 'payroll',
    branch: 'Pahoman',
    amount: 3500000,
    method: 'transfer',
    status: 'verified',
    description: 'Weekly staff payroll — Pahoman',
    actor: 'Budi',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
]

/**
 * @description Shared finance store for transactions and verification state.
 */
export const useFinanceStore = create<FinanceStoreState>((set) => ({
  transactions: INITIAL_TRANSACTIONS,

  addTransaction: ({
    type,
    category,
    branch,
    amount,
    method,
    description,
    orderNumber,
    actor,
  }) => {
    const timestamp = nowIso()
    const newTransaction: FinanceTransaction = {
      id: `txn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      category,
      branch,
      amount,
      method,
      status: 'pending',
      description,
      orderNumber,
      actor,
      createdAt: timestamp,
      updatedAt: timestamp,
    }

    set((state) => ({
      transactions: [newTransaction, ...state.transactions],
    }))
  },

  setTransactionStatus: ({ transactionId, status, actor }) => {
    const timestamp = nowIso()
    set((state) => ({
      transactions: state.transactions.map((transaction) =>
        transaction.id === transactionId
          ? { ...transaction, status, actor, updatedAt: timestamp }
          : transaction,
      ),
    }))
  },
}))
