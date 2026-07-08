/**
 * @file TopBar.tsx
 * @description Top navigation bar for the Fleurstales dashboard with brand, branch selector,
 * theme toggle, notifications, and user profile. Also hosts the global search field on
 * mobile/tablet: whichever tab is active (Orders, Customers, Product Catalog, Inventory) owns
 * the search state and tells this bar what placeholder to show. On desktop, that same search
 * field is rendered inline inside each tab's filter bar instead (closer to the other filters),
 * so this component just exposes `showSearch`/`searchQuery`/etc. and renders nothing extra
 * once the `lg` breakpoint kicks in.
 *
 * On small screens the header collapses into up to three rows:
 * - Row 1: Logo + theme toggle + Profile
 * - Row 2: Branch selector + Notifications
 * - Row 3 (optional, hidden on desktop): Search, full-width, when the active tab supports it
 * This avoids horizontal overflow and keeps the layout stable.
 */

import type { FC } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, Flower2, LogOut, Search, Store, X } from 'lucide-react'
import { useUserStore } from '../../store/userStore'
import { BRANCH_FILTER_OPTIONS, type BranchFilter } from '../../types/orders'
import type { Theme } from '../../hooks/useTheme'
import { ThemeToggle } from '../ui/theme-toggle'

/**
 * @description Props for the TopBar component.
 */
export interface TopBarProps {
  /** Currently active branch label. */
  activeBranch?: BranchFilter
  /** Callback when branch is changed from the selector. */
  onBranchChange?: (branch: BranchFilter) => void
  /** Optional handler fired when the notifications bell is clicked. */
  onOpenNotifications?: () => void
  /**
   * @description Optional handler to sign out of the demo session and
   * return to the role-select login screen. Wired to the mobile profile pill.
   */
  onSignOut?: () => void
  /** Current app theme; shown as a toggle next to notifications. */
  theme?: Theme
  /** Flips between light and dark theme. */
  onToggleTheme?: () => void
  /**
   * @description Whether the active tab supports search. When false (or when
   * the change handler is omitted), the search field is hidden entirely
   * instead of showing a disabled/empty input.
   */
  showSearch?: boolean
  /** Current value of the global search field, owned by the active tab. */
  searchQuery?: string
  /** Handler fired as the person types in the global search field. */
  onSearchQueryChange?: (value: string) => void
  /** Placeholder text describing what the active tab's search matches. */
  searchPlaceholder?: string
}

/**
 * @description Top navigation bar with brand, branch switcher, date, theme toggle,
 * notifications, and user profile.
 *
 * Layout behavior:
 * - Mobile (<1024px): stacked header, no horizontal scroll.
 *   Row 1: Logo + theme toggle + Profile.
 *   Row 2: Branch selector + Notifications.
 *   Row 3: Search (only on tabs that support it).
 * - Desktop (≥1024px, the `lg` breakpoint): compact single-row layout,
 *   brand omitted (shown in sidebar instead), search hidden here — it's
 *   rendered inline in the active tab's filter bar instead.
 */
