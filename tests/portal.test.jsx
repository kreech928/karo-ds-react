// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { setPreference } from '../src/preferences'
import Portal, { Login, ResourceRow, VehicleFaultForm } from '../src/Portal'
import { availableSlots, dayKey } from '../src/slots'
import { InstructorDialog, InstructorVehiclesDialog } from '../src/InstructorManager'
import StudentDialog from '../src/StudentDialog'
import StudentHoursDialog from '../src/StudentHoursDialog'
import StudentExamsDialog from '../src/StudentExamsDialog'
import StudentArchiveDialog from '../src/StudentArchiveDialog'
import StudentRestoreDialog from '../src/StudentRestoreDialog'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
beforeEach(() => { setPreference('language', 'pl'); setPreference('theme', 'light') })
test('restore popup shows previous balance and submits a new course without touching personal details', async () => {
  mockNativeDialog()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ balance: 4 }) }))
  const mutate = vi.fn().mockResolvedValue(true), onClose = vi.fn(), onRestored = vi.fn()
  await render(<StudentRestoreDialog student={{ id: 'student', user: { name: 'Ola' }, pkk: '12345678901234567890' }} canCredit={true} busy={false} mutate={mutate} onClose={onClose} onRestored={onRestored} />)
  const form = document.querySelector('dialog form')
  expect(form.textContent).toContain('4 h')
  const select = form.querySelector('[name=courseType]')
  await act(async () => { select.value = 'FULL'; select.dispatchEvent(new Event('change', { bubbles: true })) })
  expect(form.querySelector('[name=hours]').value).toBe('30')
  form.querySelector('[name=comment]').value = 'Nowy pełny kurs'
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[0][0]).toBe('/students/student/restore')
  expect(mutate.mock.calls[0][1]).toEqual({ courseType: 'FULL', pkk: '12345678901234567890', hours: 30, expectedBalance: 4, bookingActive: false, comment: 'Nowy pełny kurs' })
  expect(onClose).toHaveBeenCalled()
  expect(onRestored).toHaveBeenCalled()
})
test('archive popup submits reason, comment and exact amount in cents independently of profile', async () => {
  mockNativeDialog()
  const mutate = vi.fn().mockResolvedValue(true), onClose = vi.fn()
  await render(<StudentArchiveDialog student={{ id: 'student', user: { name: 'Ola' } }} canCredit={true} busy={false} mutate={mutate} onClose={onClose} />)
  const form = document.querySelector('dialog form')
  form.querySelector('[name=comment]').value = 'Rezygnacja z kursu'
  form.querySelector('[name=refund]').value = '123,45'
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[0][0]).toBe('/students/student/archive')
  expect(mutate.mock.calls[0][1]).toEqual({ reason: 'WITHDRAWN', comment: 'Rezygnacja z kursu', refundAmountCents: 12345 })
  expect(onClose).toHaveBeenCalled()
})
test('archive view requests archived students and shows preserved archive details', async () => {
  mockNativeDialog()
  const data = fixture(); data.user.student = null; data.user.permissions = ['users.manage', 'course.complete']
  const activeStudent = { id: 'student', user: { name: 'Ola', email: 'ola@example.test', active: true }, courseType: 'FULL', internalTheoryPassed: true, internalPracticePassed: true, stateTheoryPassed: true, statePracticePassed: true }
  const archivedStudent = { ...activeStudent, archivedAt: '2026-11-11T10:00:00Z', archiveReason: 'NON_PAYMENT', archiveComment: 'Rezygnacja po uzgodnieniu ze szkołą', refundAmountCents: 50000 }
  const fetch = vi.fn().mockImplementation(async url => ({ ok: true, json: async () => url === '/api/students/student/details' ? { ...archivedStudent, pesel: '90010200006', phone: '123456789', birthDate: '1990-01-02', correspondenceAddress: 'Testowa 1', summary: { balance: 4, attended: 26, reserved: 0 }, user: { ...archivedStudent.user, active: false, roles: [] } } : url.startsWith('/api/students?') ? { items: [new URL(url, 'http://localhost').searchParams.get('archived') === 'true' ? archivedStudent : activeStudent], total: 1, schoolTotal: 1, page: 1, pages: 1 } : data }))
  vi.stubGlobal('fetch', fetch)
  await render(<Portal onClose={() => {}} onLogout={() => {}} />)
  await act(async () => [...container.querySelectorAll('nav button')].find(button => button.textContent.includes('Kursanci')).click())
  await act(async () => container.querySelector('[aria-label="Akcje kursanta: Ola"]').click())
  expect(document.querySelector('[role=menu]').textContent).toContain('Zakończ kurs')
  await act(async () => document.querySelector('[role=menu]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Archiwum').click())
  expect(container.textContent).toContain('Archiwum kursantów')
  expect([...container.querySelectorAll('thead th')].map(node => node.textContent)).toEqual(['Imię i nazwisko', 'E-mail', 'Telefon', 'Info', 'Akcje'])
  expect(container.querySelector('table').textContent).toContain('ola@example.test')
  await act(async () => container.querySelector('[aria-label="Informacje o kursancie: Ola"]').click())
  expect(document.querySelector('dialog').textContent).toContain('Brak płatności')
  expect(document.querySelector('dialog').textContent).toContain('ola@example.test')
  expect(document.querySelector('dialog').textContent).toContain('90010200006')
  expect(document.querySelector('dialog').textContent).toContain(archivedStudent.archiveComment)
  await act(async () => document.querySelector('[aria-label="Zamknij informacje o kursancie"]').click())
  expect(container.querySelector('[aria-label="Dodaj kursanta"]')).toBeNull()
  await act(async () => container.querySelector('[aria-label="Akcje kursanta: Ola"]').click())
  expect(document.querySelector('[role=menu]').textContent).not.toContain('Edytuj kursanta')
  expect(document.querySelector('[role=menu]').textContent).toContain('Przywróć kursanta')
  await act(async () => document.querySelector('[role=menu] button').click())
  expect(document.querySelector('dialog').textContent).toContain(archivedStudent.archiveComment)
})
test('phone student actions stay open on scroll and lead to the edit form', async () => {
  mockNativeDialog()
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const data = fixture()
  data.user.student = null
  data.user.permissions = ['users.manage']
  const student = { id: 'student', user: { name: 'Ola', email: 'ola@example.test', active: true }, courseType: 'FULL', bookingActive: true }
  vi.stubGlobal('fetch', vi.fn(async url => ({
    ok: true, json: async () => url.startsWith('/api/students?')
      ? { items: [student], total: 1, schoolTotal: 1, page: 1, pages: 1 }
      : url === '/api/students/student/details' ? student : data,
  })))
  await render(<Portal />)
  await act(async () => container.querySelector('[aria-label="Otwórz menu"]').click())
  await act(async () => [...container.querySelectorAll('nav button')].find(button => button.textContent === 'Kursanci').click())
  await act(async () => container.querySelector('[aria-label="Akcje kursanta: Ola"]').click())
  const actions = document.querySelector('.r-action-dialog[open]')
  expect(actions).not.toBeNull()
  await act(async () => window.dispatchEvent(new Event('scroll')))
  await act(async () => [...actions.querySelectorAll('button')].find(button => button.textContent === 'Edytuj kursanta').click())
  expect(document.querySelector('.r-action-dialog')).toBeNull()
  expect(document.querySelector('dialog[open] h2').textContent).toBe('Edytuj kursanta')
})

