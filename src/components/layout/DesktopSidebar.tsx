/**
 * @file DesktopSidebar.tsx
 * @description Responsive left sidebar navigation for the Fleurstales dashboard on desktop screens.
 * Includes brand, branch selector, primary navigation, and an admin-only TV Dashboard entry.
 */

import type { FC, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import {
  LayoutDashboard,
  ShoppingBag,
  Boxes,
  Users2,
  MonitorPlay,
  Receipt,
  Clock3,
  Flower2,
  BarChart3,
  LogOut,
  Store,
  ChevronDown,
} from 'lucide-react'
import type { AppTabId } from '../../pages/Home'
import { BRANCH_FILTER_OPTIONS, type BranchFilter } from '../../types/orders'
import { useUserStore } from '../../store/userStore'
import { canAccessSection } from '../../config/permissions'
import type { Theme } from '../../hooks/useTheme'
import { ThemeToggle } from '../ui/theme-toggle'

/**
 * @description Props for the desktop sidebar navigation.
 */
export interface DesktopSidebarProps {
  /** Currently active section. */
  activeTab: AppTabId
  /** Change the active section (kept in sync with Home + bottom tab bar). */
  onTabChange: (tab: AppTabId) => void
  /** Active branch filter. */
  activeBranch: BranchFilter
  /** Handler to switch active branch. */
  onBranchChange: (branch: BranchFilter) => void
  /**
   * @description Optional handler to open the TV Dashboard overlay.
   * Only rendered for Admin/Owner roles on desktop.
   */
  onOpenTvDashboard?: () => void
  /**
   * @description Optional handler to sign out of the demo session and
   * return to the role-select login screen.
   */
  onSignOut?: () => void
  /** Current app theme; shown as a toggle in the user summary footer. */
  theme?: Theme
  /** Flips between light and dark theme. */
  onToggleTheme?: () => void
}

/**
 * @description Internal button component for navigation items in the sidebar, macOS source-list style.
 */
const SidebarNavButton: FC<{
  label: string
  icon: ReactNode
  active?: boolean
  disabled?: boolean
  onClick?: () => void
}> = ({ label, icon, active = false, disabled = false, onClick }) => {
  const clickable = Boolean(onClick) && !disabled

  return (
    <button
      type="button"
      className={`group flex w-full items-center gap-2.5 rounded-sm px-2.5 py-2 text-left text-sm font-medium transition-all duration-150 ${
        active
          ? 'bg-card text-foreground shadow-ios-sm ring-1 ring-border/80'
          : disabled
            ? 'cursor-not-allowed text-muted-foreground/40'
            : 'text-foreground/68 hover:bg-card/70 hover:text-foreground'
      }`}
      onClick={clickable ? onClick : undefined}
      disabled={disabled}
      aria-current={active ? 'page' : undefined}
    >
      <span
        className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center ${
          active ? 'text-primary' : 'text-muted-foreground/70 group-hover:text-foreground/80'
        }`}
      >
        {icon}
      </span>
      <span className="truncate">{label}</span>
    </button>
  )
}

/**
 * @description Desktop-only left sidebar shell with brand, branch selector, and section navigation.
 * Includes an admin/owner-only "Open TV Dashboard" control that is hidden for other roles.
 */
export const DesktopSidebar: FC<DesktopSidebarProps> = ({
  activeTab,
  onTabChange,
  activeBranch,
  onBranchChange,
  onOpenTvDashboard,
  onSignOut,
  theme = 'light',
  onToggleTheme,
}) => {
  const branches = BRANCH_FILTER_OPTIONS
  const userRole = useUserStore((state) => state.role)
  const userName = useUserStore((state) => state.name)

  const canOpenTvDashboard =
    Boolean(onOpenTvDashboard) && canAccessSection(userRole, 'tv_dashboard')

  // Admin and Employee are locked to the single branch they picked at login
  // for the whole session — they sign out/in again (through the branch
  // picker) to change it. Owner, Finance, and HR can switch freely.
  const canSwitchBranch = userRole !== 'admin' && userRole !== 'employee'

  const [branchMenuOpen, setBranchMenuOpen] = useState(false)
  const branchMenuRef = useRef<HTMLDivElement | null>(null)

  const handleSelectBranch = (branch: BranchFilter) => {
    if (!canSwitchBranch) return
    onBranchChange(branch)
    setBranchMenuOpen(false)
  }

  /**
   * @description Closes the branch dropdown on outside click or Escape.
   */
  useEffect(() => {
    if (!branchMenuOpen) return

    const handleClickOutside = (event: MouseEvent) => {
      if (branchMenuRef.current && !branchMenuRef.current.contains(event.target as Node)) {
        setBranchMenuOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBranchMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [branchMenuOpen])

  const initials = userName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <aside className="hidden min-h-screen w-[248px] flex-col border-r border-border/70 bg-sidebar/95 px-3 py-4 text-sidebar-foreground lg:flex xl:w-[264px]">
      {/* Brand block */}
      <header className="mb-5 flex items-center gap-2 px-1.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xs bg-foreground text-background shadow-ios-sm">
          <Flower2 className="h-4 w-4" strokeWidth={2.4} />
        </div>
        <div className="leading-tight">
          <p className="font-display text-sm font-semibold tracking-[-0.02em] text-foreground">
            Fleurstales
          </p>
          <p className="text-2xs text-muted-foreground">Business OS</p>
        </div>
      </header>

      {/* Branch selector — compact dropdown trigger, consistent with the
          mobile header's branch control (icon trigger; options live in the
          popover instead of a full segmented row). */}
      <section className="relative mb-5" ref={branchMenuRef}>
        <button
          type="button"
          onClick={() => canSwitchBranch && setBranchMenuOpen((open) => !open)}
          disabled={!canSwitchBranch}
          className={`flex w-full items-center gap-2 rounded-lg bg-card/70 px-2.5 py-2 text-left shadow-ios-sm ring-1 ring-border/70 transition ${
            canSwitchBranch ? 'hover:bg-card' : 'cursor-not-allowed opacity-70'
          }`}
          aria-haspopup="listbox"
          aria-expanded={branchMenuOpen}
          aria-label={
            canSwitchBranch
              ? `Branch: ${activeBranch}`
              : `Branch: ${activeBranch} (locked — sign out to switch)`
          }
          title={canSwitchBranch ? undefined : 'Sign out and sign in again to switch branch'}
        >
          <Store className="h-[15px] w-[15px] shrink-0 text-muted-foreground/80" strokeWidth={2} />
          <span className="min-w-0 flex-1 truncate text-xs font-semibold tracking-[-0.01em] text-foreground">
            {activeBranch}
          </span>
          {canSwitchBranch && (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          )}
        </button>

        {canSwitchBranch && branchMenuOpen && (
          <div className="animate-pop-in absolute left-0 top-full z-30 mt-1.5 w-full rounded-lg border border-border/70 bg-popover/95 p-1.5 text-xs text-foreground shadow-ios-lg backdrop-blur-xl">
            <p className="px-2.5 py-1 text-2xs font-semibold text-muted-foreground">
              Branch
            </p>
            {branches.map((branch) => (
              <button
                key={branch}
                type="button"
                onClick={() => handleSelectBranch(branch)}
                className={`flex w-full items-center justify-between rounded-xs px-2.5 py-1.5 text-left text-xs transition hover:bg-accent ${
                  branch === activeBranch ? 'font-semibold text-primary' : ''
                }`}
              >
                <span className="truncate">{branch}</span>
                {branch === activeBranch && (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto" aria-label="Primary">
        <section>
          <p className="mb-1.5 px-2.5 text-2xs font-semibold text-muted-foreground/80">
            Overview
          </p>
          <div className="space-y-0.5">
            <SidebarNavButton
              label="Dashboard"
              icon={<LayoutDashboard className="h-[17px] w-[17px]" aria-hidden="true" />}
              active={activeTab === 'dashboard'}
              onClick={() => onTabChange('dashboard')}
            />
            {canAccessSection(userRole, 'revenue') && (
              <SidebarNavButton
                label="Revenue"
                icon={<BarChart3 className="h-[17px] w-[17px]" aria-hidden="true" />}
                active={activeTab === 'revenue'}
                onClick={() => onTabChange('revenue')}
              />
            )}
            {canAccessSection(userRole, 'orders') && (
              <SidebarNavButton
                label="Orders"
                icon={<ShoppingBag className="h-[17px] w-[17px]" aria-hidden="true" />}
                active={activeTab === 'orders'}
                onClick={() => onTabChange('orders')}
              />
            )}
            {canAccessSection(userRole, 'stock') && (
              <SidebarNavButton
                label="Product"
                icon={<Boxes className="h-[17px] w-[17px]" aria-hidden="true" />}
                active={activeTab === 'stock'}
                onClick={() => onTabChange('stock')}
              />
            )}
            {canAccessSection(userRole, 'customers') && (
              <SidebarNavButton
                label="Customers"
                icon={<Users2 className="h-[17px] w-[17px]" aria-hidden="true" />}
                active={activeTab === 'customers'}
                onClick={() => onTabChange('customers')}
              />
            )}
            {/* TV Dashboard: admin/owner-only, desktop-only */}
            {canOpenTvDashboard && (
              <SidebarNavButton
                label="Open TV Dashboard"
                icon={<MonitorPlay className="h-[17px] w-[17px]" aria-hidden="true" />}
                onClick={onOpenTvDashboard}
              />
            )}
          </div>
        </section>

        {(canAccessSection(userRole, 'finance') || canAccessSection(userRole, 'hr')) && (
          <section>
            <p className="mb-1.5 px-2.5 text-2xs font-semibold text-muted-foreground/80">
              Finance &amp; HR
            </p>
            <div className="space-y-0.5">
              {canAccessSection(userRole, 'finance') && (
                <SidebarNavButton
                  label="Finance"
                  icon={<Receipt className="h-[17px] w-[17px]" aria-hidden="true" />}
                  active={activeTab === 'finance'}
                  onClick={() => onTabChange('finance')}
                />
              )}
              {canAccessSection(userRole, 'hr') && (
                <SidebarNavButton
                  label="HR"
                  icon={<Clock3 className="h-[17px] w-[17px]" aria-hidden="true" />}
                  active={activeTab === 'hr'}
                  onClick={() => onTabChange('hr')}
                />
              )}
            </div>
          </section>
        )}
      </nav>

      {/* User summary */}
      <footer className="mt-4 rounded-lg bg-card/70 px-2.5 py-2 shadow-ios-sm ring-1 ring-border/70">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground text-2xs font-semibold text-background">
            {initials}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-xs font-medium text-foreground">
              {userName}
            </p>
            <p className="text-2xs text-muted-foreground">
              {userRole === 'owner'
                ? 'Owner'
                : userRole === 'admin'
                  ? 'Admin'
                  : userRole === 'finance'
                    ? 'Finance'
                    : userRole === 'hr'
                      ? 'HR'
                      : 'Employee'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {onToggleTheme && (
              <ThemeToggle
                theme={theme}
                onToggle={onToggleTheme}
                className="h-7 w-7 shadow-none ring-0 hover:bg-black/[0.06]"
              />
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Switch role / sign out"
                title="Switch role / sign out"
                className="tap-scale flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-black/[0.06] hover:text-foreground"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </footer>
    </aside>
  )
}
