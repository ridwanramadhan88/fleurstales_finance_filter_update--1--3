/**
 * @file OperationsSection.tsx
 * @description Live operations strip + active orders list, shown to
 * Admin/Owner/Employee roles on the Dashboard tab (Finance and HR get a
 * narrower, role-focused view instead — see RoleFocusNotice).
 */

import type { FC } from 'react'
import type { BranchFilter } from '../../types/orders'
import { LiveOperationsStrip } from './LiveOperationsStrip'
import { ActiveOrdersList } from './ActiveOrdersList'

export interface OperationsSectionProps {
  activeBranch: BranchFilter
}

export const OperationsSection: FC<OperationsSectionProps> = ({
  activeBranch,
}) => (
  <section className="space-y-3">
    <LiveOperationsStrip activeBranch={activeBranch} />
    <div className="rounded-xs bg-card p-3 shadow-ios-sm ring-1 ring-border/70 sm:p-4">
      <ActiveOrdersList activeBranch={activeBranch} />
    </div>
  </section>
)
