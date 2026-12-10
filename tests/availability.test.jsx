// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import AvailabilityPlanner from '../src/AvailabilityPlanner'
import { planningMonths, toggleDates } from '../src/availabilityCalendar'
import { setPreference } from '../src/preferences'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, container
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-20T12:00:00Z'))
  setPreference('language', 'pl'); setPreference('theme', 'light')
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.open = true } })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.open = false } })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ plans: [], autoApproveAvailability: false }) }))
  container = document.createElement('div'); document.body.append(container); root = createRoot(container)
})
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); vi.useRealTimers() })
test('four planning months cross year boundaries and week toggles preserve selections in other months', () => {
  const months = planningMonths(new Date('2026-12-31T23:30:00Z'))
  expect(months.map(month => month.key)).toEqual(['2027-01', '2027-02', '2027-03', '2027-04'])
  expect(months[0].weeks.flat().filter(Boolean)).toEqual(months[0].dates)
  let selection = toggleDates(['2027-02-01'], ['2027-01-01', '2027-01-02'])
  selection = toggleDates(selection, ['2027-01-01', '2027-01-02'])
  expect(selection).toEqual(['2027-02-01'])
})
test('instructor selects a month, a week and individual days then submits Warsaw-local work hours once', async () => {
  const mutate = vi.fn().mockResolvedValue(true)
  const data = { user: { permissions: ['calendar.own'], instructor: { id: 'teacher' } }, instructors: [{ id: 'teacher', user: { name: 'Instruktor Testowy' } }], availability: [] }
  await act(async () => root.render(<AvailabilityPlanner data={data} busy={false} mutate={mutate} />))
  expect(container.querySelector('.a-settings select')).toBeNull()
  expect(container.querySelector('.a-calendar')).toBeNull()
  await act(async () => container.querySelector('[aria-label="Dodaj dyspozycyjność"]').click())
  expect(container.querySelector('.a-submit-block .a-approval-note').textContent).toBe('Zgłoszenia wymagają decyzji administratora')
  expect(container.querySelectorAll('.a-month-tabs button')).toHaveLength(4)
  expect([...container.querySelectorAll('.a-day')].filter(button => button.disabled)).toHaveLength(19)
  await act(async () => container.querySelectorAll('.a-month-tabs button')[1].click())
  await act(async () => container.querySelector('.a-month-heading input').click())
  expect(container.querySelectorAll('.a-day[aria-pressed=true]')).toHaveLength(23)
  await act(async () => container.querySelectorAll('.a-day-presets input')[1].click())
  expect(container.querySelectorAll('.a-day[aria-pressed=true]')).toHaveLength(27)
  await act(async () => container.querySelectorAll('.a-day-presets input')[2].click())
  expect(container.querySelectorAll('.a-day[aria-pressed=true]')).toHaveLength(31)
  await act(async () => container.querySelector('.a-day').click())
  expect(container.querySelectorAll('.a-day[aria-pressed=true]')).toHaveLength(30)
  await act(async () => container.querySelector('.a-week-select').click())
  expect(container.querySelectorAll('.a-day[aria-pressed=true]')).toHaveLength(31)
  await act(async () => container.querySelector('.a-week-select').click())
  expect(container.querySelectorAll('.a-day[aria-pressed=true]')).toHaveLength(25)
  await act(async () => container.querySelector('.a-calendar-footer .p-primary').click())
  const popup = document.querySelector('dialog')
  popup.querySelector('[name=startTime]').value = '09:00'; popup.querySelector('[name=endTime]').value = '17:00'
  await act(async () => popup.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate).toHaveBeenCalledTimes(1)
  expect(mutate.mock.calls[0][0]).toBe('/availability-plans')
  expect(mutate.mock.calls[0][1]).toMatchObject({ instructorId: 'teacher', startTime: '09:00', endTime: '17:00' })
  expect(mutate.mock.calls[0][1].dates).toHaveLength(25)
  expect(mutate.mock.calls[0][1].dates[0]).toBe('2026-12-07')
  expect(document.querySelector('dialog')).toBeNull()
  expect(container.querySelector('.a-calendar')).toBeNull()
  expect(container.querySelector('.a-list-month')).not.toBeNull()
})

