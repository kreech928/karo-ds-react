// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Portal from '../src/Portal'
import { setPreference } from '../src/preferences'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let container, root
const lesson = (id, status) => ({ id, status, studentId: 'student', start: '2026-11-28T09:00:00Z', end: '2026-11-28T11:00:00Z', hours: 2, attended: 0, charged: 0, instructor: { userId: 'teacher', user: { name: 'Test Teacher' } }, student: { user: { name: 'Test Student' } }, vehicle: { name: 'Test Car' }, location: { name: 'Test Place' } })
beforeEach(() => {
  setPreference('language', 'pl')
  const data = { user: { id: 'admin', name: 'Test Admin', email: 'admin@example.test', roles: ['Administrator'], permissions: ['calendar.all', 'settlement.all'], student: null }, bookings: [lesson('confirmed', 'CONFIRMED'), lesson('cancelled', 'CANCELLED')], availability: [], availabilityRequests: [], faultWindows: [], instructors: [], summary: {} }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => data }))
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.open = true } })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.open = false } })
  container = document.createElement('div'); document.body.append(container); root = createRoot(container)
})
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); vi.useRealTimers() })
const button = text => [...container.querySelectorAll('button')].find(b => b.textContent === text)
test.each([['calendar.all'], ['calendar.own']])('overview uses tables for staff permissions %s', async permission => {
  const start = new Date(Date.now() + 86400000).toISOString(), end = new Date(Date.now() + 86400000 + 7200000).toISOString()
  const data = { user: { id: 'teacher', name: 'Test Teacher', roles: ['Instruktor'], permissions: [permission], student: null }, bookings: [{ ...lesson('future', 'CONFIRMED'), start, end }], availability: [], availabilityRequests: [], faultWindows: [], instructors: [], summary: {} }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => data }))
  await act(async () => root.render(<Portal />))
  for (const title of ['Najbliższe jazdy', 'Ostatnie rezerwacje']) {
    const section = [...container.querySelectorAll('h2')].find(h => h.textContent === title).closest('section')
    expect(section.querySelector('.p-bookings-table')).not.toBeNull()
    expect(section.querySelector('.p-booking')).toBeNull()
  }
})

test('student can read the settlement reason in history details without staff permissions', async () => {
  const data = { user: { id: 'student-user', name: 'Test Student', roles: [], permissions: [], student: { id: 'student', courseType: 'FULL', bookingActive: true } }, bookings: [{ ...lesson('settled', 'SETTLED'), reason: 'Silny ból głowy — przerwana jazda', attended: 1, charged: 1 }], availability: [], instructors: [], faultWindows: [], summary: { balance: 29, reserved: 0, attended: 1, reservable: 10 } }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => data }))
  await act(async () => root.render(<Portal />))
  await act(async () => button('Historia jazd').click())
  await act(async () => container.querySelector('.p-bookings-table [aria-expanded]').click())
  const reason = container.querySelector('details.p-booking-reason')
  expect(reason.open).toBe(false)
  await act(async () => reason.querySelector('summary').click())
  expect(reason.open).toBe(true)
  expect(reason.querySelector('p').textContent).toBe('Silny ból głowy — przerwana jazda')
  expect(container.querySelector('.p-booking-detail-row [aria-label="Edytuj zakończoną jazdę"]')).toBeNull()
})

test('history is a compact table and expanding a row retains lesson actions', async () => {
  await act(async () => root.render(<Portal />))
  await act(async () => button('Historia jazd').click())
  const table = container.querySelector('.p-bookings-table')
  expect([...table.querySelectorAll('thead th')].map(th => th.textContent)).toEqual(['Dzień', 'Godziny od–do', 'Godziny', 'Kursant', 'Instruktor', 'Pojazd', 'Miejsce rozpoczęcia', 'Status', 'Akcje'])
  expect(table.querySelectorAll('tbody>tr')).toHaveLength(2)
  const toggle = table.querySelector('[aria-expanded]')
  await act(async () => toggle.click())
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  expect(table.querySelector('.p-booking-detail-row').textContent).toContain('Edytuj jazdę')
  expect(table.querySelector('.p-booking-detail-row [aria-label="Anuluj jazdę"]')).not.toBeNull()
  await act(async () => toggle.click())
  expect(table.querySelector('.p-booking-detail-row')).toBeNull()
})
test('active bookings table excludes cancelled lessons', async () => {
  await act(async () => root.render(<Portal />))
  await act(async () => button('Terminarz').click())
  expect(container.querySelectorAll('.p-bookings-table tbody>tr')).toHaveLength(1)
  expect(container.querySelector('.p-bookings-table').textContent).not.toContain('Anulowana')
})

