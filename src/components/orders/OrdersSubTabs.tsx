/**
 * @file OrdersSubTabs.tsx
 * @description Primary date range scope control for the Orders view.
 * Exposes three scopes: Today, Tomorrow, and Custom Date Range.
 */

import { useEffect, useState, type FC } from 'react'
import { Popover, PopoverTrigger, PopoverContent } from '../ui/popover'
import { Calendar } from '../ui/calendar'
import { Calendar as CalendarIcon } from 'lucide-react'
import { format } from 'date-fns'
import type { DateRange } from 'react-day-picker'

/**
 * @description Life cycle identifiers for the Orders tabs.
 */
export type OrdersSubTabId = 'today' | 'future' | 'custom'

/**
 * @description Props for the OrdersSubTabs segmented control.
 */
export interface OrdersSubTabsProps {
  /** Currently active lifecycle tab. */
  activeTab: OrdersSubTabId
  /** Handler fired when the user selects a different lifecycle tab. */
  onTabChange: (tab: OrdersSubTabId) => void
  /** The selected date range for Custom filter. */
  dateRange?: DateRange
  /** Handler fired when the custom date range is modified. */
  onDateRangeChange?: (range: DateRange | undefined) => void
}

export const OrdersSubTabs: FC<OrdersSubTabsProps> = ({
  activeTab,
  onTabChange,
  dateRange,
  onDateRangeChange,
}) => {
  const tabs: { id: OrdersSubTabId; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'future', label: 'Future' },
    { id: 'custom', label: 'Custom' },
  ]

  /**
   * @description Controls whether the custom date popover is open.
   */
  const [isCustomPopoverOpen, setIsCustomPopoverOpen] = useState(false)
  /**
   * @description Draft selection inside the popover. Nothing is applied to the
   * actual orders list (via onDateRangeChange) until the person taps "Show" —
   * previously every calendar click applied + closed the popover immediately,
   * which made picking a full range (start + end day) awkward and gave no
   * chance to review the range before it took effect.
   */
  const [draftRange, setDraftRange] = useState<DateRange | undefined>(dateRange)

  useEffect(() => {
    if (isCustomPopoverOpen) {
      setDraftRange(dateRange)
    }
  }, [isCustomPopoverOpen, dateRange])

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const addDays = (date: Date, days: number) => {
    const next = new Date(date)
    next.setDate(next.getDate() + days)
    return next
  }

  const presetOptions: { label: string; range: DateRange }[] = [
    { label: 'Today', range: { from: today, to: today } },
    {
      label: 'Tomorrow',
      range: { from: addDays(today, 1), to: addDays(today, 1) },
    },
    {
      label: 'Yesterday',
      range: { from: addDays(today, -1), to: addDays(today, -1) },
    },
    {
      label: 'Next week',
      range: { from: addDays(today, 1), to: addDays(today, 7) },
    },
    {
      label: 'Last week',
      range: { from: addDays(today, -7), to: addDays(today, -1) },
    },
    {
      label: 'Last 30 days',
      range: { from: addDays(today, -30), to: today },
    },
  ]

  return (
    <nav
      aria-label="Orders lifecycle view"
      className="no-scrollbar w-full overflow-x-auto pb-1 [&>div]:min-w-fit"
    >
      <div className="inline-flex items-center gap-1 rounded-full border border-border bg-muted p-1">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab

          if (tab.id === 'custom') {
            return (
              <Popover
                key={tab.id}
                open={isCustomPopoverOpen}
                onOpenChange={setIsCustomPopoverOpen}
              >
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onTabChange('custom')}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                      isActive
                        ? 'bg-card text-foreground shadow-ios-sm ring-1 ring-primary/25'
                        : 'text-muted-foreground hover:bg-card hover:text-foreground'
                    }`}
                    role="tab"
                    aria-selected={isActive}
                  >
                    <span>
                      {dateRange?.from ? (
                        <>
                          {format(dateRange.from, 'dd MMM')}
                          {dateRange.to && dateRange.to.getTime() !== dateRange.from.getTime()
                            ? ` - ${format(dateRange.to, 'dd MMM')}`
                            : ''}
                        </>
                      ) : (
                        'Custom'
                      )}
                    </span>
                    <CalendarIcon className="ml-1 h-3.5 w-3.5 opacity-60" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-[21rem] border border-border bg-popover p-3" align="start">
                  <div className="mb-2 grid grid-cols-2 gap-1.5">
                    {presetOptions.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setDraftRange(preset.range)}
                        className={`rounded-xs px-2.5 py-2 text-left text-xs font-medium transition ${
                          draftRange?.from?.getTime() === preset.range.from?.getTime() &&
                          draftRange?.to?.getTime() === preset.range.to?.getTime()
                            ? 'bg-primary/15 text-primary ring-1 ring-primary/30'
                            : 'bg-muted text-foreground hover:bg-card'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <Calendar
                    initialFocus
                    mode="range"
                    defaultMonth={draftRange?.from}
                    selected={draftRange}
                    onSelect={setDraftRange}
                    numberOfMonths={1}
                  />
                  {/* Explicit confirm step: nothing is applied to the orders
                      list until this is tapped, so picking a range doesn't
                      flicker/re-filter on every intermediate click. */}
                  <div className="mt-2 flex justify-end border-t border-border/70 pt-2">
                    <button
                      type="button"
                      disabled={!draftRange?.from}
                      onClick={() => {
                        onDateRangeChange?.(draftRange)
                        onTabChange('custom')
                        setIsCustomPopoverOpen(false)
                      }}
                      className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-full bg-primary px-5 text-xs font-medium text-white shadow-ios-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Show
                    </button>
                  </div>
                </PopoverContent>
              </Popover>
            )
          }

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-card text-foreground shadow-ios-sm ring-1 ring-primary/25'
                  : 'text-muted-foreground hover:bg-card hover:text-foreground'
              }`}
              role="tab"
              aria-selected={isActive}
            >
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
