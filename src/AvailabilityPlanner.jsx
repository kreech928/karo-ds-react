import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, CalendarDays, Check, ChevronLeft, ChevronRight, Info, Pencil, Plus, Trash2, X } from 'lucide-react'
import { api } from './api'
import { t, locale, usePreferences } from './preferences'
import { dateLabel, dayKey, timeLabel } from './slots'
import { planningMonths, toggleDates } from './availabilityCalendar'
import './availability.css'
import BookingStaffActions from './BookingStaffActions'

const actionNames = { CREATE: 'Dodanie dyspozycyjności', UPDATE: 'Zmiana dyspozycyjności', DELETE: 'Usunięcie dyspozycyjności' }
const stateNames = { PENDING: 'Oczekuje na potwierdzenie', APPROVED: 'Zatwierdzona', REJECTED: 'Odrzucona', CANCELLED: 'Wycofana' }
const shortDate = date => new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'))
function bookingsForDay(bookings, date, startTime, endTime) {
  return bookings.filter(booking => {
    const startDay = dayKey(booking.start), endDay = dayKey(booking.end)
    return startDay <= date && endDay >= date && (startDay < date || timeLabel(booking.start) < endTime) && (endDay > date || timeLabel(booking.end) > startTime)
  })
}

function BookingHoursTable({ bookings, highlightedId, permissions = {}, busy, mutate }) {
  usePreferences()
  return <div className="a-bookings-content"><h3>{t('Zarezerwowane godziny')}</h3><table className="a-bookings-table"><thead><tr><th scope="col">{t('Godziny od–do')}</th><th scope="col">{t('Kursant')}</th><th scope="col">{t('Dane kontaktowe')}</th><th scope="col">{t('Akcje')}</th></tr></thead><tbody>{bookings.map(booking => {
    const actionsBelow = permissions.calendar && booking.status === 'PENDING'
    const actions = <BookingStaffActions booking={booking} canCalendar={permissions.calendar} canSettle={permissions.settlement} busy={busy} mutate={mutate} compact />
    return <Fragment key={booking.id}><tr data-booking-selected={booking.id === highlightedId}>
    <td><strong>{timeLabel(booking.start)}–{timeLabel(booking.end)}</strong><span className={'p-badge ' + booking.status.toLowerCase()}>{t(booking.status === 'PENDING' ? 'Oczekuje na potwierdzenie' : 'Potwierdzona')}</span></td>
    <td>{booking.student.user.name}</td><td><div className="a-booking-contact">{booking.student.phone ? <a href={'tel:' + booking.student.phone.replace(/[^\d+]/g, '')}>{booking.student.phone}</a> : <span className="p-table-muted">{t('Brak numeru telefonu')}</span>}{booking.student.user.email && <a href={'mailto:' + booking.student.user.email}>{booking.student.user.email}</a>}</div></td>
    <td>{!actionsBelow && actions}</td>
  </tr>{actionsBelow && <tr><td colSpan={4}>{actions}</td></tr>}</Fragment>
  })}</tbody></table></div>
}

function DateSummary({ dates, startTime, endTime, open = false }) {
  usePreferences()
  return <details className="a-dates" open={open}><summary>{dates.length} {t(dates.length === 1 ? 'dzień' : 'dni')} · {shortDate(dates[0])}{dates.length > 1 && <> – {shortDate(dates.at(-1))}</>} · <strong>{startTime}–{endTime}</strong></summary><ul>{dates.map(date => <li key={date}><span>{dateLabel(date + 'T12:00:00Z')}</span><strong>{startTime}–{endTime}</strong></li>)}</ul></details>
}

