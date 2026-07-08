/**
 * @file HrTabContent.tsx
 * @description Main HR tab content for the Home dashboard.
 * Covers employee accounts, roles, and attendance:
 * - Summary of headcount and today's attendance breakdown.
 * - Employee list with status and today's attendance marking.
 * - Ability to add new employees.
 *
 * Access is graded via permissions.ts:
 * - 'edit' (HRD role): full read/write.
 * - 'view' (Owner): read-only — all mutating controls are hidden, an inline
 *   banner explains why.
 *
 * Data flow: hrStore (data) → hrDomain (logic) → UI (this file).
 */

import type { FC, FormEvent, ChangeEvent, ReactNode } from 'react'
import { useMemo, useState } from 'react'
import type { BranchFilter } from '../../types/orders'
import { useHrStore, todayIsoDate } from '../../store/hrStore'
import type { EmployeeStatus } from '../../store/hrStoreTypes'
import type { UserRole } from '../../store/userStore'
import { useUserStore } from '../../store/userStore'
import { canEditSection } from '../../config/permissions'
import {
  getBranchEmployees,
  getFilteredEmployees,
  getAttendanceForEmployeeOnDate,
  getHrSummary,
  type EmployeeStatusFilter,
} from '../../domain/hrDomain'
import { DatePickerField } from '../ui/date-time-field'
import { OverviewStatCard, OverviewStatGrid } from '../ui/overview-card'

/**
 * @description Props for the HrTabContent component.
 */
export interface HrTabContentProps {
  /** Active branch context from the main layout. */
  activeBranch: BranchFilter
}

/**
 * @description Local form state for adding a new employee.
 */
interface NewEmployeeFormState {
  name: string
  position: string
  systemRole: UserRole
  phone: string
  hireDate: string
}

const EMPTY_FORM: NewEmployeeFormState = {
  name: '',
  position: '',
  systemRole: 'employee',
  phone: '',
  hireDate: todayIsoDate(),
}

const ATTENDANCE_OPTIONS: { value: 'present' | 'late' | 'absent' | 'leave'; label: string }[] = [
  { value: 'present', label: 'Present' },
  { value: 'late', label: 'Late' },
  { value: 'absent', label: 'Absent' },
  { value: 'leave', label: 'Leave' },
]

/**
 * @description Main HR tab content wired to the HR store.
 */