test('student table paginates and sends search, sort and combined filters to the backend', async () => {
  const data = fixture()
  data.user.student = null
  data.user.permissions = ['users.manage']
  const first = { id: 'one', user: { name: 'Anna Pełna', email: 'anna@example.test', active: true }, phone: '123456789', courseType: 'FULL', bookingActive: false, internalTheoryPassed: true }
  const remote = { id: 'remote', user: { name: 'Kursant poza 200', email: 'remote@example.test', active: false }, courseType: 'FULL', bookingActive: false }
  const fetch = vi.fn().mockImplementation(async url => {
    if (!url.startsWith('/api/students?')) return { ok: true, json: async () => data }
    const query = new URL(url, 'http://localhost').searchParams
    const page = Number(query.get('page'))
    const searching = Boolean(query.get('search'))
    return { ok: true, json: async () => ({ items: [searching ? remote : first], total: searching ? 1 : 260, schoolTotal: 260, page: searching ? 1 : page, pages: searching ? 1 : 11, pageSize: 25 }) }
  })
  vi.stubGlobal('fetch', fetch)
  await render(<Portal onClose={() => {}} onLogout={() => {}} />)
  await act(async () => [...container.querySelectorAll('nav button')].find(button => button.textContent.includes('Kursanci')).click())
  const lastQuery = () => new URL(fetch.mock.calls.filter(([url]) => url.startsWith('/api/students?')).at(-1)[0], 'http://localhost').searchParams
  const table = container.querySelector('table')
  expect(table.querySelectorAll('thead th')).toHaveLength(11)
  expect(lastQuery().get('pageSize')).toBe('25')
  expect(container.textContent).toContain('Strona 1 z 11')
  expect(container.querySelector('[name=courseFilter]')).toBeNull()
  const topPagination = container.querySelector('[aria-label="Strony kursantów — góra"]')
  const bottomPagination = container.querySelector('[aria-label="Strony kursantów — dół"]')
  expect(topPagination.textContent).not.toContain('Strona')
  expect(bottomPagination.textContent).toContain('Strona 1 z 11')
  expect(topPagination.querySelector('[aria-label="Poprzednia strona"]').disabled).toBe(true)
  await act(async () => topPagination.querySelector('[aria-label="Następna strona"]').click())
  expect(lastQuery().get('page')).toBe('2')
  expect(container.textContent).toContain('Strona 2 z 11')
  await act(async () => table.querySelector('thead button').click())
  expect(lastQuery().get('page')).toBe('1')
  expect(lastQuery().get('direction')).toBe('desc')
  expect(table.querySelector('thead th').getAttribute('aria-sort')).toBe('descending')
  await act(async () => container.querySelector('.p-filter-toggle').click())
  const field = container.querySelector('[name=courseFilter]')
  await act(async () => { field.value = 'FULL'; field.dispatchEvent(new Event('change', { bubbles: true })) })
  expect(lastQuery().get('course')).toBe('FULL')
  await act(async () => { container.querySelector('.p-exam-filter-dropdown').open = true; container.querySelector('[name=internalTheoryPassedFilter][value=true]').click() })
  expect(lastQuery().get('internalTheoryPassed')).toBe('true')
  expect(lastQuery().get('course')).toBe('FULL')
  const search = container.querySelector('[name=studentSearch]')
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(search, 'poza 200'); search.dispatchEvent(new Event('input', { bubbles: true })) })
  expect(lastQuery().get('search')).toBe('poza 200')
  expect(container.querySelector('tbody th').textContent).toBe('Kursant poza 200')
  expect(container.textContent).toContain('Wyniki: 1 z 260')
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Wyczyść filtry').click())
  expect(lastQuery().has('course')).toBe(false)
  expect(lastQuery().has('internalTheoryPassed')).toBe(false)
  expect(lastQuery().has('search')).toBe(false)
  expect(lastQuery().get('page')).toBe('1')
  const actions = container.querySelector('[aria-label="Akcje kursanta: Anna Pełna"]')
  await act(async () => actions.click())
  expect(document.querySelector('[role=menu]').textContent).toContain('Egzaminy')
  await act(async () => document.querySelector('[role=menu]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  expect(document.querySelector('[role=menu]')).toBeNull()
  expect(document.activeElement).toBe(actions)
})
test('student list ignores late responses from earlier search requests', async () => {
  const data = fixture(); data.user.student = null; data.user.permissions = ['users.manage']
  const student = name => ({ id: name, user: { name, email: 'test@example.test', active: true }, courseType: 'FULL' })
  const response = name => ({ ok: true, json: async () => ({ items: [student(name)], total: 1, schoolTotal: 260, page: 1, pageSize: 25, pages: 1 }) })
  const pending = {}
  vi.stubGlobal('fetch', vi.fn().mockImplementation(url => {
    if (!url.startsWith('/api/students?')) return Promise.resolve({ ok: true, json: async () => data })
    const search = new URL(url, 'http://localhost').searchParams.get('search')
    if (!search) return Promise.resolve(response('Initial'))
    return new Promise(resolve => { pending[search] = resolve })
  }))
  await render(<Portal onClose={() => {}} onLogout={() => {}} />)
  await act(async () => [...container.querySelectorAll('nav button')].find(button => button.textContent.includes('Kursanci')).click())
  const search = container.querySelector('[name=studentSearch]')
  for (const value of ['older', 'newer']) await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(search, value); search.dispatchEvent(new Event('input', { bubbles: true })) })
  await act(async () => pending.newer(response('Newer result')))
  await act(async () => pending.older(response('Older result')))
  expect(container.querySelector('tbody th').textContent).toBe('Newer result')
})

