/**
 * @file OverviewCards.tsx
 * @description Dashboard overview statistic cards for orders, revenue, at-risk orders, and low stock alerts.
 * Uses the shared OverviewStatCard/OverviewStatGrid so this matches the
 * Stock / Finance / HR / Revenue overview grids everywhere else in the app.
 *
 * Data flow: ordersStore / stockStore (data) → revenueDomain / alertsDomain /
 * stockDomain (logic) → this component (render only). No metric here owns
 * its own state; everything is derived live from shared stores so it stays
 * in sync with Orders, Stock, and Catalog.
 */

import type { FC } from 'react'
import { useMemo } from 'react'
import { OverviewStatCard, OverviewStatGrid } from '../ui/overview-card'
import { useOrdersStore } from '../../store/ordersStore'
import { useStockStore } from '../../store/stockStore'
import { getTodaySummary } from '../../domain/revenueDomain'
import { getOrderAlerts } from '../../domain/alertsDomain'
import { getLowStockItems } from '../../domain/stockDomain'

const idrFormatter = new Intl.NumberFormat('id-ID')

/** @description Formats a raw IDR number as "Rp 1.234.000". */
const formatIdr = (value: number): string => `Rp ${idrFormatter.format(Math.round(value))}`

/** @description Formats a signed delta (e.g. "+3", "-2", "0") for the helper text. */
const formatSignedDelta = (value: number): string => (value > 0 ? `+${value}` : `${value}`)

/** @description Formats a signed percent (e.g. "+12%") for the helper text. */
const formatSignedPercent = (value: number): string =>
  `${value > 0 ? '+' : ''}${Math.round(value)}%`

/**
 * @description Grid of four key KPIs displayed at the top of the dashboard.
 * All values are derived live from Orders and Stock — nothing here is
 * hardcoded or locally owned.
 */
export const OverviewCards: FC = () => {
  const orders = useOrdersStore((state) => state.orders)
  const stockItems = useStockStore((state) => state.items)

  const todaySummary = useMemo(() => getTodaySummary(orders), [orders])
  const orderAlerts = useMemo(() => getOrderAlerts(orders), [orders])
  const lowStockCount = useMemo(() => getLowStockItems(stockItems).length, [stockItems])

  const atRiskCount = orderAlerts.late.length + orderAlerts.dueSoon.length

  return (
    <section aria-label="Today dashboard overview" className="mt-1">
      <OverviewStatGrid>
        <OverviewStatCard
          label="Orders today"
          value={String(todaySummary.ordersToday)}
          helper={`${formatSignedDelta(todaySummary.ordersDeltaVsYesterday)} vs yesterday`}
          tone={todaySummary.ordersDeltaVsYesterday >= 0 ? 'success' : 'danger'}
        />
        <OverviewStatCard
          label="Revenue today"
          value={formatIdr(todaySummary.revenueTodayIdr)}
          valueClassName="text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl"
          helper={
            todaySummary.revenueGrowthPercent === null
              ? 'No data for yesterday'
              : formatSignedPercent(todaySummary.revenueGrowthPercent)
          }
          tone={
            todaySummary.revenueGrowthPercent === null || todaySummary.revenueGrowthPercent >= 0
              ? 'success'
              : 'danger'
          }
        />
        <OverviewStatCard
          label="At-risk / late"
          value={String(atRiskCount)}
          helper={atRiskCount > 0 ? 'Needs attention' : 'All on track'}
          tone={atRiskCount > 0 ? 'danger' : 'success'}
        />
        <OverviewStatCard
          label="Low stock alerts"
          value={String(lowStockCount)}
          helper={lowStockCount > 0 ? 'Review inventory' : 'Stock healthy'}
          tone={lowStockCount > 0 ? 'danger' : 'success'}
        />
      </OverviewStatGrid>
    </section>
  )
}

export default OverviewCards
