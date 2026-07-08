/**
 * @file financeDomain.ts
 * @description Domain layer for the Finance module.
 * Contains business logic built on top of raw finance transactions:
 * - Branch-scoped filtering.
 * - Verified-only totals (income, expense, net).
 * - Pending-verification counts.
 *
 * This file is PURE and has no side effects:
 * - No React / UI imports.
 * - No direct store mutations.
 * - All functions are deterministic based on their inputs.
 */

import type { BranchId } from '../types/orders'
import type {
  FinanceTransaction,
  FinanceTransactionStatus,
  FinanceTransactionType,
} from '../store/financeStoreTypes'

/**
 * @description Status filters exposed to UI.
 */
export type FinanceStatusFilter = 'all' | FinanceTransactionStatus

/**
 * @description Type filters exposed to UI.
 */
export type FinanceTypeFilter = 'all' | FinanceTransactionType

/**
 * @description Aggregated finance summary for a set of transactions.
 * Only 'verified' transactions count toward totals so pending/rejected
 * entries can't distort reported revenue or expenses.
 */
export interface FinanceSummary {
  totalVerifiedIncome: number
  totalVerifiedExpense: number
  netVerified: number
  pendingCount: number
  pendingAmount: number
}

/**
 * @description Returns transactions scoped to a branch.
 */
export const getBranchTransactions = (
  transactions: FinanceTransaction[],
  branch: BranchId | 'All',
): FinanceTransaction[] =>
  transactions.filter(
    (transaction) => branch === 'All' || transaction.branch === branch,
  )

/**
 * @description Applies status + type filters to a transaction list.
 */
export const getFilteredTransactions = (
  transactions: FinanceTransaction[],
  statusFilter: FinanceStatusFilter,
  typeFilter: FinanceTypeFilter,
): FinanceTransaction[] =>
  transactions.filter((transaction) => {
    if (statusFilter !== 'all' && transaction.status !== statusFilter) {
      return false
    }
    if (typeFilter !== 'all' && transaction.type !== typeFilter) {
      return false
    }
    return true
  })

/**
 * @description Computes the finance summary (verified totals + pending
 * queue size) for a list of transactions.
 */
export const getFinanceSummary = (
  transactions: FinanceTransaction[],
): FinanceSummary => {
  let totalVerifiedIncome = 0
  let totalVerifiedExpense = 0
  let pendingCount = 0
  let pendingAmount = 0

  transactions.forEach((transaction) => {
    if (transaction.status === 'verified') {
      if (transaction.type === 'income') {
        totalVerifiedIncome += transaction.amount
      } else {
        totalVerifiedExpense += transaction.amount
      }
    }
    if (transaction.status === 'pending') {
      pendingCount += 1
      pendingAmount += transaction.amount
    }
  })

  return {
    totalVerifiedIncome,
    totalVerifiedExpense,
    netVerified: totalVerifiedIncome - totalVerifiedExpense,
    pendingCount,
    pendingAmount,
  }
}