test('daily list filters grouped requests by month and fetches previous/next months', async () => {
  const dates = Array.from({ length: 30 }, (_, index) => `2026-11-${String(index + 1).padStart(2, '0')}`).concat('2026-12-01')
  const plan = { id: 'plan', dates, startTime: '08:00', endTime: '16:00', active: false, version: 0, createdAt: '2026-11-01T10:00:00Z', requests: [{ id: 'request', status: 'PENDING', action: 'CREATE', dates, createdAt: '2026-11-01T10:00:00Z' }] }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ plans: [plan], legacy: [], autoApproveAvailability: false }) }))
  const data = { user: { permissions: ['calendar.own'], instructor: { id: 'teacher' } }, instructors: [{ id: 'teacher', user: { name: 'Instruktor Testowy' } }], availability: [] }
  await act(async () => root.render(<AvailabilityPlanner data={data} busy={false} mutate={vi.fn()} />))
  expect(container.querySelectorAll('tbody tr')).toHaveLength(11)
  expect(container.querySelector('tbody time').dateTime).toBe('2026-11-20')
  expect([...container.querySelectorAll('thead th')].some(node => node.textContent === 'Zgłoszono')).toBe(false)
  expect([...container.querySelectorAll('thead th')].some(node => node.textContent === 'Oczekujący wniosek')).toBe(false)
  await act(async () => container.querySelector('.a-day-request').click())
  expect(container.querySelector('.a-details-meta').textContent).toContain('Zgłoszono')
  expect(container.querySelector('.a-details-meta').textContent).toContain('Oczekujący wniosek')
  expect(container.querySelector('.a-details-meta').textContent).toContain('Dodanie dyspozycyjności')
  await act(async () => container.querySelector('.a-list-options input').click())
  expect(container.querySelectorAll('tbody tr')).toHaveLength(30)
  expect(container.querySelector('tbody time').dateTime).toBe('2026-11-01')
  expect(fetch.mock.calls.at(-1)[0]).toBe('/api/availability-plans/teacher?month=2026-11')
  await act(async () => container.querySelector('[aria-label="Następny miesiąc"]').click())
  expect(fetch.mock.calls.at(-1)[0]).toBe('/api/availability-plans/teacher?month=2026-12')
  expect(container.querySelectorAll('tbody tr')).toHaveLength(1)
  expect(container.querySelector('tbody time').dateTime).toBe('2026-12-01')
  await act(async () => container.querySelector('[aria-label="Poprzedni miesiąc"]').click())
  expect(container.querySelectorAll('tbody tr')).toHaveLength(30)
  await act(async () => container.querySelector('[aria-label="Poprzedni miesiąc"]').click())
  expect(fetch.mock.calls.at(-1)[0]).toBe('/api/availability-plans/teacher?month=2026-10')
  expect(container.querySelector('table')).toBeNull()
})

test('edit and removal submit only checked days, including their pending request version', async () => {
  const dates = ['2026-11-21', '2026-11-22', '2026-11-23'];
  const plan = { id: 'plan', dates, startTime: '08:00', endTime: '16:00', active: false, version: 0, createdAt: '2026-11-20T10:00:00Z', requests: [{ id: 'pending', action: 'CREATE', status: 'PENDING', dates, createdAt: '2026-11-20T10:00:00Z' }] }
  const legacy = { id: 'legacy', instructorId: 'teacher', status: 'APPROVED', start: '2026-11-24T08:00:00+01:00', end: '2026-11-24T16:00:00+01:00' }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ plans: [plan], legacy: [legacy], autoApproveAvailability: false }) }))
  const mutate = vi.fn().mockResolvedValue(true)
  const data = { user: { permissions: ['calendar.own'], instructor: { id: 'teacher' } }, instructors: [{ id: 'teacher', user: { name: 'Instruktor Testowy' } }], availability: [] }
  await act(async () => root.render(<AvailabilityPlanner data={data} busy={false} mutate={mutate} />))
  const toolbarButtons = () => [...container.querySelectorAll('.a-selection-toolbar button')]
  expect(toolbarButtons().find(button => button.textContent === 'Edytuj').disabled).toBe(true)
  await act(async () => container.querySelector('tbody input[type=checkbox]').click())
  await act(async () => toolbarButtons().find(button => button.textContent === 'Edytuj').click())
  let form = document.querySelector('dialog form')
  expect(form.querySelectorAll('.a-selection-preview li')).toHaveLength(1)
  form.querySelector('[name=startTime]').value = '10:00'; form.querySelector('[name=endTime]').value = '18:00'
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[0][0]).toBe('/availability-plans/selected/edit')
  expect(mutate.mock.calls[0][1]).toEqual({ items: [{ planId: 'plan', expectedVersion: 0, expectedPendingId: 'pending', dates: ['2026-11-21'] }], startTime: '10:00', endTime: '18:00' })
  expect([...container.querySelectorAll('tbody input[type=checkbox]')].some(input => input.checked)).toBe(false)
  await act(async () => container.querySelectorAll('tbody input[type=checkbox]')[1].click())
  await act(async () => toolbarButtons().find(button => button.textContent === 'Usuń').click())
  form = document.querySelector('dialog form')
  expect(form.querySelector('[name=startTime]')).toBeNull()
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[1][0]).toBe('/availability-plans/selected/removal')
  expect(mutate.mock.calls[1][1]).toEqual({ items: [{ planId: 'plan', expectedVersion: 0, expectedPendingId: 'pending', dates: ['2026-11-22'] }] })
  await act(async () => container.querySelectorAll('tbody input[type=checkbox]')[3].click())
  await act(async () => toolbarButtons().find(button => button.textContent === 'Edytuj').click())
  form = document.querySelector('dialog form')
  form.querySelector('[name=startTime]').value = '09:00'; form.querySelector('[name=endTime]').value = '17:00'
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[2][1]).toEqual({ items: [{ availabilityId: 'legacy', expectedStatus: 'APPROVED', expectedVersion: 0, dates: ['2026-11-24'] }], startTime: '09:00', endTime: '17:00' })
})

