import * as React from 'react'
import { Calendar as CalendarIcon, Clock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Calendar } from './calendar'
import { Popover, PopoverContent, PopoverTrigger } from './popover'

const parseDateValue = (value: string): Date | undefined => {
  if (!value) return undefined
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return undefined
  return new Date(year, month - 1, day)
}

const formatDateValue = (date: Date): string => {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

const formatDisplayDate = (value: string): string => {
  const date = parseDateValue(value)
  if (!date) return ''
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

const HOURS = Array.from({ length: 24 }, (_, hour) =>
  `${hour}`.padStart(2, '0'),
)

const MINUTES = Array.from({ length: 60 }, (_, minute) =>
  `${minute}`.padStart(2, '0'),
)

const parseTimeValue = (value: string): { hour: string; minute: string } => {
  const [rawHour, rawMinute] = value.split(':')
  const hour = HOURS.includes(rawHour) ? rawHour : '09'
  const minute = MINUTES.includes(rawMinute) ? rawMinute : '00'
  return { hour, minute }
}

export interface DatePickerFieldProps {
  id?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  id,
  value,
  onChange,
  placeholder = 'Pick date',
  className,
}) => {
  const [open, setOpen] = React.useState(false)
  const selectedDate = parseDateValue(value)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          className={cn(
            'flex h-10 w-full items-center justify-between rounded-sm border border-border bg-background px-3 text-left text-sm text-foreground shadow-none outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-primary/15',
            !value && 'text-muted-foreground',
            className,
          )}
        >
          <span className="truncate">
            {value ? formatDisplayDate(value) : placeholder}
          </span>
          <CalendarIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selectedDate}
          onSelect={(date) => {
            if (date) onChange(formatDateValue(date))
            setOpen(false)
          }}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  )
}

export interface TimeSelectFieldProps {
  id?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}

export const TimeSelectField: React.FC<TimeSelectFieldProps> = ({
  id,
  value,
  onChange,
  placeholder = 'Pick time',
  className,
}) => {
  const [open, setOpen] = React.useState(false)
  const { hour, minute } = parseTimeValue(value)
  const displayValue = value ? `${hour}:${minute}` : placeholder

  const updateTime = (nextHour: string, nextMinute: string) => {
    onChange(`${nextHour}:${nextMinute}`)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          className={cn(
            'flex h-10 w-full items-center justify-between rounded-sm border border-border bg-background px-3 text-left text-sm text-foreground shadow-none outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-primary/15',
            !value && 'text-muted-foreground',
            className,
          )}
        >
          <span className="truncate">{displayValue}</span>
          <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[15rem] p-2" align="start">
        <div className="grid grid-cols-2 gap-2">
          <div
            className="max-h-56 overflow-y-auto rounded-sm bg-muted p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-label="Hour"
          >
            {HOURS.map((option) => {
              const isSelected = option === hour
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => updateTime(option, minute)}
                  className={cn(
                    'block h-10 w-full rounded-xs text-center text-lg font-medium transition',
                    isSelected
                      ? 'bg-foreground text-background shadow-ios-sm'
                      : 'text-muted-foreground hover:bg-card hover:text-foreground',
                  )}
                >
                  {option}
                </button>
              )
            })}
          </div>
          <div
            className="max-h-56 overflow-y-auto rounded-sm bg-muted p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-label="Minute"
          >
            {MINUTES.map((option) => {
              const isSelected = option === minute
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => updateTime(hour, option)}
                  className={cn(
                    'block h-10 w-full rounded-xs text-center text-lg font-medium transition',
                    isSelected
                      ? 'bg-foreground text-background shadow-ios-sm'
                      : 'text-muted-foreground hover:bg-card hover:text-foreground',
                  )}
                >
                  {option}
                </button>
              )
            })}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