test('instructor opens manual booking from Schedule and submits a confirmed lesson for a selected student', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2030-01-07T06:00:00Z'))
  const data = {
    user: { id: 'teacher', name: 'Test Teacher', roles: ['Instruktor'], permissions: ['calendar.own'], instructor: { id: 'instructor' }, student: null },
    bookings: [], availability: [], faultWindows: [], unavailableDays: [], summary: {},
    instructors: [{ id: 'instructor', vehicleIds: ['car'], user: { name: 'Test Teacher', active: true } }],
    vehicles: [{ id: 'car', name: 'Test Car', plate: 'TEST' }],
    locations: [{ id: 'place', name: 'Test Place', address: 'Example 1' }],
  }
  const schedule = {
    summary: { reservable: 8 },
    bookings: [{ ...lesson('another-instructor', 'CONFIRMED'), start: '2030-01-08T09:30:00Z', end: '2030-01-08T11:30:00Z' }],
    busy: [{ vehicleId: 'car', start: '2030-01-07T07:30:00Z', end: '2030-01-07T08:30:00Z' }],
    blocks: [], unavailableDays: [],
  }
  const fetch = vi.fn(async url => ({
    ok: true, json: async () => {
      if (url.startsWith('/api/bookings/staff-students?')) return [{ id: 'student', preferredLocationId: 'place', user: { name: 'Ola', email: 'ola@example.test' } }]
      if (url === '/api/bookings/staff-students/student/schedule?instructorId=instructor&vehicleId=car') return schedule
      return data
    },
  }))
  vi.stubGlobal('fetch', fetch)
  await act(async () => root.render(<Portal />))
  await act(async () => button('Terminarz').click())
  await act(async () => button('Dodaj jazdę').click())
  const dialog = document.querySelector('dialog[open]')
  await act(async () => {
    const input = dialog.querySelector('input[type=search]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Ola')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => new Promise(resolve => setTimeout(resolve, 270)))
  await act(async () => dialog.querySelector('.p-location-results button').click())
  expect(dialog.textContent).toContain('Test Place')
  const vehicle = dialog.querySelector('select')
  await act(async () => { vehicle.value = 'car'; vehicle.dispatchEvent(new Event('change', { bubbles: true })) })
  const slot = start => dialog.querySelector(`.w-slot[data-start="${start}"]`)
  expect(slot('2030-01-08T15:00:00.000Z').disabled).toBe(true)
  expect(slot('2030-01-07T07:30:00.000Z').disabled).toBe(true)
  const freeSlot = slot('2030-01-07T09:30:00.000Z')
  const selection = () => dialog.querySelector('.w-selection')
  await act(async () => freeSlot.click())
  expect(selection().getAttribute('aria-label')).toContain('1 h')
  await act(async () => selection().click())
  expect(selection().getAttribute('aria-label')).toContain('2 h')
  await act(async () => selection().click())
  expect(selection()).toBeNull()
  await act(async () => freeSlot.click())
  await act(async () => selection().click())
  await act(async () => dialog.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  const [, request] = fetch.mock.calls.find(([url]) => url === '/api/bookings/staff')
  expect(JSON.parse(request.body)).toMatchObject({
    studentId: 'student', instructorId: 'instructor', vehicleId: 'car', locationId: 'place',
    start: '2030-01-07T09:30:00.000Z', end: '2030-01-07T11:30:00.000Z', manualOverride: false,
  })
  expect(JSON.parse(request.body)).not.toHaveProperty('reason')
})
test('mobile account menu exposes logout and closes after choosing it', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const logout = vi.fn()
  await act(async () => root.render(<Portal onLogout={logout} />))
  expect(container.querySelector('.p-topbar, .p-sidebar')).toBeNull()
  await act(async () => container.querySelector('[aria-label="Otwórz menu"]').click())
  const nav = container.querySelector('.p-phone-nav nav')
  expect(nav.textContent).toContain('Terminarz')
  await act(async () => nav.querySelector('summary').click())
  expect(nav.querySelector('details').open).toBe(true)
  await act(async () => button('Wyloguj się').click())
  expect(logout).toHaveBeenCalledOnce()
  expect(container.querySelector('.p-phone-nav nav')).toBeNull()
})

test('mobile Other links stay mounted when a tap blurs the summary before click', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  await act(async () => root.render(<Portal />))
  await act(async () => container.querySelector('[aria-label="Otwórz menu"]').click())
  const summary = container.querySelector('.p-phone-nav nav summary')
  await act(async () => summary.click())
  const history = button('Historia jazd')
  await act(async () => {
    summary.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }))
  })
  expect(container.contains(history)).toBe(true)
  await act(async () => history.click())
  expect(container.querySelector('h1').textContent).toBe('Historia jazd')
  expect(container.querySelector('.p-phone-nav nav')).toBeNull()
})
