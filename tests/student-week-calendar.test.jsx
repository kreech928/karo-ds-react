// @vitest-environment jsdom
import React, { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import StudentWeekCalendar, { shiftDay, weekMonday } from '../src/StudentWeekCalendar'
import { setPreference } from '../src/preferences'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, container, changes
const data = () => ({ user: { student: { id: 'student', bookingActive: true } }, summary: { reservable: 10 }, instructors: [{ id: 'teacher', user: { name: 'Test Teacher', active: true }, vehicleIds: ['car'] }], availability: [{ instructorId: 'teacher', status: 'APPROVED', start: '2026-11-24T08:00:00+01:00', end: '2026-11-24T14:00:00+01:00' }], bookings: [], busy: [], blocks: [], vehicles: [{ id: 'car', name: 'Test Car', active: true }] })
function Harness({ records = data() }) {
  const [value, setValue] = useState({ start: '', hours: 1 })
  return <StudentWeekCalendar data={records} instructorId="teacher" value={value} onChange={next => { changes(next); setValue(next) }} />
}
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-23T06:00:00Z'))
  setPreference('language', 'pl'); changes = vi.fn()
  container = document.createElement('div'); document.body.append(container); root = createRoot(container)
})
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })
const slot = time => container.querySelector(`[data-week-day="2026-11-24"] [data-start="2026-11-24T${time}:00.000Z"]`)

test('phone picker selects a two-hour lesson ending at 20:00', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  await act(async () => root.render(<Harness />))
  const duration = [...container.querySelectorAll('button')].find(button => button.textContent === '2 h')
  await act(async () => duration.click())
  const last = [...container.querySelectorAll('.p-phone-times button')].at(-1)
  expect(last.textContent).toBe('18:00')
  await act(async () => last.click())
  expect(last.getAttribute('aria-pressed')).toBe('true')
  expect(changes).toHaveBeenLastCalledWith({ start: '2026-11-23T17:00:00.000Z', hours: 2 })
  expect(container.querySelectorAll('.p-week-days button')).toHaveLength(7)
  await act(async () => container.querySelector('[aria-label="Następny tydzień"]').click())
  expect(container.querySelector('.p-week-days [aria-pressed=true]').textContent).toContain('30')
  expect(changes).toHaveBeenLastCalledWith({ start: '', hours: 2 })
})

test('week navigation spans calendar boundaries and stays inside the booking horizon', async () => {
  expect(weekMonday('2027-01-01')).toBe('2026-12-28')
  expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
  await act(async () => root.render(<Harness />))
  expect(container.querySelector('[aria-label="Poprzedni tydzień"]').disabled).toBe(true)
  expect(container.querySelectorAll('[aria-label="Następny tydzień"]')).toHaveLength(2)
  expect(container.querySelector('.w-legend').nextElementSibling.className).toBe('w-help')
  for (let i = 0; i < 4; i++) await act(async () => container.querySelectorAll('[aria-label="Następny tydzień"]')[1].click())
  expect(container.querySelector('[aria-label="Następny tydzień"]').disabled).toBe(true)
  await act(async () => [...container.querySelectorAll('button')].find(b => b.textContent === 'Bieżący tydzień').click())
  expect(container.querySelector('[data-week-day]')).not.toBeNull()
  expect(container.querySelector('[aria-label="Poprzedni tydzień"]').disabled).toBe(true)
})
test('click creates one hour, second click extends to two, unavailable extension is rejected', async () => {
  await act(async () => root.render(<Harness />))
  await act(async () => slot('07:00').click())
  expect(changes).toHaveBeenLastCalledWith({ start: '2026-11-24T07:00:00.000Z', hours: 1 })
  await act(async () => container.querySelector('.w-selection').click())
  expect(changes).toHaveBeenLastCalledWith({ start: '2026-11-24T07:00:00.000Z', hours: 2 })
  await act(async () => slot('18:00').click())
  const count = changes.mock.calls.length
  await act(async () => container.querySelector('.w-selection').click())
  expect(changes).toHaveBeenCalledTimes(count)
  expect(container.querySelector('[role=status]').textContent).toContain('nie jest dostępny')
})
test('third click clears the draft and clicking a different cell starts a new one-hour draft', async () => {
  await act(async () => root.render(<Harness />))
  await act(async () => slot('07:00').click())
  await act(async () => container.querySelector('.w-selection').click())
  await act(async () => container.querySelector('.w-selection').click())
  expect(changes).toHaveBeenLastCalledWith({ start: '', hours: 1 })
  expect(container.querySelector('.w-selection')).toBeNull()
  await act(async () => slot('09:30').click())
  expect(changes).toHaveBeenLastCalledWith({ start: '2026-11-24T09:30:00.000Z', hours: 1 })
})

test('available cells have no details until selected; selection shows instructor and a free vehicle', async () => {
  const records = data()
  records.instructors[0].vehicleIds = ['car', 'second-car']
  records.vehicles.push({ id: 'second-car', name: 'Free Car', active: true })
  records.busy.push({ vehicleId: 'car', instructorId: 'other', start: '2026-11-24T08:00:00+01:00', end: '2026-11-24T10:00:00+01:00' })
  await act(async () => root.render(<Harness records={records} />))
  expect(slot('07:00').dataset.available).toBe('true')
  expect(slot('07:00').textContent).toBe('')
  expect(container.querySelector('.w-selection')).toBeNull()
  await act(async () => slot('07:00').click())
  const selection = container.querySelector('.w-selection')
  expect(selection.textContent).toContain('08:00–09:00')
  expect(selection.textContent).toContain('Test Teacher')
  expect(selection.textContent).toContain('Free Car')
  const count = changes.mock.calls.length
  await act(async () => selection.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })))
  expect(changes).toHaveBeenCalledTimes(count)
})