export function AvailabilityDialog({ dates: initialDates, plan, removing, busy, mutate, instructorId, onClose, onSaved }) {
  usePreferences()
  const dialog = useRef(null), id = useId()
  const [dates, setDates] = useState(initialDates)
  const [dateOptions, setDateOptions] = useState(initialDates), [extraDate, setExtraDate] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    const previous = document.activeElement, element = dialog.current
    element.showModal()
    return () => { element.close(); previous?.focus() }
  }, [])
  async function submit(event) {
    event.preventDefault(); setError('')
    const form = new FormData(event.currentTarget)
    const body = removing ? { expectedVersion: plan.version } : { dates, startTime: form.get('startTime'), endTime: form.get('endTime'), ...(plan ? { expectedVersion: plan.version } : { instructorId }) }
    if (!removing && (!dates.length || body.endTime <= body.startTime)) { setError(t('Wybierz dni i prawidłowe godziny pracy.')); return }
    const path = removing ? `/availability-plans/${plan.id}/removal` : plan ? `/availability-plans/${plan.id}` : '/availability-plans'
    if (await mutate(path, body, t('Zgłoszenie zostało zapisane. Sprawdź status na liście.'), plan && !removing ? 'PATCH' : 'POST', setError)) { onSaved(); onClose() }
  }
  return createPortal(<dialog className="p-resource-dialog a-dialog" ref={dialog} aria-labelledby={id} onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><h2 id={id}>{t(removing ? 'Zgłoś usunięcie dyspozycyjności' : plan ? 'Edytuj dyspozycyjność' : 'Zgłoś dyspozycyjność')}</h2><button type="button" className="p-icon" disabled={busy} aria-label={t('Zamknij okno')} onClick={onClose}><X size={18} /></button></div>
    <form className="p-form" onSubmit={submit}>
      <p className="p-form-help">{t(removing ? 'Do czasu zatwierdzenia usunięcia dotychczasowe godziny pozostają dostępne do rezerwacji.' : 'Ustaw wspólne godziny pracy dla wybranych dni. Zmiana obowiązuje po zatwierdzeniu przez administratora lub automatyczną akceptację.')}</p>
      {removing ? <DateSummary dates={plan.dates} startTime={plan.startTime} endTime={plan.endTime} /> : <>
        <fieldset className="a-selected-days"><legend>{t('Wybrane dni')} ({dates.length})</legend>{dateOptions.map(date => <label key={date}><input type="checkbox" checked={dates.includes(date)} onChange={() => setDates(current => toggleDates(current, [date]))} disabled={busy} />{dateLabel(date + 'T12:00:00Z')}</label>)}</fieldset>
        {plan && <div className="a-add-day"><label>{t('Dodaj dzień do zgłoszenia')}<input type="date" min={dayKey()} max={planningMonths().at(-1).dates.at(-1)} value={extraDate} disabled={busy} onChange={event => setExtraDate(event.target.value)} /></label><button type="button" className="p-icon" aria-label={t('Dodaj dzień')} disabled={busy || !extraDate || extraDate < dayKey() || extraDate > planningMonths().at(-1).dates.at(-1) || dateOptions.includes(extraDate)} onClick={() => { setDateOptions(current => [...current, extraDate].sort()); setDates(current => [...current, extraDate].sort()); setExtraDate('') }}><Plus size={18} /></button></div>}
        <div className="a-hours"><label>{t('Początek pracy')}<input name="startTime" type="time" min="06:00" max="22:59" defaultValue={plan?.startTime || '08:00'} required disabled={busy} /></label><label>{t('Koniec pracy')}<input name="endTime" type="time" min="06:01" max="23:00" defaultValue={plan?.endTime || '16:00'} required disabled={busy} /></label></div>
      </>}
      {error && <div className="p-alert error" role="alert">{t(error)}</div>}
      <div className="p-resource-actions"><button type="button" className="p-secondary" disabled={busy} onClick={onClose}>{t('Anuluj')}</button><button className="p-primary" disabled={busy || (!removing && !dates.length)}>{t(busy ? 'Zapisywanie…' : removing ? 'Zgłoś usunięcie' : 'Zgłoś dyspozycyjność')}</button></div>
    </form>
  </dialog>, document.body)
}