export const TopBar: FC<TopBarProps> = ({
  activeBranch = 'Kedamaian',
  onBranchChange,
  onOpenNotifications,
  onSignOut,
  theme = 'light',
  onToggleTheme,
  showSearch = false,
  searchQuery = '',
  onSearchQueryChange,
  searchPlaceholder = 'Search…',
}) => {
  const searchEnabled = showSearch && Boolean(onSearchQueryChange)
  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })

  const [branchMenuOpen, setBranchMenuOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const userName = useUserStore((state) => state.name)
  const userRole = useUserStore((state) => state.role)
  const profileMenuRef = useRef<HTMLDivElement | null>(null)

  const roleLabel =
    userRole === 'owner'
      ? 'Owner'
      : userRole === 'admin'
        ? 'Admin'
        : userRole === 'finance'
          ? 'Finance'
          : userRole === 'hr'
            ? 'HR'
            : 'Employee'

  const initials = userName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  /**
   * @description Available branches for selection.
   */
  const branches = BRANCH_FILTER_OPTIONS

  /** @description Ref for the branch menu container used for click-outside handling. */
  const branchMenuRef = useRef<HTMLDivElement | null>(null)

  /**
   * @description Admin and Employee are scoped to the single branch they
   * picked at login for their whole session — the switcher is locked for
   * them, and they have to sign out/in again (through the branch picker) to
   * change it. Owner, Finance, and HR can switch freely at any time.
   */
  const canSwitchBranch = userRole !== 'admin' && userRole !== 'employee'

  /**
   * @description Handles branch selection from the dropdown.
   */
  const handleSelectBranch = (branch: BranchFilter) => {
    if (!canSwitchBranch) return
    onBranchChange?.(branch)
    setBranchMenuOpen(false)
  }

  /**
   * @description Closes the branch menu when clicking outside its bounds or pressing Escape.
   */
  useEffect(() => {
    if (!branchMenuOpen) return

    const handleClickOutside = (event: MouseEvent) => {
      if (
        branchMenuRef.current &&
        !branchMenuRef.current.contains(event.target as Node)
      ) {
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

  /**
   * @description Closes the mobile profile menu when clicking outside its
   * bounds or pressing Escape.
   */
  useEffect(() => {
    if (!profileMenuOpen) return

    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setProfileMenuOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [profileMenuOpen])

  return (
    <header className="sticky top-0 z-20 border-b border-border/60 glass-surface px-4 pb-3.5 pt-2.5 sm:px-6 sm:py-3 lg:px-8">
      <div className="flex max-w-full flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Row 1 (mobile): brand + online status + profile */}
        <div className="flex max-w-full items-center justify-between gap-2 sm:flex-1 sm:min-w-0 sm:justify-start sm:gap-3">
          {/* Brand + context (hidden on desktop — sidebar owns brand identity there) */}
          <div className="flex min-w-0 items-center gap-2 lg:hidden">
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xs bg-foreground text-background shadow-ios-sm">
              <Flower2 className="h-4 w-4" strokeWidth={2.4} />
            </div>
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate font-display text-sm font-semibold tracking-[-0.02em] text-foreground">
                Fleurstales OS
              </span>
              <span className="text-sm text-muted-foreground">{today}</span>
            </div>
          </div>

          {/* Desktop-only date label */}
          <span className="hidden text-sm font-medium text-muted-foreground lg:block">
            {today}
          </span>

          {/* Theme toggle + profile (right side on mobile row 1) */}
          <div className="ml-auto flex flex-shrink-0 items-center gap-1.5 sm:ml-0 sm:gap-2">
            {onToggleTheme && <ThemeToggle theme={theme} onToggle={onToggleTheme} />}

            <div className="relative lg:hidden" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                className="tap-scale flex items-center gap-1.5 rounded-full bg-card px-2 py-1 text-xs text-foreground shadow-ios-sm ring-1 ring-border/70 transition hover:bg-accent sm:px-2.5 sm:py-1.5"
              >
                <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-semibold text-background">
                  {initials}
                </div>
                <span className="hidden sm:inline">{roleLabel}</span>
                <ChevronDown className="h-3 w-3 text-muted-foreground" />
              </button>

              {profileMenuOpen && (
                <div className="animate-pop-in absolute right-0 z-20 mt-1.5 w-44 max-w-[75vw] rounded-lg border border-border/70 bg-popover/95 p-1.5 text-xs text-foreground shadow-ios-lg backdrop-blur-xl">
                  <div className="px-2.5 py-1.5">
                    <p className="truncate text-sm font-medium text-foreground">
                      {userName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {roleLabel}
                    </p>
                  </div>
                  {onSignOut && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        onSignOut()
                      }}
                      className="flex w-full items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-left text-xs text-destructive transition hover:bg-destructive/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Switch role / sign out
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 2 (mobile): branch selector + notifications */}
        <div className="mt-1 flex max-w-full items-center justify-between gap-2 sm:mt-0 sm:w-auto sm:justify-end sm:gap-2.5">
          {/* Branch selector — icon trigger only; the active branch name
              lives inside the dropdown instead of taking up header width. */}
          <div className="relative flex-shrink-0" ref={branchMenuRef}>
            <button
              type="button"
              onClick={() => canSwitchBranch && setBranchMenuOpen((open) => !open)}
              disabled={!canSwitchBranch}
              className={`tap-scale inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1.5 text-foreground shadow-ios-sm ring-1 ring-border/70 transition ${
                canSwitchBranch ? 'hover:bg-accent' : 'cursor-not-allowed opacity-70'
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
              <Store className="h-4 w-4 flex-shrink-0" strokeWidth={2} />
              <span className="max-w-[6rem] truncate text-xs font-medium">
                {activeBranch}
              </span>
              {canSwitchBranch && (
                <ChevronDown className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
              )}
            </button>

            {canSwitchBranch && branchMenuOpen && (
              <div className="animate-pop-in absolute left-0 top-full z-30 mt-1.5 w-44 max-w-[75vw] rounded-lg border border-border/70 bg-popover/95 p-1.5 text-xs text-foreground shadow-ios-lg backdrop-blur-xl">
                <p className="px-2.5 py-1 text-2xs font-semibold text-muted-foreground">
                  Branch
                </p>
                {branches.map((branch) => (
                  <button
                    key={branch}
                    type="button"
                    onClick={() => handleSelectBranch(branch)}
                    className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition hover:bg-accent ${
                      branch === activeBranch ? 'font-semibold text-primary' : ''
                    }`}
                  >
                    <span className="truncate">{branch}</span>
                    {branch === activeBranch && (
                      <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Notifications */}
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => onOpenNotifications?.()}
            className="tap-scale flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-ios-sm ring-1 ring-border/70 transition hover:bg-accent"
          >
            <span className="relative inline-flex">
              <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
              <span className="absolute -right-0.5 -top-0.5 inline-flex h-2 w-2 rounded-full bg-primary ring-2 ring-[hsl(var(--card))]" />
            </span>
          </button>
        </div>
      </div>

      {/* Global search — a full-width row of its own beneath the brand and
          branch/notifications rows. Only shown up to the desktop breakpoint;
          on desktop the search field lives inline in each tab's filter bar
          instead (see CatalogFiltersBar / StockFiltersBar / CustomerFiltersBar
          / OrdersTableView), closer to the filters it works alongside. */}
      {searchEnabled && (
        <div className="mt-2.5 lg:hidden">
          <div className="relative mx-auto max-w-2xl">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchQueryChange?.(event.target.value)}
              placeholder={searchPlaceholder}
              className="h-10 w-full rounded-full border border-border bg-card pl-10 pr-9 text-sm text-foreground shadow-ios-sm outline-none placeholder:text-muted-foreground/60 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => onSearchQueryChange?.('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground/60 hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

export default TopBar