test('student edit preloads profile and omits unchanged PESEL, credits and activation', async () => {
  mockNativeDialog()
  const mutate = vi.fn().mockResolvedValue(true), onClose = vi.fn()
  const student = { id: 'student', user: { name: 'Ola Testowa', email: 'ola@example.test' }, phone: '123456789', birthDate: '1990-01-02', courseType: 'FULL', pkk: '12345678901234567890', correspondenceAddress: 'Testowa 1' }
  await render(<StudentDialog student={student} busy={false} canCredit={true} mutate={mutate} onClose={onClose} />)
  const form = document.querySelector('dialog form')
  expect(form.querySelector('[name=name]').value).toBe(student.user.name)
  expect(form.querySelector('[name=pesel]').value).toBe('')
  expect(form.querySelector('[name=pesel]').required).toBe(false)
  expect(form.querySelector('[name=hours]')).toBeNull()
  expect(form.querySelector('[name=bookingActive]')).toBeNull()
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[0][0]).toBe('/students/student')
  expect(mutate.mock.calls[0][3]).toBe('PATCH')
  expect(mutate.mock.calls[0][1]).toEqual({ name: student.user.name, email: student.user.email, phone: student.phone, birthDate: student.birthDate, courseType: student.courseType, pkk: student.pkk, correspondenceAddress: student.correspondenceAddress })
  expect(onClose).toHaveBeenCalled()
})
test('exam popup saves only changed exam values and retains input after an error', async () => {
  mockNativeDialog()
  const mutate = vi.fn().mockImplementation(async (_path, _body, _message, _method, onFailure) => { onFailure('Błąd zapisu'); return false })
  const onClose = vi.fn()
  await render(<StudentExamsDialog student={{ id: 'student', user: { name: 'Ola' }, internalTheoryPassed: false }} focusField="internalTheoryPassed" busy={false} mutate={mutate} onClose={onClose} />)
  const form = document.querySelector('dialog form'), checkbox = form.querySelector('[name=internalTheoryPassed]')
  expect(document.activeElement).toBe(checkbox)
  await act(async () => checkbox.click())
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[0][0]).toBe('/students/student/exams')
  expect(mutate.mock.calls[0][1]).toEqual({ internalTheoryPassed: true })
  expect(mutate.mock.calls[0][3]).toBe('PATCH')
  expect(document.querySelector('dialog [role=alert]').textContent).toBe('Błąd zapisu')
  expect(checkbox.checked).toBe(true)
  expect(onClose).not.toHaveBeenCalled()
})

