import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ReasonDetails from './ReasonDetails'
import { ArrowLeft, ArrowRight, Check, Info, Pencil, Plus, Trash2, Users, Wrench, X } from 'lucide-react'
import { locale, t, usePreferences } from './preferences'
import { dateLabel, timeLabel } from './slots'
import InstructorManager from './InstructorManager'
import SchoolContact from './SchoolContact'
import ResourceTable from './ResourceTable'
import ResourceActions from './ResourceActions'
import usePhoneLayout from './usePhoneLayout'
import { searchLocations } from './location-search'

const vehicleDates = [
  ['inspectionDue', 'Przegląd ważny do'],
  ['insuranceDue', 'Ubezpieczenie ważne do'],
  ['servicePlannedOn', 'Planowany serwis'],
]
function VehicleInstructorsDialog({ item, onClose }) {
  const dialog = useRef(null), id = useId()
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal()
    return () => { element.close(); previous?.focus() }
  }, [])

  return createPortal(<dialog ref={dialog} className="p-resource-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="p-dialog-heading">
      <h2 id={id}>{t('Przypisani instruktorzy')} · {item.name}</h2>
      <button type="button" className="p-icon" aria-label={t('Zamknij okno')} onClick={onClose}><X size={18} /></button>
    </div>
    <div className="r-assigned-list">{item.assignments?.length ? <ul>{item.assignments.map(assignment => <li key={assignment.instructorId}>
      {assignment.instructor.user.name}{!assignment.instructor.user.active && <small>{' ' + t('· konto nieaktywne')}</small>}
    </li>)}</ul> : <p>{t('Brak przypisanych instruktorów.')}</p>}</div>
    <div className="p-resource-actions"><button type="button" className="p-secondary" onClick={onClose}>{t('Zamknij')}</button></div>
  </dialog>, document.body)
}
function VehicleInfoDialog({ item, onClose }) {
  usePreferences()

  const dialog = useRef(null)
  const id = useId()
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal()
    return () => { element.close(); previous?.focus() }
  }, [])
  return createPortal(<dialog ref={dialog} className="p-resource-dialog" aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{t("INFORMACJE O POJEŹDZIE")}</span><h2 id={id}>{item.name}</h2></div><button className="p-icon" type="button" aria-label={t("Zamknij informacje o pojeździe")} onClick={onClose}><X size={18} /></button></div>
    <dl className="p-instructor-info"><div><dt>{t("Nazwa pojazdu")}</dt><dd>{item.name}</dd></div><div><dt>{t("Numer rejestracyjny")}</dt><dd>{item.plate}</dd></div>{vehicleDates.map(([name, label]) => <div key={name}><dt>{t(label)}</dt><dd>{item[name] ? dateLabel(item[name]) : t("Nie ustawiono")}</dd></div>)}</dl>
    <div className="p-resource-actions"><button className="p-secondary" type="button" onClick={onClose}>{t("Zamknij")}</button></div>
  </dialog>, document.body)
}
function VehicleDateFields({ item = {} }) {
  usePreferences()

  return <div className="p-vehicle-dates-form">{vehicleDates.map(([name, label]) => <label key={name}>{t(label)}<input type="date" name={name} defaultValue={item[name] || ''} /></label>)}</div>
}
function resourceForm(form, vehicle) {
  const body = Object.fromEntries(new FormData(form))
  if (vehicle) for (const [name] of vehicleDates) body[name] = body[name] || null
  return body
}
const vehicleColumns = ['Pojazd', 'Numer rejestracyjny', 'Status', 'Akcje']
const locationColumns = ['Miejsce rozpoczęcia', 'Adres', 'Akcje']

