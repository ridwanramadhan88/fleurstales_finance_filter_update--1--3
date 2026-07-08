/**
 * @file InternalTransactionVerificationQueue.tsx
 * @description Finance's verification queue for company/internal
 * transactions — rent, inventory/supplies purchases, payroll, utilities,
 * and other operating expenses recorded directly (not tied to a customer
 * order). Sibling to OrderTransactionVerificationQueue, which covers
 * customer order transactions instead.
 *
 * - Finance/Owner verify or reject each pending transaction one by one.
 * - Verified transactions count toward confirmed income/expense; rejected
 *   ones are excluded from totals but stay visible for the record.
 * - Order-payment transactions are intentionally excluded here — those
 *   flow through OrderTransactionVerificationQueue instead, keyed off the
 *   order itself rather than the ledger entry.
 */

import type { FC } from 'react'
import { useMemo, useState } from 'react'
import { useFinanceStore } from '../../store/financeStore'
import type { FinanceTransaction } from '../../store/financeStoreTypes'

/**
 * @description Formats a number as compact Rupiah currency for display.
 */
const formatIdr = (value: number): string => `Rp ${value.toLocaleString('id-ID')}`

/**
 * @description Human-readable label for a transaction category.
 */
const categoryLabel = (category: FinanceTransaction['category']): string =>
  category.replace('_', ' ')

export interface InternalTransactionVerificationQueueProps {
  /** Transactions already scoped to the active branch. */
  transactions: FinanceTransaction[]
  /** Whether the current user can verify/reject transactions (Finance/Owner). */
  canVerify: boolean
  /** Display name of the current user, used as the verifying actor. */
  actorName: string
}

/**
 * @description Finance's queue for verifying company/internal transactions
 * one by one, separate from the customer-order verification queue.
 */
export const InternalTransactionVerificationQueue: FC<
  InternalTransactionVerificationQueueProps
> = ({ transactions, canVerify, actorName }) => {
  const setTransactionStatus = useFinanceStore((state) => state.setTransactionStatus)

  const [actionTransactionId, setActionTransactionId] = useState<string | null>(null)
  const [actionType, setActionType] = useState<'reject' | null>(null)

  const closeAction = () => {
    setActionTransactionId(null)
    setActionType(null)
  }

  // Internal transactions only — order payments are verified through
  // OrderTransactionVerificationQueue, keyed off the order record instead.
  const internalTransactions = useMemo(
    () => transactions.filter((transaction) => transaction.category !== 'order_payment'),
    [transactions],
  )

  const pendingTransactions = useMemo(
    () =>
      internalTransactions
        .filter((transaction) => transaction.status === 'pending')
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [internalTransactions],
  )

  const rejectedTransactions = useMemo(
    () => internalTransactions.filter((transaction) => transaction.status === 'rejected'),
    [internalTransactions],
  )

  if (!canVerify && pendingTransactions.length === 0 && rejectedTransactions.length === 0) {
    return null
  }

  return (
    <section aria-label="Internal transaction verification" className="space-y-2">
      <div className="space-y-2">
        <header>
          <h2 className="text-xs font-semibold text-muted-foreground">
            Internal transactions awaiting verification
          </h2>
          <p className="text-xs text-muted-foreground">
            Rent, inventory, payroll, and other company transactions — not
            tied to a customer order.
          </p>
        </header>

        {pendingTransactions.length === 0 ? (
          <p className="rounded-lg bg-card px-3 py-3 text-xs text-muted-foreground ring-1 ring-border/60">
            Nothing pending — all internal transactions are verified.
          </p>
        ) : (
          <div className="space-y-2">
            {pendingTransactions.map((transaction) => {
              const isEnteringNote =
                actionTransactionId === transaction.id && actionType === 'reject'

              return (
                <article
                  key={transaction.id}
                  className="space-y-2 rounded-lg bg-card px-3.5 py-2.5 shadow-ios-sm ring-1 ring-border/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-foreground">
                        {transaction.description}
                      </p>
                      <p className="text-2xs text-muted-foreground">
                        {categoryLabel(transaction.category)} · {transaction.branch} ·{' '}
                        {transaction.method} ·{' '}
                        {new Date(transaction.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-sm font-semibold ${
                          transaction.type === 'income' ? 'text-success' : 'text-destructive'
                        }`}
                      >
                        {transaction.type === 'income' ? '+' : '-'}
                        {formatIdr(transaction.amount)}
                      </span>
                      {canVerify && !isEnteringNote && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setActionTransactionId(transaction.id)
                              setActionType('reject')
                            }}
                            className="cursor-pointer rounded-full border border-destructive/30 bg-destructive/5 px-2.5 py-1 text-2xs font-medium text-destructive hover:bg-destructive/10"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setTransactionStatus({
                                transactionId: transaction.id,
                                status: 'verified',
                                actor: actorName,
                              })
                            }
                            className="cursor-pointer rounded-full bg-success/10 px-2.5 py-1 text-2xs font-medium text-success hover:bg-success/20"
                          >
                            Verify
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isEnteringNote && (
                    <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-2">
                      <span className="mr-auto text-2xs text-muted-foreground">
                        Reject this transaction?
                      </span>
                      <button
                        type="button"
                        onClick={closeAction}
                        className="cursor-pointer rounded-full px-3 py-1.5 text-2xs font-medium text-muted-foreground hover:bg-muted"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTransactionStatus({
                            transactionId: transaction.id,
                            status: 'rejected',
                            actor: actorName,
                          })
                          closeAction()
                        }}
                        className="cursor-pointer rounded-full bg-destructive px-3 py-1.5 text-2xs font-medium text-white shadow-ios-sm hover:bg-destructive/90"
                      >
                        Confirm reject
                      </button>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* Rejected transactions: excluded from totals but kept visible so
          the decision isn't lost. */}
      {canVerify && rejectedTransactions.length > 0 && (
        <div className="space-y-2">
          <header>
            <h2 className="text-xs font-semibold text-muted-foreground">
              Rejected internal transactions
            </h2>
            <p className="text-xs text-muted-foreground">
              Excluded from confirmed income/expense totals.
            </p>
          </header>
          <div className="space-y-2">
            {rejectedTransactions.map((transaction) => (
              <article
                key={transaction.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-foreground">
                    {transaction.description}
                  </p>
                  <p className="text-2xs text-muted-foreground">
                    {categoryLabel(transaction.category)} · {transaction.branch}
                  </p>
                  <p className="mt-1 text-2xs font-medium text-destructive">Rejected</p>
                </div>
                <span
                  className={`shrink-0 text-sm font-semibold ${
                    transaction.type === 'income' ? 'text-success' : 'text-destructive'
                  }`}
                >
                  {transaction.type === 'income' ? '+' : '-'}
                  {formatIdr(transaction.amount)}
                </span>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

export default InternalTransactionVerificationQueue
