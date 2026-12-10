// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../src/App'
import PreferencesControls from '../src/PreferencesControls'
import { InstructorDialog } from '../src/InstructorManager'
import { initializePreferences, setPreference, systemLanguage, t } from '../src/preferences'
import { dateLabel, dayKey } from '../src/slots'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, container, cleanup, systemDark, changeTheme
beforeEach(() => {
  systemDark = false
  const media = { get matches() { return systemDark }, addEventListener: (_, listener) => { changeTheme = listener }, removeEventListener: vi.fn() }
  vi.stubGlobal('matchMedia', () => media)
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['pl-PL'])
  setPreference('theme', 'system'); setPreference('language', 'system')
  cleanup = initializePreferences()
  container = document.createElement('div'); document.body.append(container); root = createRoot(container)
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async url => ({ ok: url !== '/api/auth/me', status: url === '/api/auth/me' ? 401 : 200, json: async () => ({}) })))
})
afterEach(async () => { await act(async () => root.unmount()); container.remove(); cleanup(); document.querySelectorAll('dialog').forEach(node => node.remove()); vi.restoreAllMocks(); vi.unstubAllGlobals() })
async function render(ui) { await act(async () => root.render(ui)) }
async function select(label, value) {
  await act(async () => { const select = container.querySelector(`[aria-label="${label}"]`); select.value = value; select.dispatchEvent(new Event('change', { bubbles: true })) })
}
test('system language uses Polish for Polish variants and English for every other language', () => {
  expect(systemLanguage(['pl-PL'])).toBe('pl'); expect(systemLanguage(['pl'])).toBe('pl')
  expect(systemLanguage(['en-US'])).toBe('en'); expect(systemLanguage(['de-DE', 'pl-PL'])).toBe('en'); expect(systemLanguage([])).toBe('en')
})
test('theme follows system changes until an explicit selection and can return to system', async () => {
  await render(<PreferencesControls />)
  const displayedTheme = container.querySelector('[data-preference="theme"] .preference-value')
  expect(displayedTheme.textContent).toBe('Auto')
  expect(document.documentElement.dataset.theme).toBe('light')
  await act(async () => { systemDark = true; changeTheme() })
  expect(document.documentElement.dataset.theme).toBe('dark')
  await select('Motyw', 'light')
  expect(displayedTheme.textContent).toBe('Jasny')
  await act(async () => changeTheme())
  expect(document.documentElement.dataset.theme).toBe('light')
  await select('Motyw', 'system'); expect(document.documentElement.dataset.theme).toBe('dark')
})
test('website switches language, updates metadata and dates, and synchronizes two control instances', async () => {
  await render(<><App /><PreferencesControls /></>)
  const displayedLanguages = [...container.querySelectorAll('[data-preference="language"] .preference-value')]
  expect(displayedLanguages.map(label => label.textContent)).toEqual(['PL', 'PL'])
  expect(container.querySelector('h1').textContent).toBe('Szkoła jazdy Karo w Zielonej Górze')
  await select('Język', 'en')
  expect(container.querySelector('h1').textContent).toBe('Karo driving school in Zielona Góra')
  expect(document.documentElement.lang).toBe('en'); expect(document.title).toBe('Karo – driving school in Zielona Góra')
  expect(displayedLanguages.map(label => label.textContent)).toEqual(['EN', 'EN'])
  expect(dateLabel('2026-11-20T10:00:00Z')).toContain('November')
  expect([...container.querySelectorAll('[aria-label="Language"]')].every(select => select.value === 'en')).toBe(true)
  expect(JSON.parse(localStorage.getItem('karo.preferences.v1')).language).toBe('en')
  await select('Language', 'pl'); expect(container.querySelector('h1').textContent).toBe('Szkoła jazdy Karo w Zielonej Górze')
  expect(dayKey('2026-11-20T23:30:00Z')).toBe('2026-11-21')
})
test('language follows system changes, explicit choice persists and storage events sync tabs', async () => {
  await render(<PreferencesControls />)
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE'])
  await act(async () => window.dispatchEvent(new Event('languagechange')))
  expect(document.documentElement.lang).toBe('en')
  await select('Language', 'pl')
  await act(async () => window.dispatchEvent(new Event('languagechange')))
  expect(document.documentElement.lang).toBe('pl')
  localStorage.setItem('karo.preferences.v1', JSON.stringify({ theme: 'dark', language: 'en' }))
  await act(async () => window.dispatchEvent(new StorageEvent('storage', { key: 'karo.preferences.v1' })))
  expect(document.documentElement.dataset.theme).toBe('dark'); expect(document.documentElement.lang).toBe('en')
})
test('changing preferences preserves an open instructor draft and submits original API field names', async () => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.open = true } })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.open = false } })
  const mutate = vi.fn().mockResolvedValue(false)
  await render(<><PreferencesControls /><InstructorDialog busy={false} mutate={mutate} onClose={() => {}} /></>)
  const firstName = document.querySelector('[name=givenNames]'); firstName.value = 'Kursant'
  await select('Język', 'en')
  expect(document.querySelector('[name=givenNames]')).toBe(firstName); expect(firstName.value).toBe('Kursant')
  expect(document.querySelector('dialog').textContent).toContain('Personal details')
  document.querySelector('[name=familyNames]').value = 'Testowy'
  document.querySelector('[name=email]').value = 'test@example.test'
  await act(async () => document.querySelector('dialog form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate.mock.calls[0][1]).toMatchObject({ givenNames: 'Kursant', familyNames: 'Testowy', email: 'test@example.test' })
})
test('known API messages translate without altering unknown free-form content', async () => {
  await act(async () => setPreference('language', 'en'))
  expect(t('Nieprawidłowy kod.')).toBe('Invalid code.')
  expect(t('Dowolna notatka kursanta')).toBe('Dowolna notatka kursanta')
  await act(async () => setPreference('language', 'pl'))
  expect(t('Invalid code.')).toBe('Nieprawidłowy kod.')
})