export function AvailabilitySelectionDialog({ rows, removing, busy, mutate, onClose, onSaved }) {
  usePreferences()
  const dialog = useRef(null), id = useId(), [error, setError] = useState('')
  const hours = row => row.proposedOnly ? row.pending : row.plan
  const commonTime = field => new Set(rows.map(row => hours(row)[field])).size === 1 ? hours(rows[0])[field] : ''
  useEffect(() => { const previous = document.activeElement, element = dialog.current; element.showModal(); return () => { element.close(); previous?.focus() } }, [])
  async function submit(event) {
    event.preventDefault(); setError('')
    const form = new FormData(event.currentTarget), grouped = new Map()
    for (const row of rows) {
      if (!grouped.has(row.plan.id)) grouped.set(row.plan.id, { ...(row.legacy ? { availabilityId: row.legacy.id, expectedStatus: row.legacy.status } : { planId: row.plan.id }), expectedVersion: row.plan.version, ...(row.pending ? { expectedPendingId: row.pending.id } : {}), dates: [] })
      grouped.get(row.plan.id).dates.push(row.date)
    }
    const body = { items: [...grouped.values()], ...(!removing ? { startTime: form.get('startTime'), endTime: form.get('endTime') } : {}) }
    if (!removing && (!body.startTime || !body.endTime || body.endTime <= body.startTime)) { setError(t('Wybierz dni i prawidłowe godziny pracy.')); return }
    if (await mutate('/availability-plans/selected/' + (removing ? 'removal' : 'edit'), body, t('Zmiany zaznaczonych dni zostały zgłoszone.'), 'POST', setError)) { onSaved(); onClose() }
  }
  return createPortal(<dialog ref={dialog} className="p-resource-dialog a-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><h2 id={id}>{t(removing ? 'Usuń zaznaczone dni' : 'Edytuj zaznaczone dni')}</h2><button className="p-icon" type="button" disabled={busy} aria-label={t('Zamknij okno')} onClick={onClose}><X size={18} /></button></div>
    <form className="p-form" onSubmit={submit}><p className="p-form-help">{t('Zmiana obejmie tylko zaznaczone dni. Pozostały grafik pozostaje bez zmian. Obowiązujące godziny zmienią się po zatwierdzeniu.')}</p>
      <ul className="a-selection-preview">{rows.map(row => <li key={row.key}><span>{dateLabel(row.date + 'T12:00:00Z')}</span><strong>{hours(row).startTime}–{hours(row).endTime}</strong></li>)}</ul>
      {!removing && <div className="a-hours"><label>{t('Początek pracy')}<input name="startTime" type="time" min="06:00" max="22:59" defaultValue={commonTime('startTime')} disabled={busy} required /></label><label>{t('Koniec pracy')}<input name="endTime" type="time" min="06:01" max="23:00" defaultValue={commonTime('endTime')} disabled={busy} required /></label></div>}
      {error && <div className="p-alert error" role="alert">{t(error)}</div>}<div className="p-resource-actions"><button type="button" className="p-secondary" disabled={busy} onClick={onClose}>{t('Anuluj')}</button><button className="p-primary" disabled={busy}>{t(busy ? 'Zapisywanie…' : removing ? 'Zgłoś usunięcie' : 'Zgłoś zmianę godzin')}</button></div>
    </form>
  </dialog>, document.body)
}

