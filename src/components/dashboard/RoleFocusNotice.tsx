/**
 * @file RoleFocusNotice.tsx
 * @description Explains to Finance and HR users why their Dashboard tab
 * looks narrower than Admin/Owner's (operational controls are intentionally
 * hidden for these roles). Renders nothing for any other role.
 */

import type { FC } from 'react'
import type { UserRole } from '../../store/userStore'

export interface RoleFocusNoticeProps {
  userRole: UserRole
}

export const RoleFocusNotice: FC<RoleFocusNoticeProps> = ({ userRole }) => {
  if (userRole === 'finance') {
    return (
      <p className="text-sm text-muted-foreground">
        This view is focused on payment, transaction, and verification
        alerts. Operational controls are available to Admin/Owner.
      </p>
    )
  }

  if (userRole === 'hr') {
    return (
      <section className="space-y-3 rounded-xs bg-card p-4 shadow-ios-sm ring-1 ring-border/70">
        <h2 className="text-xs font-semibold text-muted-foreground">
          HR focus
        </h2>
        <p className="text-sm text-muted-foreground">
          Attendance, staffing, and HR-related alerts are surfaced here.
          Order-level controls remain in the Admin view.
        </p>
      </section>
    )
  }

  return null
}
