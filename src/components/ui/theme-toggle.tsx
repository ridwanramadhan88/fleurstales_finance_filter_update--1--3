/**
 * @file theme-toggle.tsx
 * @description Small icon button that flips between light and dark theme.
 * Purely presentational — the actual theme state lives in useTheme().
 */

import type { FC } from 'react'
import { Moon, Sun } from 'lucide-react'
import type { Theme } from '../../hooks/useTheme'

export interface ThemeToggleProps {
  theme: Theme
  onToggle: () => void
  /** Optional extra classes, e.g. to match a surrounding control's sizing. */
  className?: string
}

export const ThemeToggle: FC<ThemeToggleProps> = ({
  theme,
  onToggle,
  className = '',
}) => {
  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={isDark}
      className={`tap-scale flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-ios-sm ring-1 ring-border/70 transition hover:bg-accent ${className}`}
    >
      {isDark ? (
        <Sun className="h-[18px] w-[18px]" strokeWidth={2} />
      ) : (
        <Moon className="h-[18px] w-[18px]" strokeWidth={2} />
      )}
    </button>
  )
}
