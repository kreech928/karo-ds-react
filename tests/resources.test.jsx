// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import SchoolResources from '../src/SchoolResources'
import { setPreference } from '../src/preferences'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let container, root
const teacher = { id: 'teacher', userId: 'owner', givenNames: 'Jan', familyNames: 'Testowy', phone: '123456789', user: { name: 'Jan Testowy', email: 'teacher@example.test', active: true } }
const fixtures = () => ({ user: { id: 'owner', permissions: ['resources.manage', 'users.manage'] }, vehicles: [{ id: 'car', name: 'Test Car', plate: 'TEST-1', assignments: [{ instructorId: 'teacher', instructor: { user: teacher.user } }] }], locations: [{ id: 'place', name: 'Test Place', address: 'Test Street 1' }], faults: [] })
beforeEach(() => {
  setPreference('language', 'pl')
  vi.stubGlobal('fetch', vi.fn(async url => ({ ok: true, json: async () => url === '/api/instructor-profiles' ? [teacher] : {} })))
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.open = true } })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.open = false } })
  container = document.createElement('div'); document.body.append(container); root = createRoot(container)
})
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals() })

test('resource lists share semantic tables, separate contacts and preserve self-deactivation protection', async () => {
  await act(async () => root.render(<SchoolResources data={fixtures()} mutate={vi.fn()} busy={false} />))
  expect(container.querySelectorAll('.r-table')).toHaveLength(2)
  const rows = [...container.querySelectorAll('.r-table tbody tr')]
  expect(rows[0].querySelector('th[scope=row]').textContent).toBe('Jan Testowy')
  expect(rows[0].querySelector('[href="mailto:teacher@example.test"]')).not.toBeNull()
  expect(rows[0].querySelector('[href="tel:123456789"]')).not.toBeNull()
  expect(rows[0].querySelector('[aria-label="Dezaktywuj konto: Jan Testowy"]').disabled).toBe(true)
  expect(rows[1].textContent).toContain('TEST-1')
})

test('assigned instructors open outside the scrolling table and busy state disables resource mutations', async () => {
  await act(async () => root.render(<SchoolResources data={fixtures()} mutate={vi.fn()} busy />))
  expect(container.querySelector('[aria-label="Edytuj: Test Car"]').disabled).toBe(true)
  await act(async () => container.querySelector('[aria-label="Przypisani instruktorzy: Test Car"]').click())
  const dialog = document.querySelector('dialog')
  expect(dialog.open).toBe(true)
  expect(dialog.parentElement).toBe(document.body)
  expect(dialog.textContent).toContain('Jan Testowy')
})

test('closed faults do not mark a vehicle unavailable and empty resources have explicit messages', async () => {
  const data = fixtures(); data.faults = [{ id: 'fault', vehicleId: 'car', start: '2026-01-01T10:00:00Z', closedAt: '2026-01-02T10:00:00Z' }]; data.locations = []
  await act(async () => root.render(<SchoolResources data={data} mutate={vi.fn()} busy={false} />))
  expect(container.querySelectorAll('.r-table')[1].textContent).toContain('Dostępny')
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Otwórz listę miejsc').click())
  expect(container.querySelector('.r-table').textContent).toContain('Brak miejsc rozpoczęcia')
})

test('phone rows keep data visible with one action trigger and open existing dialogs from it', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  await act(async () => root.render(<SchoolResources data={fixtures()} mutate={vi.fn()} busy={false} />))
  const rows = [...container.querySelectorAll('.r-table tbody tr')]
  expect(rows.map(row => row.cells.length)).toEqual([2, 2])
  expect(rows.map(row => row.querySelectorAll('button').length)).toEqual([1, 1])
  expect(rows[0].textContent).toContain('teacher@example.test')
  expect(rows[1].textContent).toContain('TEST-1')
  await act(async () => rows[1].querySelector('button').click())
  const actionDialog = document.querySelector('.r-action-dialog')
  expect(actionDialog.open).toBe(true)
  await act(async () => [...actionDialog.querySelectorAll('button')].find(button => button.textContent === 'Przypisani instruktorzy').click())
  expect(document.querySelector('.r-action-dialog')).toBeNull()
  expect(document.querySelector('dialog').textContent).toContain('Jan Testowy')
})

test('locations open in a separate view and paginate the available rows', async () => {
  const data = fixtures()
  data.locations = Array.from({ length: 26 }, (_, index) => {
    const number = String(index + 1).padStart(2, '0')
    return { id: number, name: 'Miejsce ' + number, address: 'Parkowa ' + number }
  })
  await act(async () => root.render(<SchoolResources data={data} busy={false} mutate={vi.fn()} />))
  const clickText = async label => act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === label).click())
  await clickText('Otwórz listę miejsc')
  expect(container.querySelectorAll('.r-table tbody tr')).toHaveLength(25)
  await act(async () => container.querySelector('[aria-label="Następna strona"]').click())
  expect(container.querySelectorAll('.r-table tbody tr')).toHaveLength(1)
  expect(container.querySelector('.r-table tbody').textContent).toContain('Miejsce 26')
  await act(async () => {
    const input = container.querySelector('input[type=search]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Parkowa 01')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.querySelector('.r-table tbody').textContent).toContain('Miejsce 01')
  expect(container.querySelector('.r-location-pages').textContent).toContain('Strona 1 z 1')
  await clickText('Wróć do zasobów')
  expect(container.querySelector('.r-location-pages')).toBeNull()
})
