/**
 * @file permissions.ts
 * @description Single source of truth for role-based access to app sections.
 * Navigation (sidebar, bottom tab bar) and page-level guards should all read
 * from this file instead of re-implementing role checks locally.
 *
 * Roles remain simulated (no real auth/backend) per current project scope —
 * this config only controls what a role can *see* and *edit* within the app.
 *
 * Phase 2 (current): the model now expresses a graded access level per
 * section ('none' | 'view' | 'edit') instead of a plain yes/no, so roles
 * like Owner (view-only on Finance/HR) and Finance (view-only on ops) can be
 * expressed correctly. Sections not yet built (finance, hr) are included now
 * so the model doesn't need to change shape when those portals ship in the
 * next phases.
 *
 * Known follow-up (Phase 4, tracked separately): Employee's 'edit' level on
 * orders/stock/customers is scope-limited in the product spec ("limited ops"
 * — e.g. own orders only, no customer PII, no stock edits). This file only
 * models section-level access; sub-scoping within a section is handled by
 * the components themselves and is not yet implemented.
 */

import type { UserRole } from '../store/userStore'

/**
 * @description Identifiers for every distinct section/portal in the app.
 * Sections not yet built (finance, hr) are included now so the access model
 * doesn't need to change shape when those portals ship.
 */
export type AppSection =
  | 'dashboard'
  | 'orders'
  | 'stock'
  | 'catalog'
  | 'customers'
  | 'revenue'
  | 'finance'
  | 'hr'
  | 'tv_dashboard'

/**
 * @description Graded access a role can have to a given section.
 * - 'none': section is hidden entirely (no nav entry, no route).
 * - 'view': section is visible/readable, but all mutating actions
 *   (create/edit/delete, approve, etc.) must be disabled in the UI.
 * - 'edit': full read/write access.
 *
 * Known exceptions — Owner + finance: Owner's section-level grade below is
 * 'view' (no general ledger edit rights), but Owner intentionally keeps two
 * narrow, explicitly-named powers inside the finance section rather than a
 * blanket edit grant:
 *   1. Verify/reject/mark-for-review orders and resolve change requests —
 *      see FINANCE_LOCK_OVERRIDE_ROLES in domain/financeOrderDomain.ts.
 *      Without this, Owner would have no way to unblock Finance workflows
 *      if Finance is unavailable.
 *   2. Edit the storefront payment method settings (bank accounts /
 *      instructions) — see PaymentMethodSettings.tsx, which self-gates on
 *      role === 'owner' directly rather than reading this config.
 * Any other mutating action in the finance section (e.g. recording/editing
 * general ledger transactions) must still be gated by
 * canEditSection(role, 'finance'), which correctly evaluates to false for
 * Owner.
 */
export type AccessLevel = 'none' | 'view' | 'edit'

/**
 * @description Access level each role has for every section, matching the
 * product access matrix (Owner / Finance / HRD / Admin / Employee columns).
 * Every role must define every section explicitly — no implicit fallback —
 * so adding a new section forces a conscious decision for each role.
 */
const ROLE_SECTION_ACCESS: Record<UserRole, Record<AppSection, AccessLevel>> = {
  owner: {
    dashboard: 'edit',
    orders: 'edit',
    stock: 'edit',
    catalog: 'edit',
    customers: 'edit',
    revenue: 'edit',
    finance: 'view',
    hr: 'view',
    tv_dashboard: 'edit',
  },
  admin: {
    dashboard: 'edit',
    orders: 'edit',
    stock: 'edit',
    catalog: 'edit',
    customers: 'edit',
    revenue: 'none',
    finance: 'none',
    hr: 'none',
    tv_dashboard: 'edit',
  },
  finance: {
    dashboard: 'edit',
    // Finance no longer has its own Orders tab: order-level work for
    // Finance happens entirely through the verification queue inside the
    // Finance tab (OrderTransactionVerificationQueue), not the general
    // Orders table used by ops roles.
    orders: 'none',
    stock: 'view',
    catalog: 'view',
    customers: 'view',
    revenue: 'view',
    finance: 'edit',
    hr: 'none',
    tv_dashboard: 'none',
  },
  hr: {
    dashboard: 'view',
    orders: 'none',
    stock: 'none',
    catalog: 'none',
    customers: 'none',
    revenue: 'none',
    finance: 'none',
    hr: 'edit',
    tv_dashboard: 'none',
  },
  employee: {
    dashboard: 'view',
    // 'edit' here is section-level only — see Phase 4 note above re: scoping
    // this down to the employee's own orders once sub-scoping exists.
    orders: 'edit',
    stock: 'none',
    catalog: 'none',
    customers: 'none',
    revenue: 'none',
    finance: 'none',
    hr: 'none',
    tv_dashboard: 'none',
  },
}

/**
 * @description Returns the access level a role has for a given section.
 * Defaults to 'none' if the role or section is somehow unrecognized.
 */
export const getAccessLevel = (role: UserRole, section: AppSection): AccessLevel =>
  ROLE_SECTION_ACCESS[role]?.[section] ?? 'none'

/**
 * @description Returns whether a role can see a section at all (view or edit).
 * Use this to gate navigation entries and route rendering.
 */
export const canAccessSection = (role: UserRole, section: AppSection): boolean =>
  getAccessLevel(role, section) !== 'none'

/**
 * @description Returns whether a role has full read/write access to a section.
 * Use this to gate mutating actions/controls (buttons, forms, approvals)
 * within a section that the role can otherwise only view.
 */
export const canEditSection = (role: UserRole, section: AppSection): boolean =>
  getAccessLevel(role, section) === 'edit'

/**
 * @description Returns the full list of sections visible to a role
 * (view or edit access), in the fixed section order above.
 */
export const getSectionsForRole = (role: UserRole): AppSection[] => {
  const sections = ROLE_SECTION_ACCESS[role]
  if (!sections) return []
  return (Object.keys(sections) as AppSection[]).filter(
    (section) => sections[section] !== 'none',
  )
}
