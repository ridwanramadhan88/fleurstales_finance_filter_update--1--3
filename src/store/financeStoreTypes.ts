/**
 * @file financeStoreTypes.ts
 * @description Shared type definitions for the finance store and domain.
 * Store modules only hold raw state and CRUD logic; these types are reused
 * by the domain and UI layers to avoid circular dependencies.
 */

import type { BranchId } from '../types/orders'

/**
 * @description Whether a transaction is money coming in or going out.
 */
export type FinanceTransactionType = 'income' | 'expense'

/**
 * @description Category used for filtering and reporting.
 * 'order_payment' is income tied to a customer order; the rest are
 * general expense/income buckets for day-to-day operations.
 */
export type FinanceCategory =
  | 'order_payment'
  | 'supplies'
  | 'payroll'
  | 'rent'
  | 'utilities'
  | 'other'

/**
 * @description Payment method recorded against a transaction.
 */
export type FinancePaymentMethod = 'cash' | 'transfer' | 'card' | 'other'

/**
 * @description Verification state of a transaction.
 * - pending: recorded but not yet checked against a bank/cash reconciliation.
 * - verified: confirmed accurate by Finance.
 * - rejected: flagged as incorrect/duplicate; excluded from totals.
 */
export type FinanceTransactionStatus = 'pending' | 'verified' | 'rejected'

/**
 * @description A single income or expense record.
 */
export interface FinanceTransaction {
  id: string
  type: FinanceTransactionType
  category: FinanceCategory
  branch: BranchId
  amount: number
  method: FinancePaymentMethod
  status: FinanceTransactionStatus
  description: string
  /** Linked order number, when this transaction is an order payment. */
  orderNumber?: string
  actor: string
  createdAt: string
  updatedAt: string
}
