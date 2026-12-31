/** `HH:MM` for a time input, in the browser's time zone. */
export function timeValue(date: Date) {
  return [date.getHours(), date.getMinutes()]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')
}

/** Joins a calendar day and an `HH:MM` time. Undefined while either is unset. */
export function combineDateTime(day: Date | undefined, time: string) {
  const parts = /^(\d{2}):(\d{2})/.exec(time)
  if (!day || !parts) return undefined
  return new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    Number(parts[1]),
    Number(parts[2]),
  )
}

/** The start of the next hour: 10:20 gives 11:00. */
export function nextHour(now = new Date()) {
  const next = new Date(now.getTime() + 60 * 60_000)
  next.setMinutes(0, 0, 0)
  return next
}