export function ResourceRow({ item, type, busy, mutate, faults = [], inTable = false }) {
  usePreferences()
  const phone = usePhoneLayout()
  const [dialog, setDialog] = useState(null)
  const close = () => setDialog(null)
  const vehicle = type === 'vehicles'
  const openFaults = faults.filter(fault => !fault.closedAt && (!fault.end || Date.parse(fault.end) > Date.now()))
  const faultNow = openFaults.some(fault => Date.parse(fault.start) <= Date.now())
  const status = <span className={'p-badge ' + (faultNow ? 'rejected' : openFaults.length ? 'pending' : 'approved')}>
    {t(faultNow ? 'Awaria' : openFaults.length ? 'Zaplanowana niedostępność' : 'Dostępny')}
  </span>
  function remove() {
    if (window.confirm(t('Usunąć ') + item.name + t(' z dostępnych zasobów? Historia jazd zostanie zachowana.'))) mutate('/' + type + '/' + item.id, null, t('Zasób został zarchiwizowany.'), 'DELETE')
  }
  const details = [
    { label: 'Przypisani instruktorzy', icon: Users, onClick: () => setDialog('instructors') },
    { label: 'Informacje o pojeździe', icon: Info, onClick: () => setDialog('info') },
  ]
  const actions = [
    ...(vehicle && phone ? details : []),
    ...(vehicle ? [{ label: 'Zgłoś awarię', icon: Wrench, disabled: busy, className: openFaults.length ? 'p-has-fault' : '', onClick: () => setDialog('fault') }] : []),
    { label: 'Edytuj', icon: Pencil, disabled: busy, onClick: () => setDialog('edit') },
    { label: 'Usuń', icon: Trash2, disabled: busy, className: 'p-danger', onClick: remove },
  ]

  const row = <tr>
    <th scope="row">
      <div className="p-resource-name">
        <strong>{item.name}</strong>
        {vehicle && !phone && <ResourceActions name={item.name} actions={details} />}
      </div>
      {phone && <div className="r-summary">
        <span>{vehicle ? item.plate : item.address}</span>
        {vehicle && <div>{status}</div>}
      </div>}
    </th>
    {!phone && <>
      <td className={vehicle ? 'r-contact' : 'r-address'}>{vehicle ? item.plate : item.address}</td>
      {vehicle && <td>{status}</td>}
    </>}
    <td><ResourceActions name={item.name} actions={actions} phone={phone} /></td>
  </tr>
  return <>
    {inTable ? row : <ResourceTable title={vehicle ? 'Pojazdy' : 'Miejsca rozpoczęcia'} columns={vehicle ? vehicleColumns : locationColumns} count={1}>{row}</ResourceTable>}
    {dialog === 'edit' && <ResourceCreateDialog type={type} item={item} busy={busy} mutate={mutate} onClose={close} />}
    {dialog === 'fault' && <VehicleFaultDialog item={item} faults={faults} busy={busy} mutate={mutate} onClose={close} />}
    {dialog === 'info' && <VehicleInfoDialog item={item} onClose={close} />}
    {dialog === 'instructors' && <VehicleInstructorsDialog item={item} onClose={close} />}
  </>
}

