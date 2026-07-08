/**
 * @file ModuleShortcuts.tsx
 * @description Mobile-only shortcut cards into Revenue, Finance, and HR
 * (desktop reaches these via the sidebar instead). Each shortcut is only
 * rendered when the current role can access that section, using the same
 * permission checks as the sidebar and tab router so they can't drift apart.
 */

import type { FC, ReactNode } from 'react'
import { ArrowRight, BarChart3, BookOpen, CreditCard, Users } from 'lucide-react'
import type { UserRole } from '../../store/userStore'
import { canAccessSection } from '../../config/permissions'
import type { AppTabId } from '../../pages/Home'

const ShortcutButton: FC<{
  icon: ReactNode
  label: string
  onClick: () => void
}> = ({ icon, label, onClick }) => (
  // Restyled to sit inside the same soft-card language as the rest of the
  // dashboard (bg-card + ring + shadow-ios-sm). The previous solid
  // bg-foreground block read as a jarring, unrelated "ad" element against
  // the otherwise pastel surface — same information, calmer presentation.
  <button
    type="button"
    onClick={onClick}
    className="tap-scale flex min-h-12 items-center justify-between rounded-xs bg-card px-4 py-3 text-left shadow-ios-sm ring-1 ring-border/70 transition hover:bg-accent/60 lg:hidden"
  >
    <div className="flex items-center gap-3">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
        {icon}
      </span>
      <p className="text-sm font-semibold text-foreground">{label}</p>
    </div>
    <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
  </button>
)

export interface ModuleShortcutsProps {
  userRole: UserRole
  onNavigate: (tab: AppTabId) => void
}

export const ModuleShortcuts: FC<ModuleShortcutsProps> = ({
  userRole,
  onNavigate,
}) => (
  <>
    {userRole === 'owner' && canAccessSection(userRole, 'revenue') && (
      <ShortcutButton
        icon={<BarChart3 className="h-4 w-4" />}
        label="Revenue reports"
        onClick={() => onNavigate('revenue')}
      />
    )}
    {canAccessSection(userRole, 'catalog') && (
      <ShortcutButton
        icon={<BookOpen className="h-4 w-4" />}
        label="Product catalog"
        onClick={() => onNavigate('catalog')}
      />
    )}
    {canAccessSection(userRole, 'finance') && (
      <ShortcutButton
        icon={<CreditCard className="h-4 w-4" />}
        label="Transactions & payments"
        onClick={() => onNavigate('finance')}
      />
    )}
    {canAccessSection(userRole, 'hr') && (
      <ShortcutButton
        icon={<Users className="h-4 w-4" />}
        label="Employees & attendance"
        onClick={() => onNavigate('hr')}
      />
    )}
  </>
)
