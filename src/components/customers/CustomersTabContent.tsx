/**
 * @file CustomersTabContent.tsx
 * @description CRM Customers tab:
 * - Uses customerStore for base profiles (name, phone, email, birthday, branch).
 * - Joins with Orders data from ordersStore via customerDomain to compute:
 *   - Lifetime spend
 *   - Order count and recency
 *   - Average order value
 *   - Most used branch
 *   - Segment (New / Regular / VIP)
 * - Search (name / phone / email) is owned by the main top bar; segment
 *   filters and sort options remain here in CustomerFiltersBar.
 * - Shows per-customer CRM cards and a full profile drawer with order history.
 *
 * Data flow: customerStore + ordersStore (data) → customerDomain (logic) → UI.
 */

import type { FC } from 'react'
import { useMemo, useState } from 'react'
import { Ticket } from 'lucide-react'
import type { OrderTableRow } from '../../types/orders'
import { useOrdersStore } from '../../store/ordersStore'
import { useCustomerStore } from '../../store/customerStore'
import {
  CustomerFiltersBar,
  type CustomerSegmentFilter,
  type CustomerSortOption,
} from './CustomerFiltersBar'
import { CustomerListItem } from './CustomerListItem'
import { CustomerProfileDrawer } from './CustomerProfileDrawer'
import { CustomerVoucherDialog } from './CustomerVoucherDialog'
import { CustomerSegmentRulesSettings } from './CustomerSegmentRulesSettings'
import {
  buildEnrichedCustomers,
  filterAndSortCustomers,
  computeCustomersOverview,
  getOrdersForCustomer,
  type EnrichedCustomer,
} from '../../domain/customerDomain'

/**
 * @description Props for the CustomersTabContent component.
 */
export interface CustomersTabContentProps {
  /** Search query owned by the main top bar (name / phone / email). */
  searchQuery: string
  /** Handler fired when the search query should change (desktop filter bar). */
  onSearchQueryChange: (value: string) => void
}

/**
 * @description Customers CRM tab content.
 */
