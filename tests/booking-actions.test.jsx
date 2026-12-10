// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import BookingStaffActions from '../src/BookingStaffActions'
import { setPreference } from '../src/preferences'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, container
const booking = { id: 'lesson', version: 3, start: '2026-11-19T09:00:00Z', end: '2026-11-19T13:00:00Z', hours: 4, status: 'CONFIRMED', attended: 0, charged: 0, instructorId: 'teacher', vehicleId: 'car', locationId: 'place', student: { user: { name: 'Test Student' } } }
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-20T12:00:00Z'))
  setPreference('language', 'pl')
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.open = true } })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.open = false } })
  container = document.createElement('div'); document.body.append(container); root = createRoot(container)
})
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })

test.each([
  ['Jazda się nie odbyła', '/settle', 'POST', false, { attended: 0, chargedAbsence: 0 }],
  ['Anuluj jazdę', '/staff-cancel', 'POST', true, {}],
  ['Edytuj jazdę', '', 'PATCH', true, { instructorId: 'teacher', vehicleId: 'car', locationId: 'place', start: '2026-11-22T09:00:00.000Z', end: '2026-11-22T13:00:00.000Z' }],
])('%s opens a dialog and submits canonical version and intended payload', async (label, suffix, method, future, expected) => {
  const record = future ? { ...booking, start: '2026-11-22T09:00:00Z', end: '2026-11-22T13:00:00Z' } : booking
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ booking: record, canCalendar: true, canSettle: true, instructors: [{ id: 'teacher', user: { name: 'Teacher' } }], vehicles: [{ id: 'car', name: 'Car', instructorIds: ['teacher'] }], locations: [{ id: 'place', name: 'Place' }] }) }))
  const mutate = vi.fn().mockResolvedValue(true)
  await act(async () => root.render(<BookingStaffActions booking={record} canCalendar canSettle busy={false} mutate={mutate} />))
  await act(async () => container.querySelector(`[aria-label="${label}"]`).click())
  const dialog = document.querySelector('dialog')
  expect(dialog.open).toBe(true)
  dialog.querySelector('[name=reason]').value = 'Staff action reason'
  await act(async () => dialog.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate).toHaveBeenCalledWith(`/bookings/lesson${suffix}`, { expectedVersion: 3, reason: 'Staff action reason', ...expected }, expect.any(String), method, expect.any(Function))
  expect(document.querySelector('dialog')).toBeNull()
})

test('future lessons cannot be settled and no actions are exposed without permissions', async () => {
  await act(async () => root.render(<BookingStaffActions booking={{ ...booking, start: '2026-11-22T09:00:00Z', end: '2026-11-22T13:00:00Z' }} canCalendar canSettle />))
  expect(container.querySelector('[aria-label="Jazda zakończona"]').disabled).toBe(true)
  expect(container.querySelector('[aria-label="Jazda się nie odbyła"]').disabled).toBe(true)
  expect(container.querySelector('[aria-label="Edytuj jazdę"]').disabled).toBe(false)
  await act(async () => root.render(<BookingStaffActions booking={booking} />))
  expect(container.textContent).toBe('')
})

test('complete immediately settles every assigned hour without a dialog or confirmation', async () => {
  const mutate = vi.fn().mockResolvedValue(true), confirm = vi.spyOn(window, 'confirm')
  await act(async () => root.render(<BookingStaffActions booking={booking} canSettle mutate={mutate} />))
  await act(async () => {
    container.querySelector('[aria-label="Jazda zakończona"]').click()
    container.querySelector('[aria-label="Jazda zakończona"]').click()
  })
  expect(mutate).toHaveBeenCalledOnce()
  expect(mutate).toHaveBeenCalledWith('/bookings/lesson/settle', { expectedVersion: 3, attended: 4, chargedAbsence: 0, reason: 'Jazda zakończona w całości.' }, expect.any(String), 'POST', expect.any(Function))
  expect(confirm).not.toHaveBeenCalled()
  expect(document.querySelector('dialog')).toBeNull()
  expect(container.querySelector('[aria-label="Jazda zakończona"]')).toBeNull()
  expect(container.querySelector('[aria-label="Edytuj zakończoną jazdę"]')).not.toBeNull()
})

test.each(['return', 'charge', 'cancel', 'excess', 'fraction'])('partial settlement: %s', async mode => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ booking, canSettle: true }) }))
  const mutate = vi.fn().mockResolvedValue(true), confirm = vi.spyOn(window, 'confirm').mockReturnValue(mode !== 'cancel')
  await act(async () => root.render(<BookingStaffActions booking={booking} canSettle mutate={mutate} />))
  await act(async () => container.querySelector('[aria-label="Jazda zakończona częściowo"]').click())
  const form = document.querySelector('dialog form'), input = form.querySelector('[name=attended]'), checkbox = form.querySelector('[type=checkbox]')
  expect(input.max).toBe('4'); expect(input.step).toBe('1'); expect(checkbox.checked).toBe(false)
  expect(form.querySelector('[name=reason]').required).toBe(false)
  if (mode === 'charge' || mode === 'cancel') await act(async () => checkbox.click())
  if (mode === 'excess') input.value = '5'
  if (mode === 'fraction') input.value = '1.5'
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  if (['cancel', 'excess', 'fraction'].includes(mode)) {
    expect(mutate).not.toHaveBeenCalled()
    expect(document.querySelector('dialog')).not.toBeNull()
  } else {
    expect(mutate).toHaveBeenCalledWith('/bookings/lesson/settle', { expectedVersion: 3, attended: 1, chargedAbsence: mode === 'charge' ? 3 : 0 }, expect.any(String), 'POST', expect.any(Function))
  }
  expect(confirm).toHaveBeenCalledTimes(['charge', 'cancel'].includes(mode) ? 1 : 0)
})

test.each(['partial', 'absent'])('settled lessons expose only correction and save %s against the current version', async kind => {
  const settled = { ...booking, status: 'SETTLED', attended: 4, charged: 4, version: 5 }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ booking: settled, canSettle: true }) }))
  const mutate = vi.fn().mockResolvedValue(true)
  await act(async () => root.render(<BookingStaffActions booking={settled} canSettle canCalendar mutate={mutate} />))
  expect(container.querySelectorAll('.b-staff-actions button')).toHaveLength(1)
  await act(async () => container.querySelector('[aria-label="Edytuj zakończoną jazdę"]').click())
  const form = document.querySelector('dialog form'), select = form.querySelector('[name=correctionType]')
  if (kind === 'absent') await act(async () => { select.value = 'absent'; select.dispatchEvent(new Event('change', { bubbles: true })) })
  else form.querySelector('[name=attended]').value = '2'
  form.querySelector('[name=reason]').value = 'Correct previous settlement'
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate).toHaveBeenCalledWith('/bookings/lesson/settle', { expectedVersion: 5, reason: 'Correct previous settlement', attended: kind === 'partial' ? 2 : 0, chargedAbsence: 0 }, expect.any(String), 'POST', expect.any(Function))
})

test('failed completion keeps the original actions available', async () => {
  const mutate = vi.fn().mockResolvedValue(false)
  await act(async () => root.render(<BookingStaffActions booking={booking} canSettle mutate={mutate} />))
  await act(async () => container.querySelector('[aria-label="Jazda zakończona"]').click())
  expect(container.querySelector('[aria-label="Jazda zakończona"]').disabled).toBe(false)
  expect(container.querySelector('[aria-label="Edytuj zakończoną jazdę"]')).toBeNull()
})
