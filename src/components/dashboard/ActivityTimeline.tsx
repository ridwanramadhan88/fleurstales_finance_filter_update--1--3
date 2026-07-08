/**
 * @file ActivityTimeline.tsx
 * @description Compact timeline of recent system activities for the Fleurstales dashboard.
 */

import type { FC } from 'react'
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'

/**
 * @description Single activity item metadata.
 */
interface ActivityItem {
  /** Short description of the activity. */
  title: string
  /** Category or related module. */
  category: 'Order' | 'Stock' | 'Finance' | 'HR'
  /** Human-friendly time marker. */
  time: string
}

/**
 * @description Props for the ActivityTimeline component.
 */
export interface ActivityTimelineProps {
  /** List of recent activities to display. */
  items?: ActivityItem[]
  /** Opens the relevant module when an activity is clicked. */
  onOpenCategory?: (category: ActivityItem['category']) => void
}

/**
 * @description Pill showing the category of an activity item.
 */
const ActivityCategoryPill: FC<{ category: ActivityItem['category'] }> = ({
  category,
}) => {
  const tones: Record<ActivityItem['category'], string> = {
    Order: 'bg-primary/10 text-primary ring-primary/15',
    Stock: 'bg-info/10 text-info ring-info/15',
    Finance: 'bg-success/10 text-success ring-success/15',
    HR: 'bg-info/10 text-info ring-info/15',
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ${tones[category]}`}
    >
      {category}
    </span>
  )
}

/**
 * @description Vertical list of recent activities with subtle Apple-like styling.
 */
export const ActivityTimeline: FC<ActivityTimelineProps> = ({
  items,
  onOpenCategory,
}) => {
  const effectiveItems: ActivityItem[] =
    items ??
    [
      {
        title: 'Order KDM-2026-0042 marked Processing',
        category: 'Order',
        time: '5 min ago',
      },
      {
        title: 'Stock transfer requested: Kedamaian → Pahoman',
        category: 'Stock',
        time: '12 min ago',
      },
      {
        title: 'Refund requested for PHM-2026-0033',
        category: 'Finance',
        time: '25 min ago',
      },
      {
        title: 'Dita clocked in at Kedamaian',
        category: 'HR',
        time: '1 hr ago',
      },
    ]

  const [expanded, setExpanded] = useState(false)

  return (
    <section aria-label="Recent activity" className="rounded-xs bg-card p-4 shadow-ios-sm ring-1 ring-border/70">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2"
      >
        <h2 className="text-xs font-semibold text-muted-foreground">
          Live activity
        </h2>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`}
        />
      </button>

      {expanded && (
        <ol className="mt-2 space-y-2">
          {effectiveItems.map((item) => (
            <li key={item.title}>
              <button
                type="button"
                onClick={() => onOpenCategory?.(item.category)}
                className="flex w-full cursor-pointer gap-2 rounded-xs px-2 py-2 text-left transition hover:bg-muted"
              >
                <div className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-muted-foreground/30" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {item.title}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <ActivityCategoryPill category={item.category} />
                    <span className="text-2xs text-muted-foreground">
                      {item.time}
                    </span>
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
