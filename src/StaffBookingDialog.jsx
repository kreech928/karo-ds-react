import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { api } from './api'
import StartingLocationPicker from './StartingLocationPicker'
import StudentWeekCalendar from './StudentWeekCalendar'
import { availableSlots, dateLabel, dayKey, timeLabel, warsawDateTime } from './slots'
import { t, usePreferences } from './preferences'

const emptyDraft = { start: '', hours: 1 }

export default function StaffBookingDialog({ data, busy, mutate, onClose }) {
  usePreferences()
  const all = data.user.permissions.includes('calendar.all')
  const canOverride = all && data.user.permissions.includes('booking.override')
  const instructors = data.instructors.filter(item => all || item.id === data.user.instructor?.id)
  const [instructorId, setInstructorId] = useState(data.user.instructor?.id || (instructors.length === 1 ? instructors[0].id : ''))
  const [student, setStudent] = useState(null)
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState({ items: [], pending: false, error: '' })
  const [vehicleId, setVehicleId] = useState('')
  const [locationId, setLocationId] = useState('')
  const [override, setOverride] = useState(false)
  const [hours, setHours] = useState(1)
  const [draft, setDraft] = useState(emptyDraft)
  const [scheduleResult, setScheduleResult] = useState(null)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const dialog = useRef(null), id = useId()
  const instructor = instructors.find(item => item.id === instructorId)
  const vehicles = data.vehicles.filter(item => instructor?.vehicleIds?.includes(item.id))
  const vehicle = vehicles.find(item => item.id === vehicleId)
  const location = data.locations.find(item => item.id === locationId)
  const schedulePath = !override && student && instructor && vehicle
    ? '/bookings/staff-students/' + student.id + '/schedule?' + new URLSearchParams({ instructorId, vehicleId })
    : ''
  const scheduleKey = schedulePath + '#' + revision
  const schedule = scheduleResult?.key === scheduleKey ? scheduleResult : null
  const calendarData = schedule?.data && {
    ...schedule.data, user: { student: { id: student.id, bookingActive: true } },
    instructors: [{ ...instructor, vehicleIds: [vehicleId] }], vehicles: [vehicle],
  }

  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal()
    return () => { element.close(); previous?.focus() }
  }, [])

  useEffect(() => {
    if (student || query.trim().length < 2) return
    let active = true
    const timer = setTimeout(async () => {
      try {
        const items = await api('/bookings/staff-students?' + new URLSearchParams({ q: query.trim() }))
        if (active) setSearch({ items, pending: false, error: '' })
      } catch (error) {
        if (active) setSearch({ items: [], pending: false, error: error.message })
      }
    }, 250)
    return () => { active = false; clearTimeout(timer) }
  }, [query, student])

  useEffect(() => {
    if (!schedulePath) return
    let active = true
    api(schedulePath).then(data => {
      if (active) setScheduleResult({ key: scheduleKey, data })
    }).catch(error => {
      if (active) setScheduleResult({ key: scheduleKey, error: error.message })
    })
    return () => { active = false }
  }, [scheduleKey, schedulePath])

  function chooseStudent(next) {
    setDraft(emptyDraft)
    setStudent(next)
    setLocationId(next.preferredLocationId || '')
  }

  function reloadSchedule() {
    setDraft(emptyDraft)
    setRevision(value => value + 1)
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || !student || !instructor || !vehicle || !location || (!override && !draft.start)) return
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      const start = override ? warsawDateTime(form.get('date'), form.get('time')) : draft.start
      const end = new Date(Date.parse(start) + (override ? hours : draft.hours) * 3_600_000).toISOString()
      if (!override && (!calendarData || !availableSlots(calendarData, instructorId, dayKey(start), draft.hours).includes(start))) {
        setError('Ten termin nie jest dostępny dla wybranej długości jazdy.')
        reloadSchedule()
        return
      }
      const saved = await mutate('/bookings/staff', {
        studentId: student.id, instructorId, vehicleId, locationId, start, end,
        reason: form.get('reason').trim() || undefined, manualOverride: override,
      }, t('Potwierdzona jazda została dodana.'), 'POST', (message, cause) => {
        setError(message)
        if (!override && cause?.status === 409) reloadSchedule()
      })
      if (saved) onClose()
    } catch (error) {
      setError(error.message)
    }
  }

  return createPortal(<dialog ref={dialog} className="p-resource-dialog b-action-dialog b-staff-booking-dialog" aria-labelledby={id}
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading">
      <h2 id={id}>{t('Dodaj jazdę')}</h2>
      <button type="button" className="p-icon" aria-label={t('Zamknij okno')} disabled={busy} onClick={onClose}><X size={18} /></button>
    </div>
    <form className="p-form" onSubmit={submit}>
      {student ? <div>
        <strong>{student.user.name}</strong>{' '}
        <button type="button" className="p-link" disabled={busy} onClick={() => { setStudent(null); setQuery(''); setLocationId(''); reloadSchedule() }}>{t('Zmień kursanta')}</button>
      </div> : <div>
        <label>{t('Szukaj kursanta')}<input type="search" autoFocus maxLength={100} value={query} disabled={busy} onChange={event => {
          setQuery(event.target.value)
          setSearch({ items: [], pending: event.target.value.trim().length >= 2, error: '' })
        }} /></label>
        {query.trim().length >= 2 && <div>
          {search.pending && <p role="status">{t('Wczytywanie…')}</p>}
          {search.error && <p role="alert">{t(search.error)}</p>}
          {!search.pending && !search.error && !search.items.length && <p role="status">{t('Brak pasujących kursantów')}</p>}
          <ul className="p-location-results">{search.items.map(item => <li key={item.id}>
            <button type="button" className="p-secondary" disabled={busy} onClick={() => chooseStudent(item)}>
              <span><strong>{item.user.name}</strong><small>{item.user.email}</small></span>
            </button>
          </li>)}</ul>
        </div>}
      </div>}
      <div className="b-edit-fields">
        <label>{t('Instruktor')}
          {all ? <select required disabled={busy} value={instructorId} onChange={event => { setInstructorId(event.target.value); setVehicleId(''); reloadSchedule() }}>
            <option value="">{t('Wybierz instruktora')}</option>
            {instructors.map(item => <option key={item.id} value={item.id}>{item.user.name}</option>)}
          </select> : <strong>{instructor?.user.name}</strong>}
        </label>
        <label>{t('Pojazd')}<select required disabled={busy || !instructor} value={vehicleId} onChange={event => { setVehicleId(event.target.value); reloadSchedule() }}>
          <option value="">{t('Wybierz pojazd')}</option>
          {vehicles.map(item => <option key={item.id} value={item.id}>{item.name} · {item.plate}</option>)}
        </select></label>
      </div>
      <StartingLocationPicker locations={data.locations} selected={location} disabled={busy} onSelect={setLocationId} />
      {canOverride && <label className="p-checkbox"><input type="checkbox" checked={override} disabled={busy}
        onChange={event => { setOverride(event.target.checked); reloadSchedule() }} />
        {t('Termin wyjątkowy')}
      </label>}
      {override ? <div className="b-edit-fields">
        <label>{t('Data')}<input name="date" type="date" min={dayKey()} required disabled={busy} /></label>
        <label>{t('Godzina rozpoczęcia')}<input name="time" type="time" required disabled={busy} /></label>
        <label>{t('Czas trwania')}<select value={hours} disabled={busy} onChange={event => setHours(Number(event.target.value))}>
          {[1, 2, 3, 4].map(value => <option key={value} value={value}>{value} h</option>)}
        </select></label>
      </div> : <>
        {!schedulePath && <p className="p-form-help">{t('Wybierz kursanta, instruktora i pojazd, aby zobaczyć wolne terminy.')}</p>}
        {schedulePath && !schedule && <p role="status">{t('Wczytywanie…')}</p>}
        {schedule?.error && <div>
          <p role="alert">{t(schedule.error)}</p>
          <button type="button" className="p-secondary" onClick={reloadSchedule}>{t('Ponów')}</button>
        </div>}
        {calendarData && <>
          {calendarData.summary.reservable < 1 && <p role="status">{t('Kursant nie ma obecnie godzin dostępnych do rezerwacji.')}</p>}
          <StudentWeekCalendar data={calendarData} instructorId={instructorId} value={draft} onChange={setDraft}
            busy={busy} bookingsLabel={t('Rezerwacje kursanta')} />
          {draft.start && <p className="b-phone-booking-summary">
            {dateLabel(draft.start)} · {timeLabel(draft.start)}–{timeLabel(Date.parse(draft.start) + draft.hours * 3_600_000)} · {instructor.user.name} · {vehicle.name}
          </p>}
        </>}
      </>}
      <label>{t('Uzasadnienie (opcjonalne)')}<textarea name="reason" maxLength={500} disabled={busy} /></label>
      {error && <div role="alert" className="p-alert error">{t(error)}</div>}
      <div className="p-resource-actions">
        <button type="button" className="p-secondary" disabled={busy} onClick={onClose}>{t('Anuluj')}</button>
        <button type="submit" className="p-primary" disabled={busy || !student || !instructor || !vehicle || !location || (!override && !draft.start)}>{t('Dodaj potwierdzoną jazdę')}</button>
      </div>
    </form>
  </dialog>, document.body)
}
