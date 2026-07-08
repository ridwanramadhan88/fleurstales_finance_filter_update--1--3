/**
 * @file DashboardHeader.tsx
 * @description Greeting + date header for the Dashboard tab, with a desktop
 * shortcut button into Orders. Pulled out of Home.tsx so the page shell
 * doesn't have to own presentational markup for every section.
 */

import type { FC } from 'react'
import { ArrowRight } from 'lucide-react'
import type { UserRole } from '../../store/userStore'

const ROLE_LABEL: Record<UserRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  finance: 'Finance',
  hr: 'HR',
  employee: 'Admin', // matches prior behavior: any unlisted role fell back to "Admin"
}

export interface DashboardHeaderProps {
  activeBranch: string
  formattedDate: string
  greeting: string
  userRole: UserRole
  onOpenOrders: () => void
}

export const DashboardHeader: FC<DashboardHeaderProps> = ({
  activeBranch,
  formattedDate,
  greeting,
  userRole,
  onOpenOrders,
}) => (
  <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div className="space-y-1">
      <p className="text-sm font-medium text-muted-foreground">
        {activeBranch} · {formattedDate}
      </p>
      <h1 className="font-display text-2xl font-semibold leading-tight text-foreground sm:text-3xl">
        {greeting}, {ROLE_LABEL[userRole]}
      </h1>
    </div>
    <button
      type="button"
      onClick={onOpenOrders}
      className="tap-scale hidden items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-[0_10px_20px_-10px_hsl(var(--primary)/0.65)] transition hover:bg-primary/90 sm:inline-flex"
    >
      <span>Open Orders control</span>
      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  </header>
)
