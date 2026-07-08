/**
 * @file CustomerSegmentRulesSettings.tsx
 * @description Owner-editable settings for what makes a customer "VIP" in
 * the Customers CRM tab — e.g. a minimum number of orders and/or a minimum
 * lifetime spend. Mirrors the collapsed "Edit / Done" settings pattern used
 * by PaymentMethodSettings (Finance tab) for a consistent page design.
 * Values are read by customerDomain.getCustomerSegment and must not be
 * re-implemented anywhere else in the UI.
 */

import type { FC } from 'react'
import { useState } from 'react'
import { Crown } from 'lucide-react'
import { useCustomerStore } from '../../store/customerStore'
import { useUserStore } from '../../store/userStore'
import type { VipRuleMode } from '../../store/customerStoreTypes'

const modeOptions: { id: VipRuleMode; label: string; description: string }[] = [
  {
    id: 'either',
    label: 'Either',
    description: 'VIP if spend OR order count meets its minimum.',
  },
  {
    id: 'both',
    label: 'Both',
    description: 'VIP only if spend AND order count both meet their minimum.',
  },
  {
    id: 'spend',
    label: 'Spend only',
    description: 'VIP is based only on lifetime spend.',
  },
  {
    id: 'orders',
    label: 'Orders only',
    description: 'VIP is based only on order count.',
  },
]

export const CustomerSegmentRulesSettings: FC = () => {
  const role = useUserStore((state) => state.role)
  const isOwner = role === 'owner'

  const segmentRules = useCustomerStore((state) => state.segmentRules)
  const setSegmentRules = useCustomerStore((state) => state.setSegmentRules)

  const [isEditing, setIsEditing] = useState(false)

  if (!isOwner) return null

  const summaryLabel = (() => {
    const spend = `Rp ${segmentRules.minLifetimeSpend.toLocaleString('id-ID')} spend`
    const orders = `${segmentRules.minOrderCount} orders`
    if (segmentRules.mode === 'spend') return `≥ ${spend}`
    if (segmentRules.mode === 'orders') return `≥ ${orders}`
    if (segmentRules.mode === 'both') return `≥ ${spend} AND ≥ ${orders}`
    return `≥ ${spend} OR ≥ ${orders}`
  })()

  return (
    <section
      aria-label="VIP customer rules"
      className="space-y-3 rounded-lg bg-muted px-3 py-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <Crown className="h-3.5 w-3.5" />
          VIP customer rules
        </h3>
        <button
          type="button"
          onClick={() => setIsEditing((prev) => !prev)}
          className="text-xs font-medium text-primary underline-offset-2 hover:underline"
        >
          {isEditing ? 'Done' : 'Edit'}
        </button>
      </div>

      {!isEditing ? (
        <p className="rounded-lg bg-card px-3 py-2 text-xs text-foreground/90 ring-1 ring-border">
          A customer becomes <span className="font-semibold text-warning">VIP</span>{' '}
          when they reach {summaryLabel}.
        </p>
      ) : (
        <div className="space-y-3">
          <p className="text-2xs text-muted-foreground">
            Choose how the two conditions below combine, then set your
            thresholds. This updates VIP segmentation everywhere immediately.
          </p>

          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {modeOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setSegmentRules({ mode: option.id })}
                title={option.description}
                className={`tap-scale rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                  segmentRules.mode === option.id
                    ? 'border-primary bg-primary/5 text-foreground'
                    : 'border-border bg-card text-foreground/80 hover:bg-accent'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="space-y-1 rounded-lg bg-card px-3 py-2 ring-1 ring-border">
              <label className="text-2xs font-semibold text-muted-foreground/70">
                Minimum lifetime spend (IDR)
              </label>
              <input
                type="number"
                min={0}
                step={50000}
                value={segmentRules.minLifetimeSpend}
                onChange={(event) =>
                  setSegmentRules({
                    minLifetimeSpend: Math.max(
                      0,
                      Number.parseInt(event.target.value, 10) || 0,
                    ),
                  })
                }
                disabled={segmentRules.mode === 'orders'}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
            <div className="space-y-1 rounded-lg bg-card px-3 py-2 ring-1 ring-border">
              <label className="text-2xs font-semibold text-muted-foreground/70">
                Minimum order count
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={segmentRules.minOrderCount}
                onChange={(event) =>
                  setSegmentRules({
                    minOrderCount: Math.max(
                      0,
                      Number.parseInt(event.target.value, 10) || 0,
                    ),
                  })
                }
                disabled={segmentRules.mode === 'spend'}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

export default CustomerSegmentRulesSettings
