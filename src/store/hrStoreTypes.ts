/**
 * @file hrStoreTypes.ts
 * @description Shared type definitions for the HR store and domain.
 * Store modules only hold raw state and CRUD logic; these types are reused
 * by the domain and UI layers to avoid circular dependencies.
 */

import type { BranchId } from '../types/orders'
import type { UserRole } from './userStore'

/**
 * @description Employment status of a staff record.
 */
export type EmployeeStatus = 'active' | 'inactive'

/**
 * @description Staff record. `systemRole` maps to the app's UserRole so HR
 * can see which portal access each person has; it is informational only —
 * HR cannot itself grant access (see permissions.ts for that).
 */
export interface Employee {
  id: string
  name: string
  position: string
  branch: BranchId
  systemRole: UserRole
  status: EmployeeStatus
  phone: string
  hireDate: string
}

/**
 * @description Daily attendance status for one employee.
 */
export type AttendanceStatus = 'present' | 'late' | 'absent' | 'leave'

/**
 * @description A single attendance record for one employee on one date.
 */
export interface AttendanceRecord {
  id: string
  employeeId: string
  date: string
  status: AttendanceStatus
  note?: string
  actor: string
  createdAt: string
}