test('hour popup loads current balance and submits total as an audited correction', async () => {
  mockNativeDialog()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ balance: 20, reserved: 6 }) }))
  const mutate = vi.fn().mockResolvedValue(true), onClose = vi.fn()
  await render(<StudentHoursDialog student={{ id: 'student', user: { name: 'Ola' } }} busy={false} mutate={mutate} onClose={onClose} />)
  expect(document.querySelector('dialog').textContent).toContain('20 h')
  const toggle = [...document.querySelectorAll('dialog button')].find(button => button.textContent === 'Zmień całkowitą wartość godzin')
  await act(async () => toggle.click())
  const input = document.querySelector('dialog [name=hours]')
  expect(input.min).toBe('6')
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '12'); input.dispatchEvent(new Event('input', { bubbles: true })) })
  document.querySelector('dialog [name=reason]').value = 'Korekta salda'
  await act(async () => document.querySelector('dialog form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[0][0]).toBe('/students/student/hours/total')
  expect(mutate.mock.calls[0][1]).toEqual({ hours: 12, reason: 'Korekta salda', expectedBalance: 20 })
  expect(onClose).toHaveBeenCalled()
})
test('manual student creation submits initial hours and preserves form on conflict', async () => {
  mockNativeDialog()
  const mutate = vi.fn().mockImplementation(async (_path, _body, _message, _method, onFailure) => { onFailure('Konto już istnieje.'); return false })
  const onClose = vi.fn()
  await render(<StudentDialog busy={false} canCredit={true} mutate={mutate} onClose={onClose} />)
  const form = document.querySelector('dialog form')
  form.querySelector('[name=name]').value = 'Ola Testowa'
  form.querySelector('[name=email]').value = 'OLA@example.test'
  form.querySelector('[name=phone]').value = '123456789'
  form.querySelector('[name=pesel]').value = '90010200003'
  form.querySelector('[name=birthDate]').value = '1990-01-02'
  form.querySelector('[name=pkk]').value = '12345678901234567890'
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[0][0]).toBe('/students')
  expect(mutate.mock.calls[0][1]).toEqual({ name: 'Ola Testowa', email: 'ola@example.test', phone: '123456789', pesel: '90010200003', birthDate: '1990-01-02', pkk: '12345678901234567890', correspondenceAddress: '', courseType: 'FULL', hours: 30, bookingActive: false })
  expect(document.querySelector('dialog [role=alert]').textContent).toContain('Konto już istnieje')
  expect(onClose).not.toHaveBeenCalled()
})
const fixture = () => ({
  user: { id: 'student-user', name: 'Ola Testowa', email: 'ola@example.test', roles: [], permissions: [], student: { id: 'student', courseType: 'FULL', bookingActive: true } },
  summary: { balance: 26, reserved: 4, reservable: 6, attended: 4 },
  instructors: [{ id: 'teacher', vehicleIds: ['car'], user: { name: 'Anna Testowa', active: true } }],
  availability: [{ id: 'a', instructorId: 'teacher', status: 'APPROVED', start: '2026-11-12T08:00:00+01:00', end: '2026-11-12T12:00:00+01:00' }],
  bookings: [], busy: [], blocks: [], vehicles: [], locations: [{ id: 'place', name: 'Dworzec', address: 'Plac 1' }], ledger: [],
})
const now = Date.parse('2026-11-12T06:00:00+01:00')
function mockNativeDialog() {
  // jsdom does not implement the native dialog top layer.
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.setAttribute('open', '') } })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.removeAttribute('open') } })
}
test('instructor dialog submits all profile fields and closes only on success', async () => {
  mockNativeDialog()
  const profile = { givenNames: 'Jan Adam', familyNames: 'Testowy', birthDate: '1990-01-02', phone: '123456789', email: 'test@example.test', instructorNumber: 'TEST-01', licenseValidUntil: '2028-12-31' }
  const mutate = vi.fn().mockResolvedValue(true), onClose = vi.fn()
  await render(<InstructorDialog profile={profile} mutate={mutate} busy={false} onClose={onClose} />)
  const form = document.querySelector('.p-instructor-dialog form')
  expect(new FormData(form).get('givenNames')).toBe('Jan Adam')
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate).toHaveBeenCalledWith('/instructor-profiles', profile, expect.any(String), 'POST', expect.any(Function))
  expect(onClose).toHaveBeenCalled()
})
test('instructor edit preserves input and shows server error after failed save', async () => {
  mockNativeDialog()
  const mutate = vi.fn().mockImplementation(async (_path, _body, _message, _method, onFailure) => { onFailure('Numer instruktora jest już używany.'); return false })
  const onClose = vi.fn()
  await render(<InstructorDialog profile={{ id: 'teacher', givenNames: 'Jan' }} mutate={mutate} busy={false} onClose={onClose} />)
  const form = document.querySelector('.p-instructor-dialog form')
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[0][0]).toBe('/instructor-profiles/teacher')
  expect(mutate.mock.calls[0][3]).toBe('PATCH')
  expect(document.querySelector('.p-instructor-dialog [role=alert]').textContent).toContain('Numer instruktora')
  expect(form.querySelector('[name=givenNames]').value).toBe('Jan')
  expect(onClose).not.toHaveBeenCalled()
})
test('fault form submits optional open-ended dates and comment', async () => {
  const mutate = vi.fn().mockResolvedValue(true), onClose = vi.fn()
  await render(<VehicleFaultForm vehicleId="car" mutate={mutate} busy={false} onClose={onClose} />)
  container.querySelector('[name=start]').value = '2026-11-12T10:00'
  container.querySelector('[name=comment]').value = 'Problem z silnikiem'
  await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate).toHaveBeenCalledWith('/vehicles/car/faults', { start: new Date('2026-11-12T10:00').toISOString(), comment: 'Problem z silnikiem' }, expect.any(String), 'POST', expect.any(Function))
  expect(onClose).toHaveBeenCalled()
})
test('fault form rejects inverted date ranges', async () => {
  const mutate = vi.fn()
  await render(<VehicleFaultForm vehicleId="car" mutate={mutate} busy={false} onClose={() => {}} />)
  container.querySelector('[name=start]').value = '2026-11-12T10:00'
  container.querySelector('[name=end]').value = '2026-11-12T09:00'
  container.querySelector('[name=comment]').value = 'Problem z silnikiem'
  await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate).not.toHaveBeenCalled()
  expect(container.querySelector('[role=alert]').textContent).toContain('Koniec awarii')
})
test('resource editor saves vehicle changes with PATCH', async () => {
  mockNativeDialog()
  const mutate = vi.fn().mockResolvedValue(true)
  await render(<ResourceRow item={{ id: 'car', name: 'Yaris', plate: 'TEST' }} type="vehicles" busy={false} mutate={mutate} />)
  await act(async () => container.querySelector('[aria-label="Edytuj: Yaris"]').click())
  const popup = document.querySelector('dialog')
  expect(container.querySelector('form')).toBeNull()
  popup.querySelector('[name=name]').value = 'Yaris II'
  await act(async () => popup.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate).toHaveBeenCalledWith('/vehicles/car', { name: 'Yaris II', plate: 'TEST', inspectionDue: null, insuranceDue: null, servicePlannedOn: null }, expect.any(String), 'PATCH', expect.any(Function))
})
test('location deletion requires confirmation and sends DELETE', async () => {
  const mutate = vi.fn().mockResolvedValue(true)
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  await render(<ResourceRow item={{ id: 'place', name: 'Dworzec', address: 'Plac 1' }} type="locations" busy={false} mutate={mutate} />)
  const button = container.querySelector('[aria-label="Usuń: Dworzec"]')
  await act(async () => button.click())
  expect(mutate).not.toHaveBeenCalled()
  await act(async () => button.click())
  expect(mutate).toHaveBeenCalledWith('/locations/place', null, expect.any(String), 'DELETE')
})
let root, container
async function render(element) {
  container = document.createElement('div'); document.body.append(container); root = createRoot(container)
  await act(async () => { root.render(element) })
}
afterEach(async () => { if (root) await act(async () => root.unmount()); container?.remove(); root = null; vi.unstubAllGlobals(); vi.restoreAllMocks() })
test('slots fall back to another assigned car and reject all blocked cars', () => {
  const data = fixture()
  data.instructors[0].vehicleIds = ['car', 'car-b']
  data.blocks.push({ vehicleId: 'car', start: '2026-11-12T07:00:00+01:00', end: '2026-11-12T20:00:00+01:00' })
  expect(availableSlots(data, 'teacher', '2026-11-12', 2, now)).toHaveLength(23)
  data.blocks.push({ vehicleId: 'car-b', start: '2026-11-12T07:00:00+01:00', end: '2026-11-12T20:00:00+01:00' })
  expect(availableSlots(data, 'teacher', '2026-11-12', 2, now)).toEqual([])
})
test('instructor vehicle dialog saves multiple assignments or an empty selection', async () => {
  mockNativeDialog()
  const mutate = vi.fn().mockResolvedValue(true)
  await render(<InstructorVehiclesDialog profile={{ id: 'teacher', user: { name: 'Test' }, vehicles: [{ vehicleId: 'a' }] }} vehicles={[{ id: 'a', name: 'Yaris', plate: 'TEST-A' }, { id: 'b', name: 'Clio', plate: 'TEST-B' }]} busy={false} mutate={mutate} onClose={() => {}} />)
  const dialog = document.querySelector('dialog')
  expect(dialog.querySelector('[value=a]').checked).toBe(true)
  dialog.querySelector('[value=b]').checked = true
  await act(async () => dialog.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[0][1]).toEqual({ vehicleIds: ['a', 'b'] })
  dialog.querySelectorAll('input').forEach(input => { input.checked = false })
  await act(async () => dialog.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[1][1]).toEqual({ vehicleIds: [] })
})
test('slots respect the 07:00–20:00 window, blocked days and full-hour duration', () => {
  const slots = availableSlots(fixture(), 'teacher', '2026-11-12', 2, now)
  expect(slots).toHaveLength(23)
  expect(slots[0]).toBe('2026-11-12T06:00:00.000Z')
  expect(slots.at(-1)).toBe('2026-11-12T17:00:00.000Z')
  expect(availableSlots({ ...fixture(), unavailableDays: [{ instructorId: 'teacher', day: '2026-11-12' }] }, 'teacher', '2026-11-12', 2, now)).toEqual([])
  expect(Date.parse(slots[1]) - Date.parse(slots[0])).toBe(30 * 60_000)
  expect(availableSlots(fixture(), 'teacher', '2026-11-12', 3, now)).toEqual([])
  expect(availableSlots(fixture(), 'teacher', '2026-11-12', 1.5, now)).toEqual([])
  expect(dayKey(slots[0])).toBe('2026-11-12')
})
test('WORD vehicle block and shared-vehicle bookings hide occupied slots', () => {
  const data = fixture()
  data.blocks.push({ vehicleId: 'car', start: '2026-11-12T07:00:00+01:00', end: '2026-11-12T10:00:00+01:00' })
  data.blocks.push({ vehicleId: 'car', start: '2026-11-12T12:00:00+01:00', end: '2026-11-12T20:00:00+01:00' })
  expect(availableSlots(data, 'teacher', '2026-11-12', 2, now)).toEqual(['2026-11-12T09:00:00.000Z'])
  data.busy.push({ vehicleId: 'car', instructorId: 'another', start: '2026-11-12T10:00:00+01:00', end: '2026-11-12T12:00:00+01:00' })
  expect(availableSlots(data, 'teacher', '2026-11-12', 2, now)).toEqual([])
})
test('inactive access, insufficient budget or another lesson on the day prevents booking', () => {
  const data = fixture()
  data.summary.reservable = 1
  expect(availableSlots(data, 'teacher', '2026-11-12', 2, now)).toEqual([])
  data.summary.reservable = 6
  data.user.student.bookingActive = false
  expect(availableSlots(data, 'teacher', '2026-11-12', 2, now)).toEqual([])
  data.user.student.bookingActive = true
  data.bookings.push({ studentId: 'student', status: 'SETTLED', start: '2026-11-12T06:00:00+01:00', end: '2026-11-12T07:00:00+01:00' })
  expect(availableSlots(data, 'teacher', '2026-11-12', 2, now)).toEqual([])
})
test('student dashboard uses API balance and exposes reservation form without admin navigation', async () => {
  mockNativeDialog()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => fixture() }))
  await render(<Portal onClose={() => {}} onLogout={() => {}} />)
  expect(container.textContent).toContain('Cześć, Ola.')
  expect(container.textContent).toContain('26 h')
  expect(container.textContent).toContain('4 / 10 h')
  expect(container.textContent).not.toContain('Zasoby szkoły')
  const button = [...container.querySelectorAll('button')].find(b => b.textContent.includes('Zarezerwuj jazdę'))
  await act(async () => button.click())
  expect(container.textContent).toContain('Dokąd jedziemy?')
  expect(container.querySelector('.p-reservation-fields select').textContent).toContain('Anna Testowa')
  const fields = () => container.querySelectorAll('.p-reservation-fields select')
  const choose = (field, value) => act(async () => { field.value = value; field.dispatchEvent(new Event('change', { bubbles: true })) })
  expect(fields()).toHaveLength(1)
  await choose(fields()[0], 'teacher')
  expect(fields()).toHaveLength(1)
  expect(container.querySelector('.w-calendar')).toBeNull()
  await act(async () => container.querySelector('.p-starting-location [aria-haspopup=dialog]').click())
  await act(async () => document.querySelector('.p-location-results button').click())
  expect(container.querySelector('.w-calendar')).not.toBeNull()
  await choose(fields()[0], '')
  expect(fields()).toHaveLength(1)
  expect(container.querySelector('.w-calendar')).toBeNull()
  expect(container.querySelector('.p-reservation-fields').textContent).not.toContain('Czas trwania')
})

