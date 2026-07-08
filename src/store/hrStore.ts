/**
 * @file hrStore.ts
 * @description Lightweight in-memory HR store with:
 * - Employee accounts (position, branch, status).
 * - Daily attendance records.
 *
 * This file is the data layer (single source of truth) and only contains:
 * - Raw state.
 * - CRUD-style mutations.
 *
 * All business / derived logic (summaries, filters) lives in the domain
 * layer (see src/domain/hrDomain.ts).
 */

import { create } from 'zustand'
import type { BranchId } from '../types/orders'
import type { UserRole } from './userStore'
import type {
  Employee,
  EmployeeStatus,
  AttendanceRecord,
  AttendanceStatus,
} from './hrStoreTypes'

/**
 * @description Internal state for the HR store (raw data + CRUD only).
 */
interface HrStoreState {
  employees: Employee[]
  attendance: AttendanceRecord[]
  /**
   * @description Adds a new employee record.
   */
  addEmployee: (params: {
    name: string
    position: string
    branch: BranchId
    systemRole: UserRole
    phone: string
    hireDate: string
  }) => void
  /**
   * @description Updates fields on an existing employee (e.g. status).
   */
  updateEmployee: (
    employeeId: string,
    patch: Partial<Omit<Employee, 'id'>>,
  ) => void
  /**
   * @description Sets or overwrites today's (or a given date's) attendance
   * status for one employee. Idempotent per employee+date.
   */
  recordAttendance: (params: {
    employeeId: string
    date: string
    status: AttendanceStatus
    note?: string
    actor: string
  }) => void
}

/**
 * @description Returns a compact ISO timestamp string for "now".
 */
const nowIso = (): string => new Date().toISOString()

/**
 * @description Returns today's date as YYYY-MM-DD.
 */
export const todayIsoDate = (): string => new Date().toISOString().slice(0, 10)

/**
 * @description Initial demo employees across both branches.
 */
const INITIAL_EMPLOYEES: Employee[] = [
  {
    id: 'emp-budi',
    name: 'Budi',
    position: 'Owner',
    branch: 'Kedamaian',
    systemRole: 'owner',
    status: 'active',
    phone: '+62 812-0000-0001',
    hireDate: '2021-01-10',
  },
  {
    id: 'emp-sari',
    name: 'Sari',
    position: 'Branch Admin',
    branch: 'Kedamaian',
    systemRole: 'admin',
    status: 'active',
    phone: '+62 812-0000-0002',
    hireDate: '2022-03-15',
  },
  {
    id: 'emp-dewi',
    name: 'Dewi',
    position: 'Finance Officer',
    branch: 'Kedamaian',
    systemRole: 'finance',
    status: 'active',
    phone: '+62 812-0000-0003',
    hireDate: '2023-06-01',
  },
  {
    id: 'emp-agus',
    name: 'Agus',
    position: 'Florist',
    branch: 'Pahoman',
    systemRole: 'employee',
    status: 'active',
    phone: '+62 812-0000-0004',
    hireDate: '2023-09-20',
  },
]

/**
 * @description Shared HR store for employees and attendance.
 */
export const useHrStore = create<HrStoreState>((set) => ({
  employees: INITIAL_EMPLOYEES,
  attendance: [],

  addEmployee: ({ name, position, branch, systemRole, phone, hireDate }) => {
    const newEmployee: Employee = {
      id: `emp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      position,
      branch,
      systemRole,
      status: 'active',
      phone,
      hireDate,
    }
    set((state) => ({ employees: [newEmployee, ...state.employees] }))
  },

  updateEmployee: (employeeId, patch) => {
    set((state) => ({
      employees: state.employees.map((employee) =>
        employee.id === employeeId ? { ...employee, ...patch, id: employee.id } : employee,
      ),
    }))
  },

  recordAttendance: ({ employeeId, date, status, note, actor }) => {
    set((state) => {
      const existingIndex = state.attendance.findIndex(
        (record) => record.employeeId === employeeId && record.date === date,
      )

      const nextRecord: AttendanceRecord = {
        id:
          existingIndex >= 0
            ? state.attendance[existingIndex].id
            : `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        employeeId,
        date,
        status,
        note,
        actor,
        createdAt: nowIso(),
      }

      if (existingIndex >= 0) {
        const attendance = [...state.attendance]
        attendance[existingIndex] = nextRecord
        return { attendance }
      }

      return { attendance: [nextRecord, ...state.attendance] }
    })
  },
}))

export type { EmployeeStatus }