export const CustomersTabContent: FC<CustomersTabContentProps> = ({
  searchQuery,
  onSearchQueryChange,
}) => {
  const { customers } = useCustomerStore()
  const segmentRules = useCustomerStore((state) => state.segmentRules)
  const allOrders = useOrdersStore((state) => state.orders)

  const [segmentFilter, setSegmentFilter] =
    useState<CustomerSegmentFilter>('all')
  const [sortOption, setSortOption] =
    useState<CustomerSortOption>('most_recent')
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null,
  )
  const [voucherDialogOpen, setVoucherDialogOpen] = useState(false)
  const [promoCustomerId, setPromoCustomerId] = useState<string | null>(null)

  /**
   * @description Enriched customers with metrics and search haystack.
   */
  const enrichedCustomers: EnrichedCustomer[] = useMemo(
    () => buildEnrichedCustomers(customers, allOrders, segmentRules),
    [customers, allOrders, segmentRules],
  )

  /**
   * @description List after applying search, segment, and sort rules.
   */
  const displayed: EnrichedCustomer[] = useMemo(
    () =>
      filterAndSortCustomers(
        enrichedCustomers,
        searchQuery,
        segmentFilter,
        sortOption,
      ),
    [enrichedCustomers, searchQuery, segmentFilter, sortOption],
  )

  /**
   * @description Overall CRM overview stats.
   */
  const overview = useMemo(
    () => computeCustomersOverview(enrichedCustomers),
    [enrichedCustomers],
  )

  const formatter = new Intl.NumberFormat('id-ID')
  const avgOrdersPerCustomerLabel = overview.avgOrdersPerCustomer.toFixed(1)

  const selectedEnriched =
    selectedCustomerId != null
      ? enrichedCustomers.find(
          (item) => item.profile.id === selectedCustomerId,
        ) ?? null
      : null

  const selectedCustomerOrders: OrderTableRow[] =
    selectedEnriched != null
      ? getOrdersForCustomer(selectedEnriched.profile, allOrders)
      : []

  /**
   * @description Opens the voucher dialog pre-filled to assign a promo
   * directly to one customer, triggered from the card's "..." menu.
   */
  const handleAssignPromo = (customerId: string) => {
    setPromoCustomerId(customerId)
    setVoucherDialogOpen(true)
  }

  const closeVoucherDialog = () => {
    setVoucherDialogOpen(false)
    setPromoCustomerId(null)
  }

  return (
    <section className="space-y-3">
      {/* Top CRM summary */}
      <section
        aria-label="Customer CRM overview"
        className="rounded-lg bg-card px-3 py-3 shadow-ios-sm ring-1 ring-border/60 sm:px-4"
      >
        <header className="mb-2 flex items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-foreground">
              Customers
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setVoucherDialogOpen(true)}
            className="tap-scale inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 py-2 text-xs font-medium text-white shadow-ios-sm hover:bg-primary/90"
          >
            <Ticket className="h-3.5 w-3.5" />
            Manage vouchers
          </button>
        </header>

        <div className="grid grid-cols-2 gap-3 min-[420px]:gap-4 sm:grid-cols-4">
          <div className="rounded-lg bg-muted px-3 py-2">
            <p className="text-2xs font-semibold text-muted-foreground/70">
              Total customers
            </p>
            <p className="text-xl font-semibold text-foreground">
              {overview.totalCustomers}
            </p>
          </div>
          <div className="rounded-lg bg-warning/10 px-3 py-2">
            <p className="text-2xs font-semibold text-warning">
              VIP customers
            </p>
            <p className="text-xl font-semibold text-warning">
              {overview.vipCount}
            </p>
          </div>
          <div className="rounded-lg bg-success/10 px-3 py-2">
            <p className="text-2xs font-semibold text-success">
              Lifetime revenue
            </p>
            <p className="text-xl font-semibold text-success">
              Rp {formatter.format(overview.totalLifetimeRevenue)}
            </p>
          </div>
          <div className="rounded-lg bg-foreground px-3 py-2">
            <p className="text-2xs font-semibold text-white/80">
              Avg orders / customer
            </p>
            <p className="text-xl font-semibold text-white">
              {avgOrdersPerCustomerLabel}
            </p>
          </div>
        </div>
      </section>

      {/* VIP rule settings */}
      <CustomerSegmentRulesSettings />

      {/* Filters */}
      <CustomerFiltersBar
        segmentFilter={segmentFilter}
        onSegmentFilterChange={setSegmentFilter}
        sortOption={sortOption}
        onSortOptionChange={setSortOption}
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
      />

      {/* Customer list */}
      <section aria-label="Customer list" className="space-y-2">
        {displayed.length === 0 ? (
          <p className="rounded-lg bg-card px-3 py-3 text-xs text-muted-foreground ring-1 ring-border/60">
            No customers match this filter. Try adjusting the search or segment
            filters.
          </p>
        ) : (
          <div className="space-y-2">
            {displayed.map((item) => (
              <CustomerListItem
                key={item.profile.id}
                customer={item.profile}
                metrics={item.metrics}
                onOpenProfile={() => setSelectedCustomerId(item.profile.id)}
                onAssignPromo={() => handleAssignPromo(item.profile.id)}
              />
            ))}
          </div>
        )}
      </section>

      {selectedEnriched && (
        <CustomerProfileDrawer
          customer={selectedEnriched.profile}
          metrics={selectedEnriched.metrics}
          orders={selectedCustomerOrders}
          onClose={() => setSelectedCustomerId(null)}
          onAssignPromo={() => handleAssignPromo(selectedEnriched.profile.id)}
        />
      )}

      <CustomerVoucherDialog
        open={voucherDialogOpen}
        onClose={closeVoucherDialog}
        initialCustomerId={promoCustomerId}
      />
    </section>
  )
}

export default CustomersTabContent