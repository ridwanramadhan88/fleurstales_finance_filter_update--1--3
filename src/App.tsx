import { useState } from 'react'
import { HashRouter, Route, Routes } from 'react-router'
import HomePage from './pages/Home'
import LoginPage from './pages/Login'
import BranchSelectPage from './pages/BranchSelect'
import StorefrontPage from './pages/Storefront'
import { useUserStore, type UserRole } from './store/userStore'
import type { BranchFilter } from './types/orders'
import { useTheme } from './hooks/useTheme'

export default function App() {
  // Demo-only "auth" gate: no real backend, so signing in just means the
  // person has picked which role to preview the app as. `view` stands in
  // for the future domain split: 'login' ~ internal.fleurstales.com,
  // 'storefront' ~ fleurstales.com, 'admin' ~ admin.fleurstales.com.
  // 'branch-select' sits between 'login' and 'admin': a one-time step where
  // the person picks which branch(es) the whole app should be scoped to,
  // before the main shell mounts.
  const [view, setView] = useState<'login' | 'branch-select' | 'storefront' | 'admin'>('login')
  const [selectedBranch, setSelectedBranch] = useState<BranchFilter>('Kedamaian')
  const setRole = useUserStore((state) => state.setRole)

  // Applied at the App root (not inside Home) so the `dark` class on <html>
  // — and therefore the theme — is active on the login screen too, not just
  // after signing in.
  const { theme, toggleTheme } = useTheme()

  const handleSignIn = (role: UserRole) => {
    setRole(role)
    // Only Admin and Employee are locked to a single branch for their whole
    // session (and have to sign out/in again to change it), so only they go
    // through the one-time branch picker. Owner, Finance, and HR see
    // cross-branch data by default and can switch freely from the dashboard,
    // so they skip straight to the main shell.
    if (role === 'admin' || role === 'employee') {
      setView('branch-select')
    } else {
      setSelectedBranch('All')
      setView('admin')
    }
  }

  const handleBranchSelected = (branch: BranchFilter) => {
    setSelectedBranch(branch)
    setView('admin')
  }

  const handleSignOut = () => {
    setView('login')
  }

  if (view === 'storefront') {
    return (
      <>
        <StorefrontPage onBackToLogin={() => setView('login')} />
      </>
    )
  }

  if (view === 'login') {
    return (
      <>
        <LoginPage
          onSignIn={handleSignIn}
          onVisitStorefront={() => setView('storefront')}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      </>
    )
  }

  if (view === 'branch-select') {
    return (
      <>
        <BranchSelectPage
          onSelect={handleBranchSelected}
          onBack={() => setView('login')}
        />
      </>
    )
  }

  return (
    <>
      <HashRouter>
        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                onSignOut={handleSignOut}
                theme={theme}
                onToggleTheme={toggleTheme}
                initialBranch={selectedBranch}
              />
            }
          />
        </Routes>
      </HashRouter>
    </>
  )
}