test('booking capsules and the action button expand only the selected day with contact links', async () => {
  const plan = { id: 'plan', dates: ['2026-11-21', '2026-11-22'], startTime: '08:00', endTime: '16:00', active: true, version: 1, requests: [] }
  const booking = (id, date, start, end, name, status = 'CONFIRMED') => ({ id, start: `${date}T${start}:00+01:00`, end: `${date}T${end}:00+01:00`, status, student: { phone: '123 456 789', user: { name, email: `${id}@example.test` } } })
  const bookings = [booking('ola', '2026-11-21', '10:00', '12:00', 'Ola Testowa'), booking('jan', '2026-11-21', '14:00', '16:00', 'Jan Testowy', 'PENDING'), booking('ewa', '2026-11-22', '10:00', '12:00', 'Ewa Testowa')]
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ plans: [plan], bookings, canViewBookings: true, legacy: [] }) }))
  const data = { user: { permissions: ['calendar.own'], instructor: { id: 'teacher' } }, instructors: [{ id: 'teacher', user: { name: 'Instruktor Testowy' } }], availability: [] }
  await act(async () => root.render(<AvailabilityPlanner data={data} busy={false} mutate={vi.fn()} />))
  expect([...container.querySelectorAll('thead th')].map(node => node.textContent).slice(4, 6)).toEqual(['Status', 'Zarezerwowane godziny'])
  const firstRow = container.querySelector('tbody tr')
  expect(firstRow.querySelectorAll('.a-booking-capsule')).toHaveLength(2)
  expect(container.querySelector('.a-bookings-table')).toBeNull()
  await act(async () => firstRow.querySelector('.a-booking-capsule').click())
  let nested = container.querySelector('.a-bookings-table')
  expect(nested.querySelectorAll(':scope > tbody > tr')).toHaveLength(2)
  expect(nested.textContent).toContain('Ola Testowa'); expect(nested.textContent).toContain('Jan Testowy'); expect(nested.textContent).not.toContain('Ewa Testowa')
  expect(nested.querySelector('[data-booking-selected=true]').textContent).toContain('Ola Testowa')
  expect(nested.querySelector('a[href="tel:123456789"]')).not.toBeNull()
  expect(nested.querySelector('a[href="mailto:ola@example.test"]')).not.toBeNull()
  const action = firstRow.querySelector('[aria-label^="Pokaż rezerwacje dnia"]')
  await act(async () => action.click()); expect(container.querySelector('.a-bookings-table')).toBeNull()
  await act(async () => action.click()); expect(container.querySelector('.a-bookings-table')).not.toBeNull()
  await act(async () => firstRow.querySelector('[aria-label^="Szczegóły zgłoszenia"]').click())
  expect(container.querySelector('.a-bookings-table')).toBeNull(); expect(container.querySelector('.a-details-meta')).not.toBeNull()
})
