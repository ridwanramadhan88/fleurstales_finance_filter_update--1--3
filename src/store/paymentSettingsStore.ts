/**
 * @file paymentSettingsStore.ts
 * @description Store-wide payment method settings shown to customers at
 * storefront checkout (bank transfer accounts + instructions). Owner-editable
 * via the Finance tab. This is a template for now: values are local/demo
 * only and reset on reload — a real backend would persist these.
 */

import { create } from 'zustand'

/**
 * @description A single bank account customers can transfer to.
 */
export interface BankAccountDetail {
  id: string
  bankName: string
  accountNumber: string
  accountHolder: string
}

interface PaymentSettingsState {
  /** Bank accounts shown for the "Bank transfer" payment method. */
  bankAccounts: BankAccountDetail[]
  /** Free-form instructions shown under payment details at checkout. */
  paymentInstructions: string
  /** Updates one bank account's fields. */
  updateBankAccount: (
    id: string,
    patch: Partial<Omit<BankAccountDetail, 'id'>>,
  ) => void
  /** Adds a new blank bank account for the owner to fill in. */
  addBankAccount: () => void
  /** Removes a bank account. */
  removeBankAccount: (id: string) => void
  /** Replaces the payment instructions text. */
  setPaymentInstructions: (text: string) => void
}

export const usePaymentSettingsStore = create<PaymentSettingsState>((set) => ({
  bankAccounts: [
    {
      id: 'bank-bca',
      bankName: 'BCA',
      accountNumber: '1234 5678 90',
      accountHolder: 'Fleurstales Florist',
    },
  ],
  paymentInstructions:
    'Please complete payment within 1 hour and keep your receipt. Our team will verify your payment and confirm the order shortly after.',

  updateBankAccount: (id, patch) =>
    set((state) => ({
      bankAccounts: state.bankAccounts.map((account) =>
        account.id === id ? { ...account, ...patch } : account,
      ),
    })),

  addBankAccount: () =>
    set((state) => ({
      bankAccounts: [
        ...state.bankAccounts,
        {
          id: `bank-${Date.now().toString(36)}`,
          bankName: '',
          accountNumber: '',
          accountHolder: '',
        },
      ],
    })),

  removeBankAccount: (id) =>
    set((state) => ({
      bankAccounts: state.bankAccounts.filter((account) => account.id !== id),
    })),

  setPaymentInstructions: (text) => set({ paymentInstructions: text }),
}))