test('student can search starting locations and explicitly replace the account default', async () => {
  mockNativeDialog()
  const data = fixture()
  data.user.student.preferredLocationId = 'place'
  data.locations.push({ id: 'second', name: 'Łączna', address: 'Parkowa 8' })
  const fetch = vi.fn(async (_url, options) => {
    if (options.method === 'PATCH') data.user.student.preferredLocationId = JSON.parse(options.body).locationId
    return { ok: true, json: async () => structuredClone(data) }
  })
  vi.stubGlobal('fetch', fetch)
  await render(<Portal />)
  await act(async () => [...container.querySelectorAll('nav button')].find(button => button.textContent === 'Terminarz').click())
  const picker = container.querySelector('.p-starting-location')
  expect(picker.textContent).toContain('Dworzec')
  await act(async () => picker.querySelector('[aria-haspopup=dialog]').click())
  const input = document.querySelector('.p-location-dialog input')
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'laczna parkowa')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(document.querySelectorAll('.p-location-results li')).toHaveLength(1)
  await act(async () => document.querySelector('.p-location-results button').click())
  expect(data.user.student.preferredLocationId).toBe('place')
  await act(async () => picker.querySelector('.p-link').click())
  expect(data.user.student.preferredLocationId).toBe('second')
  expect(picker.textContent).toContain('Domyślne miejsce rozpoczęcia')
})
test('administrator dashboard shows staff navigation rather than student totals', async () => {
  const data = fixture()
  data.user.student = null; data.user.name = 'Administrator'; data.user.roles = ['Administrator']
  data.user.permissions = ['users.manage', 'resources.manage', 'calendar.all']
  const completed = { id: 'completed', status: 'SETTLED', start: '2026-11-12T10:00:00Z', end: '2026-11-12T12:00:00Z', hours: 2, attended: 2, student: { user: { name: 'Kursant po jeździe' } }, instructor: { user: { name: 'Instruktor' } }, vehicle: { name: 'Pojazd' }, location: { name: 'Dworzec' } }
  data.completedToday = [completed]
  const fetch = vi.fn(async url => ({
    ok: true, json: async () => url.startsWith('/api/portal/completed-lessons') ? { items: [completed], hasNext: false } : data,
  }))
  vi.stubGlobal('fetch', fetch)
  await render(<Portal onClose={() => {}} onLogout={() => {}} />)
  expect(container.textContent).toContain('Zasoby szkoły')
  expect(container.textContent).toContain('Kursanci')
  expect(container.textContent).not.toContain('Moje godziny')
  expect(container.textContent).toContain('Sprawy do załatwienia')
  expect(container.textContent).toContain('Wszystko na bieżąco.')
  await act(async () => container.querySelector('[aria-label="Zakończone dzisiaj"]').click())
  expect(container.querySelector('.p-overview-grid .p-bookings-table').textContent).toContain('Kursant po jeździe')
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent.trim() === 'Wszystkie odbyte jazdy').click())
  expect(container.querySelector('h1').textContent).toBe('Terminarz')
  expect(container.querySelector('[aria-pressed=true]').textContent).toBe('Odbyte jazdy')
  expect(fetch.mock.calls.some(([url]) => url === '/api/portal/completed-lessons?page=1')).toBe(true)
  expect(container.querySelector('.p-bookings-table').textContent).toContain('Kursant po jeździe')
})
test('expired session displays an error and never renders fixture data', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({ message: 'Sesja wygasła' }) }))
  await render(<Portal onClose={() => {}} onLogout={() => {}} />)
  expect(container.querySelector('[role="alert"]').textContent).toContain('Sesja wygasła')
  expect(container.textContent).toContain('Przejdź do logowania')
  expect(container.textContent).not.toContain('26 h')
})
test('login initially submits only email and password and supports direct login without MFA', async () => {
  const onLogin = vi.fn()
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 'user', name: 'Admin' }) })
  vi.stubGlobal('fetch', fetch)
  await render(<Login onClose={() => {}} onLogin={onLogin} />)
  container.querySelector('[name=email]').value = 'admin@example.test'
  container.querySelector('[name=password]').value = 'test-password-only'
  expect(container.querySelector('[name=code]')).toBeNull()
  await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(fetch.mock.calls[0][0]).toBe('/api/auth/login')
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ email: 'admin@example.test', password: 'test-password-only' })
  expect(fetch.mock.calls[0][1].credentials).toBe('include')
  expect(onLogin).toHaveBeenCalledWith({ id: 'user', name: 'Admin' })
})
test('MFA is a separate second step that never resends the password', async () => {
  const onLogin = vi.fn()
  const fetch = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ mfaRequired: true }) }).mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({ message: 'Nieprawidłowy kod.' }) }).mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'user', name: 'Admin' }) })
  vi.stubGlobal('fetch', fetch)
  await render(<Login onClose={() => {}} onLogin={onLogin} />)
  container.querySelector('[name=email]').value = 'admin@example.test'
  container.querySelector('[name=password]').value = 'test-password-only'
  await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(onLogin).not.toHaveBeenCalled()
  expect(container.textContent).toContain('KROK 2 Z 2')
  expect(container.querySelector('[name=password]')).toBeNull()
  expect(container.querySelector('[name=email]')).toBeNull()
  container.querySelector('[name=code]').value = '123456'
  await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(fetch.mock.calls[1][0]).toBe('/api/auth/mfa')
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ code: '123456' })
  expect(container.querySelector('[role=alert]').textContent).toContain('Nieprawidłowy kod')
  await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(onLogin).toHaveBeenCalledWith({ id: 'user', name: 'Admin' })
})