export const HrTabContent: FC<HrTabContentProps> = ({ activeBranch }) => {
  const role = useUserStore((state) => state.role)
  const actorName = useUserStore((state) => state.name)
  const canEdit = canEditSection(role, 'hr')

  const [statusFilter, setStatusFilter] = useState<EmployeeStatusFilter>('all')
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [form, setForm] = useState<NewEmployeeFormState>(EMPTY_FORM)

  const employees = useHrStore((state) => state.employees)
  const attendance = useHrStore((state) => state.attendance)
  const addEmployee = useHrStore((state) => state.addEmployee)
  const recordAttendance = useHrStore((state) => state.recordAttendance)
  const today = todayIsoDate()

  const branchEmployees = useMemo(
    () => getBranchEmployees(employees, activeBranch),
    [employees, activeBranch],
  )

  const summary = useMemo(
    () => getHrSummary(branchEmployees, attendance, today),
    [branchEmployees, attendance, today],
  )

  const filteredEmployees = useMemo(
    () => getFilteredEmployees(branchEmployees, statusFilter),
    [branchEmployees, statusFilter],
  )

  const handleFormChange =
    <K extends keyof NewEmployeeFormState>(field: K) =>
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const { value } = event.target
      setForm((previous) => ({ ...previous, [field]: value as NewEmployeeFormState[K] }))
    }

  const handleCreateEmployee = (event: FormEvent) => {
    event.preventDefault()
    if (!canEdit) return
    if (!form.name.trim() || !form.position.trim()) return

    addEmployee({
      name: form.name.trim(),
      position: form.position.trim(),
      // Adding an employee always needs one real branch, even while
      // viewing the 'All' rollup — default to Kedamaian in that case.
      branch: activeBranch === 'All' ? 'Kedamaian' : activeBranch,
      systemRole: form.systemRole,
      phone: form.phone.trim(),
      hireDate: form.hireDate || today,
    })

    setForm({ ...EMPTY_FORM, hireDate: today })
    setIsAddOpen(false)
  }

  return (
    <section className="space-y-3">
      {!canEdit && (
        <div className="rounded-lg bg-muted/70 px-3.5 py-2.5 text-xs text-muted-foreground ring-1 ring-border/60">
          You have view-only access to HR. Employee records and attendance are
          managed by the HRD role.
        </div>
      )}

      {/* Summary */}
      <section aria-label="HR overview summary">
        <header className="mb-2">
          <h2 className="text-xs font-semibold text-muted-foreground">
            HR overview
          </h2>
          <p className="text-xs text-muted-foreground">
            Headcount and today&apos;s attendance for {activeBranch === 'All' ? 'all branches' : activeBranch}.
          </p>
        </header>
        <OverviewStatGrid>
          <OverviewStatCard
            label="Active staff"
            value={summary.activeCount.toString()}
            tone="default"
          />
          <OverviewStatCard
            label="Present today"
            value={summary.presentToday.toString()}
            tone="success"
          />
          <OverviewStatCard
            label="Late / absent"
            value={(summary.lateToday + summary.absentToday).toString()}
            tone={summary.lateToday + summary.absentToday > 0 ? 'warning' : 'default'}
          />
          <OverviewStatCard
            label="Not marked yet"
            value={summary.notMarkedToday.toString()}
            tone={summary.notMarkedToday > 0 ? 'warning' : 'default'}
          />
        </OverviewStatGrid>
      </section>

      {/* Filters */}
      <section className="flex flex-wrap items-center gap-1 rounded-lg bg-card px-3 py-2.5 shadow-ios-sm ring-1 ring-border/60">
        {(['all', 'active', 'inactive'] as EmployeeStatusFilter[]).map((option) => {
          const isActive = option === statusFilter
          return (
            <button
              key={option}
              type="button"
              onClick={() => setStatusFilter(option)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-medium capitalize transition ${
                isActive ? 'bg-foreground text-white shadow-ios-sm' : 'border border-border bg-card text-muted-foreground hover:bg-accent'
              }`}
            >
              {option}
            </button>
          )
        })}
      </section>

      {/* Employees */}
      <section
        aria-label="Employees"
        className="space-y-2"
      >
        <header className="mb-1 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold text-muted-foreground">
              Employees
            </h2>
            <p className="text-xs text-muted-foreground">
              Showing {filteredEmployees.length} of {branchEmployees.length}
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => setIsAddOpen((previous) => !previous)}
              className="cursor-pointer rounded-full bg-primary px-3 py-1 text-xs font-medium text-white shadow-ios-sm hover:bg-primary/90"
            >
              {isAddOpen ? 'Close' : 'New employee'}
            </button>
          )}
        </header>

        {canEdit && isAddOpen && (
          <section className="mb-2 rounded-lg bg-card px-4 py-4 text-sm text-foreground/90 ring-1 ring-border">
            <p className="mb-2 text-2xs font-semibold text-muted-foreground">
              Add employee
            </p>
            <form onSubmit={handleCreateEmployee} className="grid gap-3 sm:grid-cols-3">
              <Field label="Name">
                <input
                  type="text"
                  value={form.name}
                  onChange={handleFormChange('name')}
                  placeholder="e.g. Rina"
                  className={inputClass}
                />
              </Field>
              <Field label="Position">
                <input
                  type="text"
                  value={form.position}
                  onChange={handleFormChange('position')}
                  placeholder="e.g. Florist"
                  className={inputClass}
                />
              </Field>
              <Field label="System role">
                <select
                  value={form.systemRole}
                  onChange={handleFormChange('systemRole')}
                  className={selectClass}
                >
                  <option value="employee">Employee</option>
                  <option value="admin">Admin</option>
                  <option value="finance">Finance</option>
                  <option value="hr">HR</option>
                  <option value="owner">Owner</option>
                </select>
              </Field>
              <Field label="Phone">
                <input
                  type="text"
                  value={form.phone}
                  onChange={handleFormChange('phone')}
                  placeholder="+62 8xx-xxxx-xxxx"
                  className={inputClass}
                />
              </Field>
              <Field label="Hire date">
                <DatePickerField
                  value={form.hireDate}
                  onChange={(value) =>
                    setForm((previous) => ({
                      ...previous,
                      hireDate: value,
                    }))
                  }
                  className="h-10 rounded-lg bg-card text-sm"
                />
              </Field>
              <div className="mt-1 flex items-center justify-end gap-2 sm:col-span-3">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="cursor-pointer rounded-full px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cursor-pointer rounded-full bg-primary px-4 py-2 text-sm font-medium text-white shadow-ios-sm hover:bg-primary/90"
                >
                  Save employee
                </button>
              </div>
            </form>
          </section>
        )}

        {filteredEmployees.length === 0 ? (
          <p className="rounded-lg bg-card px-3 py-3 text-xs text-muted-foreground ring-1 ring-border/60">
            No employees match this filter.
          </p>
        ) : (
          <div className="space-y-2">
            {filteredEmployees.map((employee) => {
              const todayRecord = getAttendanceForEmployeeOnDate(
                attendance,
                employee.id,
                today,
              )
              return (
                <article
                  key={employee.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-card px-3.5 py-2.5 shadow-ios-sm ring-1 ring-border/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-foreground">
                      {employee.name}
                      <span className="ml-1.5 text-2xs font-normal text-muted-foreground">
                        {employee.position}
                      </span>
                    </p>
                    <p className="text-2xs text-muted-foreground">
                      {employee.phone || 'No phone on file'} · Since{' '}
                      {new Date(employee.hireDate).toLocaleDateString('en-US', {
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill status={employee.status} />
                    {canEdit ? (
                      <select
                        value={todayRecord?.status ?? ''}
                        onChange={(event) => {
                          const value = event.target.value
                          if (!value) return
                          recordAttendance({
                            employeeId: employee.id,
                            date: today,
                            status: value as 'present' | 'late' | 'absent' | 'leave',
                            actor: actorName,
                          })
                        }}
                        className="h-6 rounded-full border border-border bg-card px-2 text-2xs text-foreground outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                      >
                        <option value="" disabled>
                          Mark today
                        </option>
                        {ATTENDANCE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-2xs font-medium capitalize text-muted-foreground">
                        {todayRecord?.status ?? 'Not marked'}
                      </span>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </section>
  )
}

const inputClass =
  'h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/15'
const selectClass =
  'h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/15'

/**
 * @description Small labeled wrapper for a form field.
 */
const Field: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <div className="space-y-1">
    <label className="text-xs font-medium text-foreground/90">{label}</label>
    {children}
  </div>
)


/**
 * @description Small status pill for an employee's active/inactive state.
 */
const StatusPill: FC<{ status: EmployeeStatus }> = ({ status }) => (
  <span
    className={`rounded-full px-2 py-0.5 text-2xs font-medium capitalize ${
      status === 'active' ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground'
    }`}
  >
    {status}
  </span>
)

export default HrTabContent
