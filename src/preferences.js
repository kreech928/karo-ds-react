import { useSyncExternalStore } from 'react'
import english from './translations/en.json'
import { siteDescription, siteTitle } from './site-copy'

const key = 'karo.preferences.v1'
const polish = Object.fromEntries(Object.entries(english).map(([pl, en]) => [en, pl]))
const listeners = new Set()
let saved = readSaved()
let initialized = false
function readSaved() {
  try { return JSON.parse(localStorage.getItem(key) || '{}') || {} } catch { return {} }
}
export function systemLanguage(languages = navigator.languages?.length ? navigator.languages : [navigator.language]) {
  return languages[0]?.toLowerCase().split(/[-_]/)[0] === 'pl' ? 'pl' : 'en'
}
const themeChoice = () => initialized && ['light', 'dark'].includes(saved.theme) ? saved.theme : 'system'
const languageChoice = () => initialized && ['pl', 'en', 'system'].includes(saved.language) ? saved.language : 'pl'
export const language = () => languageChoice() === 'system' ? systemLanguage() : languageChoice()
export const locale = () => language() === 'pl' ? 'pl-PL' : 'en-GB'
const theme = () => themeChoice() === 'system' ? (initialized && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : themeChoice()
const snapshot = () => [theme(), language(), themeChoice(), languageChoice()].join(':')
function apply() {
  document.documentElement.dataset.theme = theme()
  document.documentElement.lang = language()
  document.documentElement.style.colorScheme = theme()
  document.title = t(siteTitle)
  const description = document.querySelector('meta[name="description"]')
  if (description) description.content = t(siteDescription)
  for (const notify of listeners) notify()
}
export function setPreference(name, value) {
  const allowed = name === 'theme' ? ['system', 'light', 'dark'] : name === 'language' ? ['system', 'pl', 'en'] : []
  if (!allowed.includes(value)) return
  initialized = true
  saved = { ...saved, [name]: value }
  try { localStorage.setItem(key, JSON.stringify(saved)) } catch { /* Keep in-memory preferences if storage is unavailable. */ }
  apply()
}
export function initializePreferences() {
  initialized = true
  apply()
  const media = window.matchMedia?.('(prefers-color-scheme: dark)')
  const sync = () => apply()
  const storage = event => { if (event.key === key || event.key === null) { saved = readSaved(); apply() } }
  media?.addEventListener('change', sync)
  window.addEventListener('languagechange', sync)
  window.addEventListener('storage', storage)
  return () => { media?.removeEventListener('change', sync); window.removeEventListener('languagechange', sync); window.removeEventListener('storage', storage) }
}
export function usePreferences() {
  const [theme, language, themeChoice, languageChoice] = useSyncExternalStore(callback => { listeners.add(callback); return () => listeners.delete(callback) }, snapshot, () => 'light:pl:system:pl').split(':')
  return { theme, language, themeChoice, languageChoice }
}
export function t(value, params = {}) {
  if (typeof value !== 'string') return value
  const canonical = Object.hasOwn(english, value) ? value : (polish[value] ?? value)
  const translated = language() === 'en' ? (english[canonical] ?? canonical) : canonical
  return translated.replace(/\{(\w+)\}/g, (match, name) => params[name] ?? match)
}
