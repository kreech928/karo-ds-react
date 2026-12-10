// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import PhotoGallery from '../src/PhotoGallery'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

test('photo navigation follows the scroll position for buttons, keyboard and gestures', async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)

  try {
    await act(async () => root.render(<PhotoGallery />))
    const track = container.querySelector('.carousel-track')
    const previous = container.querySelector('[aria-label="Poprzedni slajd"]')
    const next = container.querySelector('[aria-label="Następny slajd"]')
    const dots = [...container.querySelectorAll('.carousel-dot')]
    const position = container.querySelector('.carousel-position')

    Object.defineProperty(track, 'clientWidth', { value: 320 })
    track.scrollTo = vi.fn(({ left }) => {
      track.scrollLeft = left
      track.dispatchEvent(new Event('scroll'))
    })

    expect(track.querySelectorAll('img')).toHaveLength(3)
    expect(previous.getAttribute('aria-disabled')).toBe('true')
    await act(async () => previous.click())
    expect(track.scrollTo).not.toHaveBeenCalled()

    await act(async () => next.click())
    expect(position.textContent).toBe('Slajd 2 z 3')
    expect(dots[1].getAttribute('aria-current')).toBe('true')

    await act(async () => track.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })))
    expect(next.getAttribute('aria-disabled')).toBe('true')
    expect(position.textContent).toBe('Slajd 3 z 3')

    await act(async () => {
      track.scrollLeft = 320
      track.dispatchEvent(new Event('scroll'))
    })
    expect(dots[1].getAttribute('aria-current')).toBe('true')
    expect(next.getAttribute('aria-disabled')).toBe('false')

    await act(async () => dots[0].click())
    expect(position.textContent).toBe('Slajd 1 z 3')
    expect(previous.getAttribute('aria-disabled')).toBe('true')
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})