test('registration and recovery previews validate inputs without sending personal data', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  await render(<Login onClose={() => {}} onLogin={vi.fn()} />)
  const clickButton = async label => act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === label).click())
  const input = name => container.querySelector(`input[name="${name}"]`)
  await clickButton('Załóż konto')
  await act(async () => container.querySelector('[value=FULL]').click())
  expect(input('pkk').required).toBe(false)
  await act(async () => container.querySelector('[value=SUPPLEMENTARY]').click())
  expect(input('pkk')).toBeNull()
  input('name').value = 'Test Kursant'
  input('email').value = 'test@example.test'
  input('phone').value = '+48 000 000 000'
  input('pesel').value = '00000000000'
  input('password').value = 'test-password-123'
  input('passwordConfirmation').value = 'wrong-password-123'
  await clickButton('Sprawdź formularz')
  expect(container.querySelector('[role=alert]').textContent).toBe('Hasła muszą być takie same.')
  input('passwordConfirmation').value = input('password').value
  await clickButton('Sprawdź formularz')
  expect(container.querySelector('[role=status]').textContent).toContain('Dane nie zostały wysłane.')
  expect(input('password').value).toBe('')
  await clickButton('Wróć do logowania')
  await clickButton('Nie pamiętasz hasła?')
  input('email').value = 'test@example.test'
  await clickButton('Sprawdź formularz')
  await clickButton('Zobacz ekran ustawiania hasła')
  expect(input('email')).toBeNull()
  expect(input('password').type).toBe('password')
  expect(document.activeElement).toBe(input('password'))
  expect(fetch).not.toHaveBeenCalled()
})
