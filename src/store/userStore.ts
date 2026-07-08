/**
 * @file userStore.ts
 * @description Minimal user/role store used for:
 * - Gating admin-only controls (e.g. TV Dashboard).
 * - Recording actor names in order activity timelines.
 * In production this would be wired to real auth / user management.
 */

import { create } from 'zustand'
import { emitUserUpdated } from '../core/events/eventService'

/**
 * @description Supported user roles in the system.
 */
export type UserRole = 'owner' | 'admin' | 'finance' | 'hr' | 'employee'

/**
 * @description Shape of the lightweight user state.
 */
interface UserState {
  /** Display name of the current user. */
  name: string
  /** Current role, used for permissions. */
  role: UserRole
  /** Updates the active role (for future integration with auth). */
  setRole: (role: UserRole) => void
}

/**
 * @description Global user store, defaulting to an Admin owner.
 * Emits a user.updated event whenever the role changes.
 */
export const useUserStore = create<UserState>((set, get) => ({
  name: 'Budi',
  role: 'admin',
  setRole: (role) =>
    set((state) => {
      const next = { ...state, role }
      emitUserUpdated({ name: next.name, role: next.role })
      return { role }
    }),
}))