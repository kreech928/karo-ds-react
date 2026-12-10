import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { t } from './preferences'
import './carousel.css'

export default function Carousel({ items, labels, current = 'true', renderSlide }) {
  const viewport = useRef(null)
  const [active, setActive] = useState(0)
  const last = items.length - 1

  function goTo(index) {
    if (index < 0 || index > last) return
    const track = viewport.current
    track.scrollTo({ left: index * track.clientWidth })
  }

  function onScroll({ currentTarget: track }) {
    if (!track.clientWidth) return
    const index = Math.round(track.scrollLeft / track.clientWidth)
    setActive(Math.min(last, Math.max(0, index)))
  }

  function onKeyDown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const destinations = { ArrowLeft: active - 1, ArrowRight: active + 1, Home: 0, End: last }
    if (!Object.hasOwn(destinations, event.key)) return
    event.preventDefault()
    goTo(destinations[event.key])
  }

  return (
    <>
      <div className="carousel-track" ref={viewport} tabIndex={0} role="group" aria-label={t(labels.track)} onScroll={onScroll} onKeyDown={onKeyDown}>
        {items.map(renderSlide)}
      </div>
      <div className="carousel-controls">
        <button type="button" className="carousel-arrow" aria-label={t(labels.previous)} aria-disabled={active === 0} onClick={() => goTo(active - 1)}><ArrowLeft size={20} aria-hidden="true" /></button>
        <div className="carousel-pagination">
          <div className="carousel-dots">
            {items.map(({ title }, index) => (
              <button type="button" className="carousel-dot" key={title}
                aria-label={t(labels.item, { step: index + 1, title: t(title) })}
                aria-current={index === active ? current : undefined}
                onClick={() => goTo(index)} />
            ))}
          </div>
          <span className="carousel-position" aria-live="polite" aria-atomic="true">
            {t(labels.position, { step: active + 1, total: items.length })}
          </span>
        </div>
        <button type="button" className="carousel-arrow" aria-label={t(labels.next)} aria-disabled={active === last} onClick={() => goTo(active + 1)}><ArrowRight size={20} aria-hidden="true" /></button>
      </div>
    </>
  )
}
