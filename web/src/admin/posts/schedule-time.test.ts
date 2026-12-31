import { describe, expect, test } from 'bun:test'
import { combineDateTime, nextHour, timeValue } from './schedule-time'

describe('combineDateTime', () => {
  test('puts the time on the chosen day', () => {
    const day = new Date(2027, 0, 5, 18, 45)
    expect(combineDateTime(day, '09:30')).toEqual(new Date(2027, 0, 5, 9, 30))
  })

  test('is undefined until both parts are set', () => {
    expect(combineDateTime(undefined, '09:30')).toBeUndefined()
    expect(combineDateTime(new Date(2027, 0, 5), '')).toBeUndefined()
  })

  test('round-trips with timeValue', () => {
    const date = new Date(2027, 0, 5, 7, 5)
    expect(timeValue(date)).toBe('07:05')
    expect(combineDateTime(date, timeValue(date))).toEqual(date)
  })
})

test('nextHour crosses midnight', () => {
  expect(nextHour(new Date(2026, 11, 31, 23, 20))).toEqual(new Date(2027, 0, 1))
})
