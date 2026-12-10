// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import LearningPath from '../src/LearningPath'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

test('course navigation follows the scroll position for buttons, keyboard and gestures', async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)

  try {
    await act(async () => root.render(<LearningPath />))
    const track = container.querySelector('.carousel-track')
    const previous = container.querySelector('[aria-label="Poprzedni etap"]')
    const next = container.querySelector('[aria-label="Następny etap"]')
    const dots = [...container.querySelectorAll('.carousel-dot')]
    const position = container.querySelector('.carousel-position')

    Object.defineProperty(track, 'clientWidth', { value: 320 })
    track.scrollTo = vi.fn(({ left }) => {
      track.scrollLeft = left
      track.dispatchEvent(new Event('scroll'))
    })

    expect(track.querySelectorAll('h3')).toHaveLength(4)
    expect(previous.getAttribute('aria-disabled')).toBe('true')
    await act(async () => previous.click())
    expect(track.scrollTo).not.toHaveBeenCalled()

    await act(async () => next.click())
    expect(position.textContent).toBe('Etap 2 z 4')
    expect(dots[1].getAttribute('aria-current')).toBe('step')

    await act(async () => track.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })))
    expect(next.getAttribute('aria-disabled')).toBe('true')
    expect(position.textContent).toBe('Etap 4 z 4')

    await act(async () => {
      track.scrollLeft = 640
      track.dispatchEvent(new Event('scroll'))
    })
    expect(dots[2].getAttribute('aria-current')).toBe('step')
    expect(next.getAttribute('aria-disabled')).toBe('false')

    await act(async () => dots[0].click())
    expect(position.textContent).toBe('Etap 1 z 4')
    expect(previous.getAttribute('aria-disabled')).toBe('true')
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})
