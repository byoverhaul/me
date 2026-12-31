import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Calendar } from '../ui/calendar'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { combineDateTime, timeValue } from './schedule-time'

const dayName = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

interface State {
  day: Date
  time: string
  /** Days before this one cannot be chosen. */
  min: Date
  invalid: boolean
}

interface Props extends State {
  describedBy: string
  onChange: (change: Partial<State>) => void
}

function DateTimePicker({
  day,
  time,
  min,
  invalid,
  describedBy,
  onChange,
}: Props) {
  return (
    <>
      <Calendar
        mode="single"
        required
        fixedWeeks
        // Its cleanup waits for a CSS animation, which must therefore exist.
        animate
        className="w-full bg-transparent p-0 [--cell-size:--spacing(8.75)]"
        selected={day}
        defaultMonth={day}
        startMonth={min}
        disabled={{ before: min }}
        onSelect={(next) => onChange({ day: next })}
      />
      <div className="mt-4 flex items-center justify-between gap-3">
        <Label htmlFor="schedule-time">Time on {dayName.format(day)}</Label>
        <Input
          id="schedule-time"
          type="time"
          className="w-auto shrink-0"
          required
          value={time}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange({ time: event.target.value })}
        />
      </div>
    </>
  )
}

/**
 * Mounts the picker from the page's own script. The admin CSP blocks the
 * inline scripts that Astro's `client:` directives need.
 */
export function mountDateTimePicker(
  container: HTMLElement,
  {
    initial,
    describedBy,
    onEdit,
  }: { initial: Date; describedBy: string; onEdit: () => void },
) {
  const root = createRoot(container)
  let state: State = {
    day: initial,
    time: timeValue(initial),
    min: new Date(),
    invalid: false,
  }

  function update(change: Partial<State>) {
    state = { ...state, ...change }
    // Synchronous, so the caller can move focus into the result.
    flushSync(() =>
      root.render(
        <DateTimePicker
          {...state}
          describedBy={describedBy}
          onChange={(next) => {
            update({ ...next, invalid: false })
            onEdit()
          }}
        />,
      ),
    )
  }
  update({})

  return {
    value: () => combineDateTime(state.day, state.time),
    /** Call when the picker is shown again, since "today" may have moved on. */
    refresh: () => update({ min: new Date(), invalid: false }),
    focusDay() {
      container
        .querySelector<HTMLElement>(
          '[data-selected] button, [data-today] button',
        )
        ?.focus()
    },
    showInvalid() {
      update({ invalid: true })
      container.querySelector<HTMLElement>('#schedule-time')?.focus()
    },
  }
}

export type MountedDateTimePicker = ReturnType<typeof mountDateTimePicker>
