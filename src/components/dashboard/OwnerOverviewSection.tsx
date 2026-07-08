/**
 * @file OwnerOverviewSection.tsx
 * @description Owner-only block on the Dashboard tab: revenue chart plus the
 * activity timeline. Only ever rendered for the 'owner' role — kept as its
 * own component so that role gate lives in one obvious place.
 */

import type { FC } from 'react'
import type { BranchFilter } from '../../types/orders'
import { RevenueDashboard } from './RevenueDashboard'
import { ActivityTimeline } from './ActivityTimeline'
import type { AppTabId } from '../../pages/Home'

export interface OwnerOverviewSectionProps {
  activeBranch: BranchFilter
  onNavigate: (tab: AppTabId) => void
}

const CATEGORY_TAB: Record<string, AppTabId> = {
  Order: 'orders',
  Stock: 'stock',
  Finance: 'finance',
  HR: 'hr',
}

export const OwnerOverviewSection: FC<OwnerOverviewSectionProps> = ({
  activeBranch,
  onNavigate,
}) => (
  <>
    <RevenueDashboard activeBranch={activeBranch} />
    <ActivityTimeline
      onOpenCategory={(category) => {
        const tab = CATEGORY_TAB[category]
        if (tab) onNavigate(tab)
      }}
    />
  </>
)
