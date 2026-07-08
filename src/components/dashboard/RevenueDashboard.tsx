/**
 * @file RevenueDashboard.tsx
 * @description Owner-only Revenue Dashboard. Presentational component that
 * renders numbers computed entirely by revenueDomain — no business logic
 * lives here. Data is derived from the same combined order set used by
 * Orders + TV Dashboard (live store orders + seeded mock orders), so figures
 * stay consistent across the app.
 */

import type { FC } from 'react'
import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Download } from 'lucide-react'
import { useOrdersStore } from '../../store/ordersStore'
import { OverviewStatCard, OverviewStatGrid } from '../ui/overview-card'
import type { BranchFilter, OrderTableRow } from '../../types/orders'
import {
  getPaymentStatusBreakdown,
  getRevenueByBranch,
  getRevenueSummary,
  getRevenueTrend,
  getSourceBreakdown,
  getTopCustomers,
} from '../../domain/revenueDomain'

export interface RevenueDashboardProps {
  /**
   * @description Active branch chosen from the global switcher (top bar +
   * sidebar). Revenue used to have its own separate "All branches /
   * Kedamaian / Pahoman" selector here, out of sync with the rest of the
   * app — removed in favor of this single global source of truth.
   */
  activeBranch: BranchFilter
}

/** @description Shared IDR formatter, following the convention used elsewhere in the app. */
const idrFormatter = new Intl.NumberFormat('id-ID')

/** @description Formats a raw IDR number as "Rp 1.234.000". */
const formatIdr = (value: number): string => `Rp ${idrFormatter.format(Math.round(value))}`

/** @description Human-friendly labels for payment status badges. */
const PAYMENT_STATUS_LABEL: Record<string, string> = {
  paid: 'Paid',
  partial: 'Partial',
  unpaid: 'Unpaid',
  refund_pending: 'Refund pending',
  refunded: 'Refunded',
}

/** @description Human-friendly labels for order source badges. */
const SOURCE_LABEL: Record<string, string> = {
  whatsapp: 'WhatsApp',
  walk_in: 'Walk-in',
  customer_app: 'Customer app',
}

