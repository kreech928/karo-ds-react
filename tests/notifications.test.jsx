// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import NotificationBell from '../src/NotificationBell'
import { setPreference } from '../src/preferences'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, container, fetch, items, unread
beforeEach(() => {
  vi.useFakeTimers(); setPreference('language', 'pl')
  items = [{ id: 'notice', title: 'Rezerwacja jazdy odrzucona', message: 'Test Student · 28.11.2026 10:00–12:00', destination: 'history', readAt: null, createdAt: '2026-11-27T10:00:00Z' }]; unread = 1
  fetch = vi.fn(async (url, options = {}) => {
    if (options.method === 'POST') { unread = 0; items = items.map(item => ({ ...item, readAt: '2026-11-27T12:00:00Z' })) }
    return { ok: true, json: async () => options.method === 'POST' ? { ok: true } : { items, unread, page: 1, pages: 1 } }
  })
  vi.stubGlobal('fetch', fetch)
  container = document.createElement('div'); document.body.append(container); root = createRoot(container)
})
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); vi.useRealTimers() })

test('bell counts unread notices, opens without marking read and navigates after reading an item', async () => {
  const navigate = vi.fn()
  await act(async () => root.render(<NotificationBell userId="student" revision={0} onNavigate={navigate} />))
  expect(container.querySelector('.n-count').textContent).toBe('1')
  await act(async () => container.querySelector('button').click())
  expect(document.querySelector('.n-item').textContent).toContain('Rezerwacja jazdy odrzucona')
  expect(fetch.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
  await act(async () => document.querySelector('.n-item').click())
  expect(fetch).toHaveBeenCalledWith('/api/notifications/notice/read', expect.objectContaining({ method: 'POST' }))
  expect(navigate).toHaveBeenCalledWith('history')
  expect(document.querySelector('.n-panel')).toBeNull()
  expect(container.querySelector('.n-count')).toBeNull()
})
test('mark all persists read state, polls periodically and closes on Escape', async () => {
  await act(async () => root.render(<NotificationBell userId="teacher" revision={0} onNavigate={() => {}} />))
  await act(async () => container.querySelector('button').click())
  await act(async () => document.querySelector('.n-read-all').click())
  expect(fetch).toHaveBeenCalledWith('/api/notifications/read-all', expect.objectContaining({ method: 'POST' }))
  expect(container.querySelector('.n-count')).toBeNull()
  const calls = fetch.mock.calls.length
  await act(async () => vi.advanceTimersByTimeAsync(30000))
  expect(fetch.mock.calls.length).toBeGreaterThan(calls)
  await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  expect(document.querySelector('.n-panel')).toBeNull()
})
