import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, MapPin, X } from 'lucide-react'
import { locale, t } from './preferences'
import { searchLocations } from './location-search'
import './starting-location.css'

const pageSize = 30

export default function StartingLocationPicker({ locations, selected, preferredId, disabled, onSelect, onRemember }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(pageSize)
  const dialog = useRef(null), id = useId()
  useEffect(() => {
    if (!open) return
    const element = dialog.current, previous = document.activeElement
    element.showModal()
    return () => { element.close(); previous?.focus() }
  }, [open])

  function show() {
    setQuery('')
    setLimit(pageSize)
    setOpen(true)
  }

  const results = open ? searchLocations(locations, query, locale()) : []

  return <div className="p-starting-location">
    <span id={id + '-label'}>{t('Miejsce rozpoczęcia')}</span>
    <button id={id + '-choice'} type="button" className="p-secondary" aria-haspopup="dialog"
      aria-labelledby={id + '-label ' + id + '-choice'} disabled={disabled} onClick={show}>
      <MapPin size={16} aria-hidden="true" />
      <span>{selected ? <>{selected.name}<small>{selected.address}</small></> : t('Wybierz miejsce')}</span>
    </button>
    {selected && (selected.id === preferredId
      ? <small>{t('Domyślne miejsce rozpoczęcia')}</small>
      : onRemember && <button type="button" className="p-link" disabled={disabled} onClick={() => onRemember(selected.id)}>{t('Zapisz jako domyślne miejsce')}</button>)}
    {open && createPortal(<dialog className="p-resource-dialog p-location-dialog" ref={dialog} aria-labelledby={id + '-title'}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); setOpen(false) }}>
      <div className="p-dialog-heading">
        <h2 id={id + '-title'}>{t('Wybierz miejsce rozpoczęcia')}</h2>
        <button type="button" className="p-icon" aria-label={t('Zamknij okno')} onClick={() => setOpen(false)}><X size={18} /></button>
      </div>
      <div className="p-form">
        <label>{t('Szukaj po nazwie lub adresie')}
          <input type="search" autoFocus value={query} onChange={event => { setQuery(event.target.value); setLimit(pageSize) }} />
        </label>
      </div>
      {results.length === 0 && <p role="status">{t('Nie znaleziono miejsc rozpoczęcia.')}</p>}
      <ul className="p-location-results">{results.slice(0, limit).map(location => <li key={location.id}>
        <button type="button" className="p-secondary" aria-pressed={selected?.id === location.id} disabled={disabled}
          onClick={() => { onSelect(location.id); setOpen(false) }}>
          <span><strong>{location.name}</strong><small>{location.address}</small></span>
          {selected?.id === location.id && <Check size={18} aria-hidden="true" />}
        </button>
      </li>)}</ul>
      {results.length > limit && <button type="button" className="p-secondary" onClick={() => setLimit(count => count + pageSize)}>{t('Pokaż więcej miejsc')}</button>}
    </dialog>, document.body)}
  </div>
}
