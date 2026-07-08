/**
 * @file DashboardTab.tsx
 * @description Full content of the "Dashboard" tab, composed from smaller
 * role-aware sections. This used to be ~150 lines of inline conditionals
 * directly inside Home.tsx; each role's slice of the dashboard now lives in
 * its own named component, so the branching logic reads top-to-bottom
 * instead of being interleaved with markup.
 */

import type { FC } from 'react'
import type { BranchFilter } from '../../types/orders'
import type { UserRole } from '../../store/userStore'
import type { AppTabId } from '../../pages/Home'
import { canAccessSection } from '../../config/permissions'
import { DashboardHeader } from './DashboardHeader'
import { ModuleShortcuts } from './ModuleShortcuts'
import { OwnerOverviewSection } from './OwnerOverviewSection'
import { OperationsSection } from './OperationsSection'
import { RoleFocusNotice } from './RoleFocusNotice'
import { PriorityActionsPanel } from './PriorityActionsPanel'
import { ActivityTimeline } from './ActivityTimeline'
import { OverviewCards } from './OverviewCards'

const CATEGORY_TAB: Record<string, AppTabId> = {
  Order: 'orders',
  Stock: 'stock',
  Finance: 'finance',
  HR: 'hr',
}

export interface DashboardTabProps {
  activeBranch: BranchFilter
  userRole: UserRole
  greeting: string
  formattedDate: string
  onNavigate: (tab: AppTabId) => void
  onGoToOrders: () => void
  onGoToStock: () => void
}

/**
 * @description Dashboard tab content. Sections are gated per role:
 * - Owner: revenue overview + timeline, no operational controls.
 * - Admin/Owner/Employee: live operations strip + active orders.
 * - Finance/HR: a narrowed, single-purpose notice instead of full ops.
 * - Admin only: legacy overview KPI cards.
 * - Everyone except Owner: priority actions panel + activity timeline.
 */
export const DashboardTab: FC<DashboardTabProps> = ({
  activeBranch,
  userRole,
  greeting,
  formattedDate,
  onNavigate,
  onGoToOrders,
  onGoToStock,
}) => {
  const isOwner = userRole === 'owner'
  const showOperations =
    userRole === 'admin' || userRole === 'owner' || userRole === 'employee'

  return (
    <section className="space-y-4 sm:space-y-5 lg:space-y-6">
      <DashboardHeader
        activeBranch={activeBranch}
        formattedDate={formattedDate}
        greeting={greeting}
        userRole={userRole}
        onOpenOrders={onGoToOrders}
      />

      {isOwner && canAccessSection(userRole, 'revenue') && (
        <OwnerOverviewSection
          activeBranch={activeBranch}
          onNavigate={onNavigate}
        />
      )}

      <ModuleShortcuts userRole={userRole} onNavigate={onNavigate} />

      {userRole === 'admin' && <OverviewCards />}

      {!isOwner && (
        <PriorityActionsPanel
          activeBranch={activeBranch}
          role={userRole}
          onGoToOrders={onGoToOrders}
          onGoToStock={onGoToStock}
        />
      )}

      {showOperations && <OperationsSection activeBranch={activeBranch} />}

      {!isOwner && (
        <ActivityTimeline
          onOpenCategory={(category) => {
            const tab = CATEGORY_TAB[category]
            if (tab) onNavigate(tab)
          }}
        />
      )}

      <RoleFocusNotice userRole={userRole} />
    </section>
  )
}