/** @description Converts a list of orders into a downloadable CSV string. */
const buildCsv = (orders: OrderTableRow[]): string => {
  const header = [
    'Order number',
    'Customer',
    'Branch',
    'Status',
    'Payment status',
    'Source',
    'Total (IDR)',
    'Created at',
  ]
  const rows = orders.map((order) => [
    order.orderNumber,
    order.customerName,
    order.branch,
    order.status,
    order.paymentStatus,
    order.source,
    String(order.totalIdr),
    order.createdAtLabel,
  ])
  return [header, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n')
}

/** @description Triggers a browser download of a CSV string. */
const downloadCsv = (filename: string, csv: string) => {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/** @description Value text sizing shared by all Revenue overview cards. */
const REVENUE_VALUE_CLASS =
  'font-display text-2xl font-semibold leading-tight tracking-[-0.02em] text-foreground sm:text-3xl'

/**
 * @description Owner Revenue Dashboard: totals, trend, branch comparison,
 * top customers, and payment/source breakdowns, with a CSV export action.
 */
export const RevenueDashboard: FC<RevenueDashboardProps> = ({ activeBranch }) => {
  const allOrders = useOrdersStore((state) => state.orders)
  // Map the global 'All' filter value onto the revenue domain's 'all' scope
  // key — everything below now follows the one global branch switcher
  // instead of keeping its own separate selector.
  const branchScope = activeBranch === 'All' ? 'all' : activeBranch
  const [trendDays, setTrendDays] = useState<7 | 14 | 30>(14)

  const summary = useMemo(
    () => getRevenueSummary(allOrders, { branch: branchScope, windowDays: 30 }),
    [allOrders, branchScope],
  )

  const trend = useMemo(
    () => getRevenueTrend(allOrders, { branch: branchScope, days: trendDays }),
    [allOrders, branchScope, trendDays],
  )

  const branchRevenue = useMemo(() => getRevenueByBranch(allOrders), [allOrders])
  const topCustomers = useMemo(() => getTopCustomers(allOrders, 5), [allOrders])
  const paymentBreakdown = useMemo(() => getPaymentStatusBreakdown(allOrders), [allOrders])
  const sourceBreakdown = useMemo(() => getSourceBreakdown(allOrders), [allOrders])

  const scopedOrdersForExport = useMemo(
    () =>
      branchScope === 'all'
        ? allOrders
        : allOrders.filter((order) => order.branch === branchScope),
    [allOrders, branchScope],
  )

  const handleExport = () => {
    const csv = buildCsv(scopedOrdersForExport)
    const scopeLabel = branchScope === 'all' ? 'all-branches' : branchScope.toLowerCase()
    downloadCsv(`fleurstales-revenue-${scopeLabel}.csv`, csv)
  }

  const maxBranchRevenue = Math.max(1, ...branchRevenue.map((entry) => entry.totalIdr))
  const totalPaymentIdr = Math.max(
    1,
    paymentBreakdown.reduce((sum, entry) => sum + entry.totalIdr, 0),
  )
  const totalSourceIdr = Math.max(
    1,
    sourceBreakdown.reduce((sum, entry) => sum + entry.totalIdr, 0),
  )

  return (
    <section className="space-y-4">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-lg font-semibold tracking-[-0.02em] text-foreground">
            Revenue
          </h1>
          <p className="text-xs text-muted-foreground">
            Business-wide revenue reporting, Owner-only. Scoped to{' '}
            {activeBranch === 'All' ? 'all branches' : activeBranch} — use the
            branch switcher in the top bar to change this.
          </p>
        </div>

        <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
          <button
            type="button"
            onClick={handleExport}
            aria-label="Export CSV"
            className="tap-scale inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06),0_6px_16px_-4px_hsl(var(--primary)/0.45)] transition hover:brightness-[1.04]"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export CSV</span>
            <span className="sm:hidden">CSV</span>
          </button>
        </div>
      </header>

      {/* Summary cards */}
      <OverviewStatGrid>
        <OverviewStatCard
          label="Revenue (30d)"
          value={formatIdr(summary.totalRevenueIdr)}
          valueClassName={REVENUE_VALUE_CLASS}
          helper={
            summary.growthPercent === null
              ? 'No prior period data'
              : `${summary.growthPercent >= 0 ? '+' : ''}${summary.growthPercent.toFixed(1)}% vs previous 30d`
          }
          tone={
            summary.growthPercent === null
              ? 'default'
              : summary.growthPercent >= 0
                ? 'success'
                : 'danger'
          }
        />
        <OverviewStatCard
          label="Orders (30d)"
          value={String(summary.orderCount)}
          valueClassName={REVENUE_VALUE_CLASS}
          helper="Excludes cancelled / failed"
          tone="default"
        />
        <OverviewStatCard
          label="Avg. order value"
          value={formatIdr(summary.averageOrderValueIdr)}
          valueClassName={REVENUE_VALUE_CLASS}
          helper="Per completed order"
          tone="default"
        />
        <OverviewStatCard
          label="Branches reporting"
          value={String(branchRevenue.length)}
          valueClassName={REVENUE_VALUE_CLASS}
          helper={branchRevenue.map((entry) => entry.branch).join(' · ') || 'No data yet'}
          tone="default"
        />
      </OverviewStatGrid>

      {/* Revenue trend */}
      <div className="rounded-lg border border-border/70 bg-card p-4 shadow-ios sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-2xs font-semibold text-muted-foreground">
              Revenue trend
            </h2>
            <p className="text-xs text-muted-foreground">
              Daily revenue, most recent {trendDays} days
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-full border border-border bg-muted p-1 text-2xs">
            {([7, 14, 30] as const).map((option) => {
              const isActive = trendDays === option
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setTrendDays(option)}
                  className={`rounded-full px-2.5 py-1 font-medium transition ${
                    isActive
                      ? 'bg-card text-foreground shadow-ios-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {option}d
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-3 h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trend} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.32} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                axisLine={{ stroke: 'hsl(var(--border))' }}
                tickLine={false}
                interval={trendDays > 14 ? 3 : 1}
              />
              <YAxis
                tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value: number) =>
                  value >= 1_000_000 ? `${(value / 1_000_000).toFixed(1)}jt` : `${value / 1000}rb`
                }
                width={40}
              />
              <Tooltip
                cursor={{ stroke: 'hsl(var(--primary))', strokeWidth: 1 }}
                contentStyle={{
                  borderRadius: 12,
                  border: '1px solid hsl(var(--border))',
                  background: 'hsl(var(--popover))',
                  fontSize: 12,
                }}
                formatter={(value: number) => [formatIdr(value), 'Revenue']}
              />
              <Area
                type="monotone"
                dataKey="totalIdr"
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                fill="url(#revenueFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Branch comparison */}
        <div className="rounded-lg border border-border/70 bg-card p-4 shadow-ios sm:p-5">
          <h2 className="text-2xs font-semibold text-muted-foreground">
            Branch comparison
          </h2>
          <div className="mt-3 space-y-3">
            {branchRevenue.length === 0 && (
              <p className="text-xs text-muted-foreground">No revenue recorded yet.</p>
            )}
            {branchRevenue.map((entry) => (
              <div key={entry.branch}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">{entry.branch}</span>
                  <span className="text-muted-foreground">
                    {formatIdr(entry.totalIdr)} · {entry.orderCount} orders
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${(entry.totalIdr / maxBranchRevenue) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top customers */}
        <div className="rounded-lg border border-border/70 bg-card p-4 shadow-ios sm:p-5">
          <h2 className="text-2xs font-semibold text-muted-foreground">
            Top customers
          </h2>
          <div className="mt-3 space-y-2">
            {topCustomers.length === 0 && (
              <p className="text-xs text-muted-foreground">No customer revenue yet.</p>
            )}
            {topCustomers.map((entry, index) => (
              <div
                key={entry.customerName}
                className="flex items-center justify-between rounded-xl bg-muted px-3 py-2"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-2xs font-semibold text-primary">
                    {index + 1}
                  </span>
                  <div className="leading-tight">
                    <p className="text-xs font-medium text-foreground">
                      {entry.customerName}
                    </p>
                    <p className="text-2xs text-muted-foreground">
                      {entry.orderCount} order{entry.orderCount === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-foreground">
                  {formatIdr(entry.totalIdr)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Payment status breakdown */}
        <div className="rounded-lg border border-border/70 bg-card p-4 shadow-ios sm:p-5">
          <h2 className="text-2xs font-semibold text-muted-foreground">
            Payment status
          </h2>
          <div className="mt-3 space-y-2.5">
            {paymentBreakdown.map((entry) => (
              <div key={entry.status}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    {PAYMENT_STATUS_LABEL[entry.status] ?? entry.status}
                  </span>
                  <span className="text-muted-foreground">
                    {formatIdr(entry.totalIdr)} · {entry.count}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full ${
                      entry.status === 'paid'
                        ? 'bg-success'
                        : entry.status === 'partial'
                          ? 'bg-warning'
                          : entry.status === 'unpaid'
                            ? 'bg-destructive'
                            : 'bg-info'
                    }`}
                    style={{ width: `${(entry.totalIdr / totalPaymentIdr) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Source breakdown */}
        <div className="rounded-lg border border-border/70 bg-card p-4 shadow-ios sm:p-5">
          <h2 className="text-2xs font-semibold text-muted-foreground">
            Revenue by source
          </h2>
          <div className="mt-3 space-y-2.5">
            {sourceBreakdown.map((entry) => (
              <div key={entry.source}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    {SOURCE_LABEL[entry.source] ?? entry.source}
                  </span>
                  <span className="text-muted-foreground">
                    {formatIdr(entry.totalIdr)} · {entry.count}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-info"
                    style={{ width: `${(entry.totalIdr / totalSourceIdr) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

export default RevenueDashboard
