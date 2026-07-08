/**
 * @file BranchSelect.tsx
 * @description Post-login branch picker. Shown once right after a staff
 * member signs in, before the main app shell mounts. The branch chosen here
 * seeds the single global branch filter (top bar + sidebar switcher) that
 * every page and list in the app reads from, so the whole app opens already
 * scoped to what they picked instead of always defaulting to one branch.
 */

import type { FC } from 'react'
import { useState } from 'react'
import { Building2, ChevronRight, Store } from 'lucide-react'
import type { BranchFilter } from '../types/orders'
import { BRANCH_FILTER_OPTIONS } from '../types/orders'

/**
 * @description Props for the BranchSelect page.
 */
export interface BranchSelectPageProps {
  /** Called with the chosen branch scope once confirmed. */
  onSelect: (branch: BranchFilter) => void
  /** Signs the person back out to the role-select screen. */
  onBack: () => void
}

/**
 * @description Human-readable description shown under each branch option.
 */
const BRANCH_DESCRIPTIONS: Record<BranchFilter, string> = {
  All: 'See combined data across every branch — orders, stock, finance, and reporting.',
  Kedamaian: 'Scope the whole app to the Kedamaian branch only.',
  Pahoman: 'Scope the whole app to the Pahoman branch only.',
}

/**
 * @description Full-screen branch picker shown right after sign-in.
 * Matches the visual language of the role-select Login screen.
 */
export const BranchSelectPage: FC<BranchSelectPageProps> = ({
  onSelect,
  onBack,
}) => {
  const [selected, setSelected] = useState<BranchFilter | null>(null)

  const handleContinue = () => {
    if (!selected) return
    onSelect(selected)
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-foreground text-background shadow-ios">
            <Building2 className="h-6 w-6" strokeWidth={2.4} />
          </div>
          <div>
            <h1 className="font-display text-lg font-semibold tracking-[-0.02em] text-foreground">
              Choose a branch
            </h1>
            <p className="text-xs text-muted-foreground">
              This sets what the whole app shows you — you can change it any
              time from the top bar.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {BRANCH_FILTER_OPTIONS.map((branch) => {
            const isSelected = selected === branch
            return (
              <button
                key={branch}
                type="button"
                onClick={() => setSelected(branch)}
                aria-pressed={isSelected}
                className={`tap-scale flex w-full items-center gap-3 rounded-xs px-4 py-3 text-left shadow-ios-sm ring-1 transition ${
                  isSelected
                    ? 'bg-card ring-primary/35'
                    : 'bg-card ring-border/70 hover:bg-accent'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                    isSelected
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  <Store className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">
                    {branch === 'All' ? 'All branches' : branch}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {BRANCH_DESCRIPTIONS[branch]}
                  </span>
                </span>
                <ChevronRight
                  className={`h-4 w-4 shrink-0 ${
                    isSelected ? 'text-primary' : 'text-muted-foreground/50'
                  }`}
                />
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={handleContinue}
          disabled={!selected}
          className="tap-scale flex w-full items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-[0_14px_26px_-14px_hsl(var(--primary)/0.85)] transition disabled:cursor-not-allowed disabled:opacity-40"
        >
          Continue
          {selected ? ` with ${selected === 'All' ? 'All branches' : selected}` : ''}
        </button>

        <button
          type="button"
          onClick={onBack}
          className="block w-full text-center text-2xs font-medium text-muted-foreground hover:text-foreground"
        >
          Back to role selection
        </button>
      </div>
    </div>
  )
}

export default BranchSelectPage