export default function AvailabilityPlanner({ data, busy, mutate, onViewChange }) {
  usePreferences()
  const canApprove = data.user.permissions.includes('availability.approve')
  const all = canApprove || data.user.permissions.includes('calendar.all')
  const instructors = all ? data.instructors : data.instructors.filter(item => item.id === data.user.instructor?.id)
  const [instructorId, setInstructorId] = useState(data.user.instructor?.id || instructors[0]?.id || '')
  const [selected, setSelected] = useState([]), [monthIndex, setMonthIndex] = useState(0)
  const [records, setRecords] = useState(null), [error, setError] = useState(''), [loading, setLoading] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [creating, setCreating] = useState(false)
  const [listMonthOffset, setListMonthOffset] = useState(0)
  const [showAllDays, setShowAllDays] = useState(false)
  const [marked, setMarked] = useState([]), [selectionDialog, setSelectionDialog] = useState(null)
  const [expandedId, setExpandedId] = useState(null)
  const [bookingView, setBookingView] = useState(null)
  const detailsId = useId()
  const today = dayKey(), months = planningMonths(), month = months[monthIndex]
  const listMonth = new Date(Date.UTC(months[0].first.getUTCFullYear(), months[0].first.getUTCMonth() + listMonthOffset, 1))
  const listMonthKey = listMonth.toISOString().slice(0, 7)
  const listScroll = useRef(null)
  useEffect(() => { setExpandedId(null); setBookingView(null); setMarked([]); listScroll.current?.scrollTo?.({ top: 0 }) }, [listMonthKey, instructorId, showAllDays])
  const canPropose = data.user.permissions.includes('calendar.all') || (data.user.permissions.includes('calendar.own') && instructorId === data.user.instructor?.id)
  useEffect(() => {
    if (instructorId && !instructors.some(item => item.id === instructorId)) { setInstructorId(instructors[0]?.id || ''); setSelected([]); setDialog(null) }
    else if (!instructorId && instructors.length) setInstructorId(instructors[0].id)
  }, [data, instructorId])
  useEffect(() => {
    let live = true
    setRecords(null); setError('')
    if (!instructorId) { setLoading(false); return }
    setLoading(true)
    api('/availability-plans/' + instructorId + (creating ? '' : '?month=' + listMonthKey)).then(result => { if (live) setRecords(result) }).catch(error => { if (live) setError(error.message) }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [instructorId, data, creating, listMonthKey])
  const disabled = busy || loading || !instructorId
  function changeView(value) {
    setCreating(value); setMarked([]); setBookingView(null); onViewChange?.(value)
    if (!value) { setSelected([]); setMonthIndex(0); setDialog(null) }
  }
  const future = dates => dates.filter(date => date >= today)
  function choose(dates) { setSelected(current => toggleDates(current, future(dates.filter(Boolean)))) }
  const dayPresets = [
    { label: 'Zaznacz dni robocze', days: [1, 2, 3, 4, 5] },
    { label: 'Zaznacz soboty', days: [6] },
    { label: 'Zaznacz niedziele', days: [0] },
  ].map(preset => ({ ...preset, dates: future(month.dates).filter(date => preset.days.includes(new Date(date + 'T12:00:00Z').getUTCDay())) }))
  const weekdayNames = Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat(locale(), { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 5 + index))))
  const legacy = (records?.legacy || data.availability.filter(item => item.instructorId === instructorId && !item.planId)).filter(item => dayKey(item.start).startsWith(listMonthKey))
  const dailyRows = (records?.plans || []).flatMap(plan => {
    const pending = plan.requests.find(request => request.status === 'PENDING')
    return [...new Set([...plan.dates, ...(pending?.dates || [])])].filter(date => date.startsWith(listMonthKey)).map(date => ({ plan, date, key: plan.id + '-' + date, proposedOnly: !plan.dates.includes(date), pending }))
  }).concat(legacy.filter(item => dayKey(item.start) === dayKey(item.end)).map(item => ({
    plan: { id: 'legacy-' + item.id, dates: [dayKey(item.start)], startTime: timeLabel(item.start), endTime: timeLabel(item.end), active: item.status === 'APPROVED', removed: false, version: 0, requests: [] },
    date: dayKey(item.start), key: 'legacy-' + item.id, pending: null, proposedOnly: false, legacy: item,
  }))).filter(row => showAllDays || row.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.plan.startTime.localeCompare(b.plan.startTime) || a.key.localeCompare(b.key))
  const legacyReadonly = legacy.filter(item => dayKey(item.start) !== dayKey(item.end) && (showAllDays || dayKey(item.start) >= today))
  const submittedDate = value => value ? new Intl.DateTimeFormat(locale(), { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Warsaw' }).format(new Date(value)) : '—'
  const selectableRows = dailyRows.filter(row => canPropose && !row.plan.removed && row.date >= today)
  const markedRows = selectableRows.filter(row => marked.includes(row.key))
  const allMarked = selectableRows.length > 0 && selectableRows.every(row => marked.includes(row.key))
  return <section className="p-card a-planner">
    <div className="p-section-title"><div><span className="p-kicker">{t('TWÓJ GRAFIK PRACY')}</span><h2>{t(creating ? 'Nowa dyspozycyjność' : 'Dyspozycyjność instruktora')}</h2></div>{creating ? <button type="button" className="p-secondary" disabled={busy} onClick={() => changeView(false)}><ArrowLeft size={16} />{t('Wróć do terminarza')}</button> : canPropose && <button type="button" className="p-primary" disabled={disabled} aria-label={t('Dodaj dyspozycyjność')} title={t('Dodaj dyspozycyjność')} onClick={() => changeView(true)}><Plus size={18} /></button>}</div>
    {all && <div className="a-settings p-form"><label>{t('Instruktor')}<select value={instructorId} onChange={event => { setInstructorId(event.target.value); setSelected([]); setDialog(null) }} disabled={busy || !instructors.length}>{!instructors.length && <option value="">{t('Brak instruktorów')}</option>}{instructors.map(item => <option key={item.id} value={item.id}>{item.user.name}</option>)}</select></label>
      {records && canApprove && <label className="p-checkbox"><input type="checkbox" checked={Boolean(records.autoApproveAvailability)} disabled={disabled} onChange={event => mutate(`/availability-plans/instructors/${instructorId}/auto-approval`, { enabled: event.target.checked }, t('Ustawienie automatycznej akceptacji zostało zapisane.'), 'PATCH', setError)} />{t('Automatycznie zatwierdzaj zgłoszenia, zmiany i usunięcia')}</label>}
    </div>}
    {creating && <div className="a-create-view"><p className="p-form-help">{t('Zaznacz dni robocze (pon.–pt.), soboty, niedziele, wybrane tygodnie lub pojedyncze dni. Następnie zgłoś godziny pracy. Minione dni są niedostępne.')}</p>
    <div className="a-month-tabs" role="group" aria-label={t('Miesiące dyspozycyjności')}>{months.map((item, index) => <button type="button" key={item.key} aria-pressed={monthIndex === index} onClick={() => setMonthIndex(index)}>{new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(item.first)}</button>)}</div>
    <div className="a-month-heading"><button type="button" className="p-icon" disabled={!monthIndex} aria-label={t('Poprzedni miesiąc')} onClick={() => setMonthIndex(index => index - 1)}><ChevronLeft size={18} /></button><div className="a-day-presets">{dayPresets.map(preset => <label key={preset.label}><input type="checkbox" checked={preset.dates.length > 0 && preset.dates.every(date => selected.includes(date))} disabled={disabled || !canPropose || !preset.dates.length} onChange={() => choose(preset.dates)} />{t(preset.label)}</label>)}</div><button type="button" className="p-icon" disabled={monthIndex === 3} aria-label={t('Następny miesiąc')} onClick={() => setMonthIndex(index => index + 1)}><ChevronRight size={18} /></button></div>
    <div className="a-calendar" role="group" aria-label={t('Wybierz dni dyspozycyjności')}><span className="a-week-title">{t('Tydz.')}</span>{weekdayNames.map((name, index) => <span className="a-weekday" key={index}>{name}</span>)}
      {month.weeks.map((week, index) => {
        const selectable = future(week.filter(Boolean)), checked = selectable.length > 0 && selectable.every(date => selected.includes(date))
        return <div className="a-week" key={index}><button type="button" className="a-week-select" aria-label={t('Zaznacz tydzień od') + ' ' + shortDate(week.find(Boolean))} aria-pressed={checked} disabled={disabled || !canPropose || !selectable.length} onClick={() => choose(week)}>{checked ? <Check size={16} /> : index + 1}</button>{week.map((date, day) => {
          if (!date) return <span key={'empty-' + day} />
          const approved = records?.plans?.some(plan => plan.active && plan.dates.includes(date))
          const pending = records?.plans?.some(plan => plan.requests.some(request => request.status === 'PENDING' && request.dates.includes(date)))
          return <button type="button" key={date} className="a-day" aria-label={dateLabel(date + 'T12:00:00Z')} aria-pressed={selected.includes(date)} disabled={disabled || !canPropose || date < today} onClick={() => choose([date])}><span>{Number(date.slice(-2))}</span><span className="a-day-markers">{approved && <i className="a-approved" />}{pending && <i className="a-pending" />}</span></button>
        })}</div>
      })}
    </div>
    <div className="a-calendar-footer"><span>{t('Wybrane dni')}: <strong>{selected.length}</strong></span><div><button type="button" className="p-link" disabled={!selected.length || busy} onClick={() => setSelected([])}>{t('Wyczyść zaznaczenie')}</button><div className="a-submit-block"><button type="button" className="p-primary" disabled={disabled || !canPropose || !selected.length} onClick={() => setDialog({ dates: selected })}><Plus size={16} />{t('Zgłoś dyspozycyjność')}</button>{records && !canApprove && <p className="p-form-help a-approval-note">{t(records.autoApproveAvailability ? 'Automatyczna akceptacja włączona' : 'Zgłoszenia wymagają decyzji administratora')}</p>}</div></div></div>
    <p className="a-legend"><i className="a-approved" />{t('Zatwierdzona')}<i className="a-pending" />{t('Oczekuje na potwierdzenie')}</p></div>}
    {error && <div className="p-alert error" role="alert">{t(error)}</div>}
    {!creating && <><div className="a-list-options"><label><input type="checkbox" checked={showAllDays} onChange={event => setShowAllDays(event.target.checked)} />{t('Pokaż wszystkie dni')}</label>{loading && <span>{t('Wczytywanie…')}</span>}</div>
    <div className="a-list-month" role="group" aria-label={t('Miesiąc zgłoszonej dyspozycyjności')}><button type="button" className="p-icon" disabled={busy} aria-label={t('Poprzedni miesiąc')} onClick={() => setListMonthOffset(offset => offset - 1)}><ChevronLeft size={18} /></button><strong aria-live="polite">{new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(listMonth)}</strong><button type="button" className="p-icon" disabled={busy} aria-label={t('Następny miesiąc')} onClick={() => setListMonthOffset(offset => offset + 1)}><ChevronRight size={18} /></button></div>
    {canPropose && <div className="a-selection-toolbar"><span>{t('Zaznaczone dni')}: <strong>{markedRows.length}</strong></span><div><button type="button" className="p-link" disabled={disabled || !markedRows.length} onClick={() => setMarked([])}>{t('Wyczyść zaznaczenie')}</button><button type="button" className="p-secondary" disabled={disabled || !markedRows.length || markedRows.length > 124} onClick={() => setSelectionDialog({ rows: markedRows })}><Pencil size={15} />{t('Edytuj')}</button><button type="button" className="p-secondary" disabled={disabled || !markedRows.length || markedRows.length > 124} onClick={() => setSelectionDialog({ rows: markedRows, removing: true })}><Trash2 size={15} />{t('Usuń')}</button></div>{markedRows.length > 124 && <p className="p-form-help">{t('Wybierz maksymalnie 124 dni.')}</p>}</div>}
    {records && !dailyRows.length && !legacyReadonly.length && <p className="p-form-help">{t('Brak dyspozycyjności w wybranym miesiącu.')}</p>}
    {(dailyRows.length > 0 || legacyReadonly.length > 0) && <div className="p-students-table-scroll a-table-scroll" ref={listScroll} role="region" aria-label={t('Dzienna lista dyspozycyjności')} tabIndex={0}><table className="p-students-table a-table">
      <caption className="p-visually-hidden">{t('Zgłoszenia dyspozycyjności')}</caption>
      <thead><tr><th scope="col" className="a-check-cell"><input type="checkbox" aria-label={t('Zaznacz dostępne dni miesiąca')} checked={allMarked} ref={element => { if (element) element.indeterminate = markedRows.length > 0 && !allMarked }} disabled={disabled || !selectableRows.length} onChange={() => setMarked(allMarked ? [] : selectableRows.map(row => row.key))} /></th>{['Dzień', 'Od', 'Do', 'Status', 'Zarezerwowane godziny', 'Akcje'].map(label => <th scope="col" key={label}>{t(label)}</th>)}</tr></thead>
      <tbody>{dailyRows.map(({ plan, date, key, proposedOnly, pending, legacy: legacyItem }) => {
        const latest = plan.requests[0], expanded = expandedId === key
        const hours = proposedOnly ? pending : plan
        const requestAction = pending?.action || (legacyItem?.status === 'PENDING' ? 'CREATE' : null)
        const RequestIcon = requestAction === 'CREATE' ? Plus : requestAction === 'UPDATE' ? Pencil : requestAction === 'DELETE' ? Trash2 : Info
        const rowBookings = bookingsForDay(records?.bookings || [], date, hours.startTime, hours.endTime)
        const bookingsExpanded = bookingView?.key === key && rowBookings.length > 0
        const status = legacyItem ? stateNames[legacyItem.status] : pending ? 'Oczekuje na potwierdzenie' : plan.removed ? 'Usunięta' : plan.active ? 'Zatwierdzona' : stateNames[latest?.status] || 'Brak danych'
        return <Fragment key={key}><tr>
          <td className="a-check-cell"><input type="checkbox" aria-label={t('Zaznacz dzień') + ': ' + dateLabel(date + 'T12:00:00Z')} checked={marked.includes(key)} disabled={disabled || !canPropose || plan.removed || date < today} onChange={() => setMarked(current => current.includes(key) ? current.filter(item => item !== key) : [...current, key])} /></td>
          <td>{requestAction ? <button type="button" className="a-day-request" data-action={requestAction} title={t(actionNames[requestAction])} aria-label={t(actionNames[requestAction]) + ': ' + dateLabel(date + 'T12:00:00Z')} aria-expanded={expanded} aria-controls={expanded ? `${detailsId}-${key}` : undefined} onClick={() => { setExpandedId(expanded ? null : key); setBookingView(null) }}><time dateTime={date} className="a-row-days">{submittedDate(date + 'T12:00:00Z')}</time><RequestIcon size={14} aria-hidden="true" /></button> : <time dateTime={date} className="a-row-days">{submittedDate(date + 'T12:00:00Z')}</time>}</td>
          <td className="a-time-cell">{hours.startTime}</td><td className="a-time-cell">{hours.endTime}</td>
          <td><span className={'p-badge ' + (pending ? 'pending' : plan.active ? 'approved' : latest?.status === 'REJECTED' ? 'rejected' : '')}>{t(status)}</span></td>
          <td className="a-reserved-cell">{rowBookings.length ? <div className="a-booking-capsules">{rowBookings.map(booking => <button type="button" className="a-booking-capsule" data-status={booking.status} key={booking.id} title={booking.student.user.name} aria-label={t('Rezerwacja') + ': ' + timeLabel(booking.start) + '–' + timeLabel(booking.end) + ', ' + booking.student.user.name} aria-expanded={bookingsExpanded} aria-controls={bookingsExpanded ? `${detailsId}-bookings-${key}` : undefined} onClick={() => { setExpandedId(null); setBookingView({ key, highlightedId: booking.id }) }}>{timeLabel(booking.start)}–{timeLabel(booking.end)}</button>)}</div> : <span className="p-table-muted">—</span>}</td>
          <td><div className="a-row-actions">
            <button type="button" className="p-icon" title={t('Szczegóły zgłoszenia')} aria-label={t('Szczegóły zgłoszenia') + ': ' + dateLabel(date + 'T12:00:00Z')} aria-expanded={expanded} aria-controls={expanded ? `${detailsId}-${key}` : undefined} onClick={() => { setExpandedId(expanded ? null : key); setBookingView(null) }}><Info size={14} /></button>
            <button type="button" className="p-icon" title={t('Pokaż rezerwacje dnia')} aria-label={t('Pokaż rezerwacje dnia') + ': ' + dateLabel(date + 'T12:00:00Z')} disabled={!rowBookings.length} aria-expanded={bookingsExpanded} aria-controls={bookingsExpanded ? `${detailsId}-bookings-${key}` : undefined} onClick={() => { setExpandedId(null); setBookingView(bookingsExpanded ? null : { key }) }}><CalendarDays size={14} /></button>
            {pending && canApprove && <><button type="button" className="p-icon" title={t('Zatwierdź')} aria-label={t('Zatwierdź')} disabled={disabled} onClick={() => mutate(`/availability-plans/requests/${pending.id}/approve`, null, t('Decyzja została zapisana.'), 'POST', setError)}><Check size={14} /></button><button type="button" className="p-icon" title={t('Odrzuć')} aria-label={t('Odrzuć')} disabled={disabled} onClick={() => mutate(`/availability-plans/requests/${pending.id}/reject`, null, t('Decyzja została zapisana.'), 'POST', setError)}><X size={14} /></button></>}
            {legacyItem?.status === 'PENDING' && canApprove && <button type="button" className="p-icon" title={t('Zatwierdź')} aria-label={t('Zatwierdź')} disabled={disabled} onClick={() => mutate('/availability/' + legacyItem.id + '/approve', null, t('Decyzja została zapisana.'))}><Check size={14} /></button>}
          </div></td>
        </tr>{bookingsExpanded && <tr className="a-detail-row a-bookings-row" id={`${detailsId}-bookings-${key}`}><td colSpan={7}><BookingHoursTable bookings={rowBookings} highlightedId={bookingView.highlightedId} permissions={records.bookingPermissions} busy={busy} mutate={mutate} /></td></tr>}{expanded && <tr className="a-detail-row" id={`${detailsId}-${key}`}><td colSpan={7}><div className="a-row-details">
          <dl className="a-details-meta"><dt>{t('Zgłoszono')}</dt><dd>{plan.createdAt || plan.requests.at(-1)?.createdAt ? new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Warsaw' }).format(new Date(plan.createdAt || plan.requests.at(-1).createdAt)) : t('Brak danych')}</dd><dt>{t('Oczekujący wniosek')}</dt><dd>{requestAction ? t(actionNames[requestAction]) : '—'}</dd></dl>
          <strong>{t(plan.removed ? 'Dyspozycyjność usunięta' : plan.active && !proposedOnly ? 'Obowiązująca dyspozycyjność' : 'Zgłoszona dyspozycyjność')}</strong><DateSummary open dates={[date]} startTime={hours.startTime} endTime={hours.endTime} />
          <p className="p-form-help">{t('Edycja i usuwanie dotyczą wyłącznie zaznaczonych dni.')}</p>
          {pending && <div className="a-pending-change"><strong>{t(actionNames[pending.action])}</strong>{pending.action === 'UPDATE' && <DateSummary open dates={pending.dates} startTime={pending.startTime} endTime={pending.endTime} />}<p className="p-form-help">{t(plan.active ? 'Dotychczasowy grafik obowiązuje do zatwierdzenia zmiany.' : 'Godziny będą dostępne do rezerwacji po zatwierdzeniu.')}</p></div>}
          <details className="a-history"><summary>{t('Historia zmian')} ({plan.requests.length})</summary>{plan.requests.map(request => <div key={request.id}><strong>{t(actionNames[request.action])} · {t(stateNames[request.status])}</strong><small>{dateLabel(request.createdAt)}{request.automatic ? ' · ' + t('Automatyczna akceptacja') : ''}</small><DateSummary dates={request.dates} startTime={request.startTime} endTime={request.endTime} /></div>)}</details>
        </div></td></tr>}</Fragment>
      })}{legacyReadonly.map(item => <tr key={item.id}><td className="a-check-cell">—</td><td title={t('Wcześniejszy wpis grafiku')}>{shortDate(dayKey(item.start))}</td><td className="a-time-cell">{timeLabel(item.start)}</td><td className="a-time-cell">{timeLabel(item.end)}</td><td><span className={'p-badge ' + item.status.toLowerCase()}>{t(stateNames[item.status])}</span></td><td>—</td><td>{canApprove && item.status === 'PENDING' && <button type="button" className="p-icon" title={t('Zatwierdź')} aria-label={t('Zatwierdź')} disabled={disabled} onClick={() => mutate('/availability/' + item.id + '/approve', null, t('Decyzja została zapisana.'))}><Check size={14} /></button>}</td></tr>)}</tbody>
    </table></div>}
    </>}
    {dialog && <AvailabilityDialog key={dialog.plan?.id || 'new'} {...dialog} instructorId={instructorId} busy={busy} mutate={mutate} onClose={() => setDialog(null)} onSaved={() => { setSelected([]); if (!dialog.plan) { const [year, month] = dialog.dates[0].split('-').map(Number); setListMonthOffset((year - months[0].first.getUTCFullYear()) * 12 + month - 1 - months[0].first.getUTCMonth()); changeView(false) } }} />}
    {selectionDialog && <AvailabilitySelectionDialog {...selectionDialog} busy={busy} mutate={mutate} onClose={() => setSelectionDialog(null)} onSaved={() => setMarked([])} />}
  </section>
}
