/**
 * @file PaymentMethodSettings.tsx
 * @description Owner-editable template for the payment methods shown to
 * customers at storefront checkout: bank transfer accounts and the
 * instructions text. Only the Owner role can edit; everyone else (if this
 * were ever shown to them) would see a read-only view.
 * This is a template for now — values are local/demo only.
 */

import type { FC } from 'react'
import { useState } from 'react'
import { CreditCard, Plus, Trash2 } from 'lucide-react'
import { usePaymentSettingsStore } from '../../store/paymentSettingsStore'
import { useUserStore } from '../../store/userStore'

export const PaymentMethodSettings: FC = () => {
  const role = useUserStore((state) => state.role)
  const isOwner = role === 'owner'

  const bankAccounts = usePaymentSettingsStore((state) => state.bankAccounts)
  const paymentInstructions = usePaymentSettingsStore(
    (state) => state.paymentInstructions,
  )
  const updateBankAccount = usePaymentSettingsStore(
    (state) => state.updateBankAccount,
  )
  const addBankAccount = usePaymentSettingsStore((state) => state.addBankAccount)
  const removeBankAccount = usePaymentSettingsStore(
    (state) => state.removeBankAccount,
  )
  const setPaymentInstructions = usePaymentSettingsStore(
    (state) => state.setPaymentInstructions,
  )

  const [isEditing, setIsEditing] = useState(false)

  if (!isOwner) return null

  return (
    <section className="space-y-3 rounded-lg bg-muted px-3 py-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <CreditCard className="h-3.5 w-3.5" />
          Customer payment methods
        </h3>
        <button
          type="button"
          onClick={() => setIsEditing((prev) => !prev)}
          className="text-xs font-medium text-primary underline-offset-2 hover:underline"
        >
          {isEditing ? 'Done' : 'Edit'}
        </button>
      </div>
      <p className="text-2xs text-muted-foreground">
        Shown to customers at storefront checkout when they choose "Bank
        transfer". Template for now — this is local/demo data only.
      </p>

      {/* Bank accounts */}
      <div className="space-y-2">
        <p className="text-2xs font-semibold text-muted-foreground/70">
          Bank accounts
        </p>
        {bankAccounts.map((account) => (
          <div
            key={account.id}
            className="grid grid-cols-1 gap-1.5 rounded-lg bg-card px-3 py-2 ring-1 ring-border sm:grid-cols-3"
          >
            {isEditing ? (
              <>
                <input
                  value={account.bankName}
                  onChange={(event) =>
                    updateBankAccount(account.id, { bankName: event.target.value })
                  }
                  placeholder="Bank name"
                  className="h-8 rounded-sm border border-transparent bg-background px-2 text-xs text-foreground outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/15"
                />
                <input
                  value={account.accountNumber}
                  onChange={(event) =>
                    updateBankAccount(account.id, {
                      accountNumber: event.target.value,
                    })
                  }
                  placeholder="Account number"
                  className="h-8 rounded-sm border border-transparent bg-background px-2 text-xs text-foreground outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/15"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    value={account.accountHolder}
                    onChange={(event) =>
                      updateBankAccount(account.id, {
                        accountHolder: event.target.value,
                      })
                    }
                    placeholder="Account holder"
                    className="h-8 w-full rounded-sm border border-transparent bg-background px-2 text-xs text-foreground outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/15"
                  />
                  <button
                    type="button"
                    onClick={() => removeBankAccount(account.id)}
                    aria-label="Remove bank account"
                    className="tap-scale inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </>
            ) : (
              <div className="col-span-3 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 text-xs">
                <span className="font-semibold text-foreground">
                  {account.bankName || 'Bank name not set'}
                </span>
                <span className="text-foreground/90">
                  {account.accountNumber || '— no account number —'}
                </span>
                <span className="text-muted-foreground">
                  a.n. {account.accountHolder || '—'}
                </span>
              </div>
            )}
          </div>
        ))}
        {isEditing && (
          <button
            type="button"
            onClick={addBankAccount}
            className="tap-scale inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-medium text-foreground ring-1 ring-border hover:bg-accent"
          >
            <Plus className="h-3.5 w-3.5" />
            Add bank account
          </button>
        )}
      </div>

      {/* Instructions */}
      <div className="space-y-1.5">
        <p className="text-2xs font-semibold text-muted-foreground/70">
          Payment instructions
        </p>
        {isEditing ? (
          <textarea
            value={paymentInstructions}
            onChange={(event) => setPaymentInstructions(event.target.value)}
            className="min-h-[64px] w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/15"
          />
        ) : (
          <p className="rounded-lg bg-card px-3 py-2 text-xs text-foreground/90 ring-1 ring-border">
            {paymentInstructions}
          </p>
        )}
      </div>
    </section>
  )
}