function VehicleFaultDialog({ item, faults, busy, mutate, onClose }) {
  usePreferences()

  const dialog = useRef(null)
  const [error, setError] = useState('')
  const id = useId()
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal()
    return () => { element.close(); previous?.focus() }
  }, [])
  return createPortal(<dialog ref={dialog} className="p-resource-dialog" aria-labelledby={id} onCancel={e => { e.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{item.name} · {item.plate}</span><h2 id={id}>{t("Awarie pojazdu")}</h2></div><button type="button" className="p-icon" aria-label={t("Zamknij awarie pojazdu")} disabled={busy} onClick={onClose}><X size={18} /></button></div>
    {error && <div className="p-alert error" role="alert">{t(error)}</div>}
    {faults.map(f => <div className="p-fault" key={f.id}><span className={'p-badge ' + (Date.parse(f.start) <= Date.now() ? 'fault' : 'pending')}>{Date.parse(f.start) <= Date.now() ? t("Awaria") : t("Zaplanowana niedostępność")}</span><p>{dateLabel(f.start)}, {timeLabel(f.start)} → {f.end ? dateLabel(f.end) + ', ' + timeLabel(f.end) : t("do odwołania")}</p><ReasonDetails text={f.comment} label="Komentarz" /><button type="button" className="p-secondary" disabled={busy} onClick={() => { if (window.confirm(t("Zamknąć zgłoszenie i zwolnić pojazd z tej blokady?"))) mutate('/vehicles/' + item.id + '/faults/' + f.id + '/close', null, t("Zgłoszenie awarii zostało zamknięte."), 'POST', setError) }}>{t("Zamknij zgłoszenie")}</button></div>)}
    <VehicleFaultForm vehicleId={item.id} busy={busy} mutate={mutate} onClose={onClose} />
  </dialog>, document.body)
}

export function VehicleFaultForm({ vehicleId, busy, mutate, onClose }) {
  usePreferences()

  const [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault(); setError('')
    const f = new FormData(e.currentTarget)
    const start = new Date(f.get('start')), end = f.get('end') ? new Date(f.get('end')) : null
    if (!Number.isFinite(start.getTime()) || (end && (!Number.isFinite(end.getTime()) || end <= start))) {
      setError(t("Koniec awarii musi przypadać po jej rozpoczęciu.")); return
    }
    if (await mutate('/vehicles/' + vehicleId + '/faults', { start: start.toISOString(), ...(end ? { end: end.toISOString() } : {}), comment: f.get('comment').trim() }, t("Awaria została zapisana. Sprawdź konflikty z istniejącymi jazdami."), 'POST', setError)) onClose()
    else setError(current => current || t("Nie udało się zapisać awarii. Sprawdź dane i spróbuj ponownie."))
  }
  return <form className="p-form p-fault-form" onSubmit={submit}>
    <strong>{t("Zgłoś awarię pojazdu")}</strong>
    <label>{t("Początek awarii (czas komputera)")}<input type="datetime-local" name="start" required /></label>
    <label>{t("Przewidywany koniec (opcjonalnie)")}<input type="datetime-local" name="end" /></label>
    <label>{t("Komentarz (opcjonalny)")}<input name="comment" maxLength={1000} placeholder={t("Opisz usterkę lub przyczynę niedostępności")} /></label>
    <small>{t("Bez daty końcowej pojazd będzie zablokowany do zamknięcia zgłoszenia.")}</small>
    {error && <div className="p-alert error" role="alert">{t(error)}</div>}
    <div className="p-resource-actions"><button className="p-primary" disabled={busy}>{t("Zapisz awarię")}</button><button className="p-secondary" type="button" disabled={busy} onClick={onClose}>{t("Anuluj")}</button></div>
  </form>
}

export function ResourceCreateDialog({ type, item, busy, mutate, onClose }) {
  usePreferences()

  const dialog = useRef(null)
  const [error, setError] = useState('')
  const vehicle = type === 'vehicles'
  const editing = !!item
  useEffect(() => {
    const element = dialog.current
    const previous = document.activeElement
    element.showModal()
    return () => { element.close(); previous?.focus() }
  }, [])
  async function submit(e) {
    e.preventDefault(); setError('')
    const body = resourceForm(e.currentTarget, vehicle)
    const ok = await mutate('/' + type + (editing ? '/' + item.id : ''), body, editing ? t("Zmiany zostały zapisane.") : vehicle ? t("Pojazd został dodany.") : t("Miejsce zostało dodane."), editing ? 'PATCH' : 'POST', setError)
    if (ok) onClose()
    else setError(current => current || t("Nie udało się zapisać zasobu. Sprawdź dane i spróbuj ponownie."))
  }
  return createPortal(<dialog ref={dialog} className="p-resource-dialog" aria-labelledby="resource-dialog-title" onCancel={e => { e.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{t("ZASOBY SZKOŁY")}</span><h2 id="resource-dialog-title">{editing ? vehicle ? t("Edytuj pojazd") : t("Edytuj miejsce rozpoczęcia") : vehicle ? t("Dodaj pojazd") : t("Dodaj miejsce rozpoczęcia")}</h2></div><button className="p-icon" type="button" disabled={busy} onClick={onClose} aria-label={t("Zamknij okno")}><X size={18} /></button></div>
    <form className="p-form" onSubmit={submit}>
      <label>{vehicle ? t("Nazwa pojazdu") : t("Nazwa miejsca")}<input name="name" defaultValue={item?.name || ''} minLength={2} maxLength={vehicle ? 80 : 100} required autoFocus placeholder={vehicle ? t("np. Toyota Yaris") : t("np. Parking przy dworcu")} /></label>
      <label>{vehicle ? t("Numer rejestracyjny") : t("Adres")}<input name={vehicle ? 'plate' : 'address'} defaultValue={(vehicle ? item?.plate : item?.address) || ''} minLength={vehicle ? 2 : 3} maxLength={vehicle ? 20 : 300} required /></label>
      {vehicle && <VehicleDateFields item={item} />}
      {error && <div className="p-alert error" role="alert">{t(error)}</div>}
      <div className="p-resource-actions"><button className="p-secondary" type="button" disabled={busy} onClick={onClose}>{t("Anuluj")}</button><button className="p-primary" type="submit" disabled={busy}>{editing ? <Check size={17} /> : <Plus size={17} />}{busy ? t("Zapisywanie…") : editing ? t("Zapisz zmiany") : vehicle ? t("Dodaj pojazd") : t("Dodaj miejsce")}</button></div>
    </form>
  </dialog>, document.body)
}

const locationPageSize = 25

function StartingLocations({ locations, busy, mutate, onBack }) {
  const [query, setQuery] = useState('')
  const [requestedPage, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const results = searchLocations(locations, query, locale())
  const pages = Math.max(1, Math.ceil(results.length / locationPageSize))
  const page = Math.min(requestedPage, pages)
  const start = (page - 1) * locationPageSize
  const rows = results.slice(start, start + locationPageSize)

  useEffect(() => {
    if (requestedPage > pages) setPage(pages)
  }, [requestedPage, pages])

  return <section className="p-card">
    <button className="p-link r-locations-back" type="button" onClick={onBack}><ArrowLeft size={17} />{t('Wróć do zasobów')}</button>
    <div className="p-section-title">
      <h2>{t('Miejsca rozpoczęcia')}</h2>
      <button className="p-icon" type="button" aria-label={t('Dodaj miejsce')} title={t('Dodaj miejsce')} disabled={busy} onClick={() => setCreating(true)}><Plus size={18} /></button>
    </div>
    <div className="p-form r-location-search">
      <label>{t('Szukaj po nazwie lub adresie')}
        <input type="search" value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} />
      </label>
    </div>
    <ResourceTable title="Miejsca rozpoczęcia" columns={locationColumns} count={rows.length}
      emptyText={locations.length ? 'Nie znaleziono miejsc rozpoczęcia.' : 'Brak miejsc rozpoczęcia. Dodaj miejsce przyciskiem +.'}>
      {rows.map(item => <ResourceRow key={item.id} inTable item={item} type="locations" busy={busy} mutate={mutate} />)}
    </ResourceTable>
    {results.length > 0 && <nav className="p-student-pagination r-location-pages" aria-label={t('Strony miejsc rozpoczęcia')}>
      <span role="status">{start + 1}–{start + rows.length} {t('z')} {results.length}</span>
      <div className="p-student-page-buttons">
        <button type="button" className="p-icon" aria-label={t('Poprzednia strona')} disabled={page === 1} onClick={() => setPage(page - 1)}><ArrowLeft size={17} /></button>
        <span>{t('Strona')} {page} {t('z')} {pages}</span>
        <button type="button" className="p-icon" aria-label={t('Następna strona')} disabled={page === pages} onClick={() => setPage(page + 1)}><ArrowRight size={17} /></button>
      </div>
    </nav>}
    {creating && <ResourceCreateDialog type="locations" busy={busy} mutate={mutate} onClose={() => setCreating(false)} />}
  </section>
}

export default function Resources({ data, busy, mutate }) {
  usePreferences()

  const [creating, setCreating] = useState(null)
  const [showLocations, setShowLocations] = useState(false)
  if (showLocations) return <div className="p-resource-grid">
    <StartingLocations locations={data.locations} busy={busy} mutate={mutate} onBack={() => setShowLocations(false)} />
  </div>
  return <div className="p-resource-grid">
    <InstructorManager busy={busy} mutate={mutate} refreshKey={data} permissions={data.user.permissions} currentUserId={data.user.id} vehicles={data.vehicles} />
    <section className="p-card"><div className="p-section-title"><h2>{t("Pojazdy")}</h2><button className="p-icon" type="button" aria-label={t("Dodaj pojazd")} title={t("Dodaj pojazd")} disabled={busy} onClick={() => setCreating('vehicles')}><Plus size={18} aria-hidden="true" /></button></div><ResourceTable title="Pojazdy" columns={vehicleColumns} count={data.vehicles.length} emptyText="Brak pojazdów. Dodaj pojazd przyciskiem +.">{data.vehicles.map(v => <ResourceRow inTable key={v.id} item={v} faults={(data.faults || []).filter(f => f.vehicleId === v.id)} type="vehicles" busy={busy} mutate={mutate} />)}</ResourceTable></section>
    <section className="p-card">
      <div className="p-section-title r-location-entry">
        <h2>{t('Miejsca rozpoczęcia')}</h2>
        <button type="button" className="p-secondary" onClick={() => setShowLocations(true)}>{t('Otwórz listę miejsc')}<ArrowRight size={17} /></button>
      </div>
    </section>
    <SchoolContact busy={busy} mutate={mutate} refreshKey={data} />
    {creating && <ResourceCreateDialog type={creating} busy={busy} mutate={mutate} onClose={() => setCreating(null)} />}
  </div>
}
