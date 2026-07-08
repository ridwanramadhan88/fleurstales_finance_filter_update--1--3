/**
 * @file Home.tsx
 * @description Fleurstales Home shell with mobile-first layout and a desktop sidebar for the dashboard.
 *
 * This file intentionally stays a thin router/shell: it owns navigation
 * state (active tab, active branch, sheet/overlay visibility) and hands
 * everything else off to per-tab components. Section-level role branching
 * (who sees what on the Dashboard tab, etc.) lives inside those components
 * — see components/dashboard/DashboardTab.tsx — rather than inline here.
 */

import type { FC } from 'react'
import { useState } from 'react'
import { TopBar } from '../components/dashboard/TopBar'
import { DashboardTab } from '../components/dashboard/DashboardTab'
import { useUserStore } from '../store/userStore'
import { useOrdersStore } from '../store/ordersStore'
import {
  BottomTabBar,
  type BottomTabId,
} from '../components/layout/BottomTabBar'
import { NotificationCenter } from '../components/notifications/NotificationCenter'
import { NewOrderSheet } from '../components/orders/NewOrderSheet'
import {
  OrdersSubTabs,
  type OrdersSubTabId,
} from '../components/orders/OrdersSubTabs'
import { OrdersTableView } from '../components/orders/OrdersTableView'
import { OrdersTabHeader } from '../components/orders/OrdersTabHeader'
import { DesktopSidebar } from '../components/layout/DesktopSidebar'
import { TvDashboard } from '../components/orders/TvDashboard'
import {
  ProductTabContent,
  type ProductSubTabId,
} from '../components/product/ProductTabContent'
import { CustomersTabContent } from '../components/customers/CustomersTabContent'
import { RevenueDashboard } from '../components/dashboard/RevenueDashboard'
import { OrderTransactionVerificationQueue } from '../components/finance/OrderTransactionVerificationQueue'
import { InternalTransactionVerificationQueue } from '../components/finance/InternalTransactionVerificationQueue'
import { PaymentMethodSettings } from '../components/finance/PaymentMethodSettings'
import { useFinanceStore } from '../store/financeStore'
import { getBranchTransactions } from '../domain/financeDomain'
import { canVerifyOrder, canResolveChangeRequest } from '../domain/financeOrderDomain'
import { HrTabContent } from '../components/hr/HrTabContent'
import { canAccessSection, canEditSection } from '../config/permissions'
import { useBranchOrderCounts } from '../hooks/useBranchOrders'
import { useTheme } from '../hooks/useTheme'
import type { DateRange } from 'react-day-picker'
import type { BranchFilter } from '../types/orders'

/**
 * @description Full set of top-level sections the Home shell can render.
 * Extends BottomTabId (the 4 mobile tab-bar slots) with sections that are
 * only reachable via the desktop sidebar or an in-page shortcut, such as
 * the Owner-only Revenue dashboard.
 *
 * 'catalog' is kept as a *virtual* navigation target only: it's not a real
 * tab (Catalog now lives inside the 'stock' tab, rendered as "Product",
 * under its "Product Catalog" sub-tab) but existing shortcuts still call
 * onNavigate('catalog') to mean "open Product > Product Catalog directly".
 * handleNavigate below is what translates that intent.
 */
export type AppTabId = BottomTabId | 'revenue' | 'finance' | 'hr' | 'catalog'

/**
 * @description Returns greeting text and formatted date for the dashboard header.
 */
const getDashboardHeaderMeta = () => {
  const now = new Date()
  const hours = now.getHours()

  const greeting =
    hours < 12 ? 'Good morning' : hours < 18 ? 'Good afternoon' : 'Good evening'

  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })

  return { greeting, formattedDate }
}

/**
 * @description Main Home page for Fleurstales OS with dashboard + tabbed sections and a desktop sidebar layout.
 */
export interface HomePageProps {
  /** Signs the current demo user out, returning to the role-select login screen. */
  onSignOut?: () => void
  /** Optional externally-managed theme; falls back to its own useTheme() instance if omitted. */
  theme?: 'light' | 'dark'
  /** Optional externally-managed theme toggle handler. */
  onToggleTheme?: () => void
  /**
   * @description Branch chosen on the post-login branch picker. Seeds the
   * app-wide branch filter so the whole app opens already scoped to what
   * the person picked, instead of always defaulting to one hardcoded branch.
   */
  initialBranch?: BranchFilter
}

