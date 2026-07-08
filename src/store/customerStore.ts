/**
 * @file customerStore.ts
 * @description Lightweight CRM customer store with editable profiles.
 * Provides base customer data (name, phone, email, birthday, preferred branch)
 * that the Customers tab enriches with live metrics from Orders (lifetime spend,
 * order count, recency, behavior).
 *
 * The store holds only raw state + CRUD. All segmentation and metrics logic
 * lives in customerDomain.ts and is surfaced via the event + domain layers.
 */

import { create } from 'zustand'
import type { CustomerProfile, CustomerSegmentRules } from './customerStoreTypes'
import {
  emitCustomerCreated,
  emitCustomerUpdated,
} from '../core/events/eventService'

/**
 * @description Default VIP rule: matches the original hardcoded behavior
 * (lifetime spend > Rp 1,000,000) while adding an order-count option.
 */
export const DEFAULT_SEGMENT_RULES: CustomerSegmentRules = {
  mode: 'either',
  minLifetimeSpend: 1_000_000,
  minOrderCount: 5,
}

/**
 * @description Internal state shape for the customer store.
 */
interface CustomerState {
  /** All customer profiles known to the CRM. */
  customers: CustomerProfile[]
  /**
   * @description Adds a new customer profile and returns it.
   */
  addCustomer: (input: Omit<CustomerProfile, 'id'>) => CustomerProfile
  /**
   * @description Partially updates a customer profile.
   */
  updateCustomer: (
    customerId: string,
    patch: Partial<Omit<CustomerProfile, 'id'>>,
  ) => void
  /** Owner-configurable VIP segmentation rule. */
  segmentRules: CustomerSegmentRules
  /**
   * @description Partially updates the VIP segmentation rule.
   */
  setSegmentRules: (patch: Partial<CustomerSegmentRules>) => void
}

/**
 * @description Initial demo customers used to showcase CRM features.
 * Names are aligned with existing mocked order rows where possible.
 */
const INITIAL_CUSTOMERS: CustomerProfile[] = [
  {
    id: 'cust-sari',
    name: 'Ibu Sari Wulandari',
    phone: '0812 1111 2222',
    email: 'sari@example.com',
    birthday: '1985-04-12',
    preferredBranch: 'Kedamaian',
    tags: ['VIP'],
    notes: 'Loves white roses and simple bouquets.',
    promoCode: 'VIP10',
  },
  {
    id: 'cust-andra',
    name: 'Bpk. Andra Yusuf',
    phone: '0813 3333 4444',
    email: 'andra@example.com',
    birthday: '1978-09-20',
    preferredBranch: 'Pahoman',
    tags: ['Corporate'],
    notes: 'Often orders for office events.',
  },
  {
    id: 'cust-nadia',
    name: 'Nadia Kusuma',
    phone: '0817 5555 6666',
    email: 'nadia@example.com',
    birthday: '1992-02-05',
    preferredBranch: 'Kedamaian',
    tags: ['VIP'],
    notes: 'Prefers premium arrangements and evening delivery.',
  },
  {
    id: 'cust-melati',
    name: 'Ibu Melati',
    phone: '0819 7777 8888',
    preferredBranch: 'Pahoman',
    tags: ['Discount sensitive'],
    notes: 'Responds well to promo codes.',
    promoCode: 'SAVE15',
  },
  {
    id: 'cust-citra',
    name: 'Citra Ayu',
    phone: '0812 9999 0000',
    preferredBranch: 'Pahoman',
  },
]

/**
 * @description Customer CRM store with add and edit operations.
 * Emits customer lifecycle events after each mutation via the event service.
 */
export const useCustomerStore = create<CustomerState>((set, get) => ({
  customers: INITIAL_CUSTOMERS,

  addCustomer: (input) => {
    const id = `cust-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 7)}`
    const customer: CustomerProfile = {
      id,
      ...input,
    }

    set((state) => ({
      customers: [customer, ...state.customers],
    }))

    emitCustomerCreated(customer)

    return customer
  },

  updateCustomer: (customerId, patch) => {
    set((state) => ({
      customers: state.customers.map((customer) =>
        customer.id === customerId ? { ...customer, ...patch } : customer,
      ),
    }))

    const updated = get().customers.find(
      (customer) => customer.id === customerId,
    )
    if (updated) {
      emitCustomerUpdated(updated)
    }
  },

  segmentRules: DEFAULT_SEGMENT_RULES,

  setSegmentRules: (patch) => {
    set((state) => ({
      segmentRules: { ...state.segmentRules, ...patch },
    }))
  },
}))