const HomePage: FC<HomePageProps> = ({
  onSignOut,
  theme: themeProp,
  onToggleTheme: onToggleThemeProp,
  initialBranch = 'Kedamaian',
}) => {
  const [activeBranch, setActiveBranch] = useState<BranchFilter>(initialBranch)
  const [activeTab, setActiveTab] = useState<AppTabId>('dashboard')
  /**
   * @description Single global search query, owned here and rendered by
   * TopBar, so every tab that supports search (Orders, Customers, Product
   * Catalog) shares one search field in the main header instead of each
   * tab having its own. Cleared whenever the person switches to a tab (or
   * Product sub-tab) where it means something different, so a leftover
   * query from one context doesn't silently filter another.
   */
  const [searchQuery, setSearchQuery] = useState('')
  const [isNewOrderOpen, setIsNewOrderOpen] = useState<boolean>(false)
  const userRole = useUserStore((state) => state.role)
  const actorName = useUserStore((state) => state.name)
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] =
    useState<boolean>(false)
  /**
   * @description Controls visibility of the TV Dashboard overlay (desktop-only).
   */
  const [isTvDashboardOpen, setIsTvDashboardOpen] = useState<boolean>(false)
  const [activeOrdersSubTab, setActiveOrdersSubTab] =
    useState<OrdersSubTabId>('today')
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined)
  /**
   * @description Which sub-tab is active inside the merged "Product" tab
   * (Inventory vs Product Catalog). Lifted up to Home so shortcuts like the
   * dashboard's "Product catalog" card can deep-link straight into the
   * catalog sub-tab instead of always landing on Inventory.
   */
  const [productSubTab, setProductSubTab] =
    useState<ProductSubTabId>('inventory')

  // Home can manage its own theme instance if the caller (App.tsx) didn't
  // pass one down, so this component still works standalone.
  const ownTheme = useTheme()
  const theme = themeProp ?? ownTheme.theme
  const onToggleTheme = onToggleThemeProp ?? ownTheme.toggleTheme

  const { greeting, formattedDate } = getDashboardHeaderMeta()

  /**
   * @description Real, branch-scoped order counts for the Orders tab header
   * chips — previously hardcoded literals that never matched the list below
   * them (bug 1.2). Derived from the same data source OrdersTableView uses,
   * via useBranchOrderCounts, so they can't drift apart again.
   */
  const orderCounts = useBranchOrderCounts(activeBranch)

  // Data + permissions for the Finance tab's two verification queues.
  const allOrders = useOrdersStore((state) => state.orders)
  const branchOrders =
    activeBranch === 'All'
      ? allOrders
      : allOrders.filter((order) => order.branch === activeBranch)
  const allTransactions = useFinanceStore((state) => state.transactions)
  const branchTransactions = getBranchTransactions(allTransactions, activeBranch)
  const canVerifyFinance = canVerifyOrder(userRole)
  const canResolveFinanceRequest = canResolveChangeRequest(userRole)

  /**
   * @description Switches the active top-level tab and clears the global
   * search query, since a query typed for one tab (e.g. an order number)
   * rarely means anything on another (e.g. customers). Use this instead of
   * calling setActiveTab directly anywhere search should reset.
   */
  const handleTabChange = (tab: AppTabId) => {
    setSearchQuery('')
    setActiveTab(tab)
  }

  const goToOrders = () => {
    handleTabChange('orders')
    setActiveOrdersSubTab('today')
  }

  /**
   * @description Central navigation handler passed to dashboard sections.
   * Translates the virtual 'catalog' target into "open Product tab, on the
   * Product Catalog sub-tab"; everything else just switches tabs normally.
   */
  const handleNavigate = (tab: AppTabId) => {
    if (tab === 'catalog') {
      handleTabChange('stock')
      setProductSubTab('catalog')
      return
    }
    handleTabChange(tab)
  }

  /**
   * @description Switches the Product tab's sub-tab (Inventory vs Product
   * Catalog). Search now works on both, so the query is preserved across
   * the switch instead of being cleared.
   */
  const handleProductSubTabChange = (tab: ProductSubTabId) => {
    setProductSubTab(tab)
  }

  /**
   * @description Determines whether the main top bar's search field should
   * show for the current tab, and what it should say/search, so search
   * stays in one shared place instead of living on each tab individually.
   */
  const searchConfig: { show: boolean; placeholder: string } =
    activeTab === 'orders'
      ? { show: true, placeholder: 'Search orders, customer, phone, or ID…' }
      : activeTab === 'customers'
        ? { show: true, placeholder: 'Search name, phone, or email' }
        : activeTab === 'stock'
          ? {
              show: true,
              placeholder:
                productSubTab === 'catalog'
                  ? 'Search products, SKU...'
                  : 'Search inventory items...',
            }
          : { show: false, placeholder: '' }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop sidebar (hidden on mobile) */}
      <DesktopSidebar
        activeBranch={activeBranch}
        onBranchChange={setActiveBranch}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenTvDashboard={() => setIsTvDashboardOpen(true)}
        onSignOut={onSignOut}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      {/* Main vertical layout */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <TopBar
          activeBranch={activeBranch}
          onBranchChange={setActiveBranch}
          onOpenNotifications={() => setIsNotificationCenterOpen(true)}
          onSignOut={onSignOut}
          theme={theme}
          onToggleTheme={onToggleTheme}
          showSearch={searchConfig.show}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          searchPlaceholder={searchConfig.placeholder}
        />

        <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-5 pb-24 sm:px-6 sm:py-7 sm:pb-8 lg:px-8">
          {activeTab === 'dashboard' && (
            <DashboardTab
              activeBranch={activeBranch}
              userRole={userRole}
              greeting={greeting}
              formattedDate={formattedDate}
              onNavigate={handleNavigate}
              onGoToOrders={goToOrders}
              onGoToStock={() => {
                handleTabChange('stock')
                setProductSubTab('inventory')
              }}
            />
          )}

          {activeTab === 'orders' && canAccessSection(userRole, 'orders') && (
            <section className="space-y-3 sm:space-y-4">
              <OrdersTabHeader
                activeOrdersSubTab={activeOrdersSubTab}
                orderCounts={orderCounts}
                canCreateOrder={canEditSection(userRole, 'orders')}
                onNewOrder={() => setIsNewOrderOpen(true)}
              />

              <OrdersSubTabs
                activeTab={activeOrdersSubTab}
                onTabChange={setActiveOrdersSubTab}
                dateRange={dateRange}
                onDateRangeChange={setDateRange}
              />

              <OrdersTableView
                activeScope={activeOrdersSubTab}
                activeBranch={activeBranch}
                dateRange={dateRange}
                searchQuery={searchQuery}
                onSearchQueryChange={setSearchQuery}
              />
            </section>
          )}

          {activeTab === 'revenue' && canAccessSection(userRole, 'revenue') && (
            <RevenueDashboard activeBranch={activeBranch} />
          )}

          {activeTab === 'finance' && canAccessSection(userRole, 'finance') && (
            <section className="space-y-4">
              <OrderTransactionVerificationQueue
                orders={branchOrders}
                canVerify={canVerifyFinance}
                canResolveRequest={canResolveFinanceRequest}
                actorName={actorName}
              />
              <InternalTransactionVerificationQueue
                transactions={branchTransactions}
                canVerify={canVerifyFinance}
                actorName={actorName}
              />
              {/* Owner-only storefront payment settings template. Component
                  self-gates on role === 'owner', so it's safe to render
                  unconditionally here — everyone else sees nothing. */}
              <PaymentMethodSettings />
            </section>
          )}

          {activeTab === 'hr' && canAccessSection(userRole, 'hr') && (
            <HrTabContent activeBranch={activeBranch} />
          )}

          {activeTab === 'stock' && canAccessSection(userRole, 'stock') && (
            <ProductTabContent
              activeBranch={activeBranch}
              activeSubTab={productSubTab}
              onSubTabChange={handleProductSubTabChange}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
            />
          )}

          {activeTab === 'customers' && canAccessSection(userRole, 'customers') && (
            <CustomersTabContent
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
            />
          )}
        </main>

        {/* Mobile bottom tab bar (hidden on desktop) */}
        <div className="lg:hidden">
          <BottomTabBar
            activeTab={activeTab}
            onTabChange={handleTabChange}
            onOpenNewOrder={() => setIsNewOrderOpen(true)}
          />
        </div>
      </div>

      {/* New Order sheet overlay, opened from the main button or bottom tab bar */}
      <NewOrderSheet
        open={isNewOrderOpen}
        onClose={() => setIsNewOrderOpen(false)}
        activeBranch={activeBranch}
      />

      <NotificationCenter
        open={isNotificationCenterOpen}
        onClose={() => setIsNotificationCenterOpen(false)}
      />

      {/* TV Dashboard overlay (desktop-only entry via sidebar; read-only) */}
      {isTvDashboardOpen && (
        <TvDashboard onClose={() => setIsTvDashboardOpen(false)} />
      )}
    </div>
  )
}

export default HomePage
