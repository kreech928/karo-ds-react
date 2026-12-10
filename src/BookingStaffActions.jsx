import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarX, CircleCheck, CircleDashed, Pencil, UserRoundX, X } from 'lucide-react'
import { api } from './api'
import { dateLabel, dayKey, timeLabel, warsawDateTime } from './slots'
import { t, usePreferences } from './preferences'
import './booking-actions.css'

const titles = { correct: 'Edytuj zakończoną jazdę', complete: 'Jazda zakończona', partial: 'Jazda zakończona częściowo', absent: 'Jazda się nie odbyła', cancel: 'Anuluj jazdę', edit: 'Edytuj jazdę', reject: 'Odrzuć rezerwację' }

export function BookingActionDialog({ bookingId, action, busy, mutate, onClose, onSaved }) {
  usePreferences()
  const dialog = useRef(null), id = useId()
  const [data, setData] = useState(null), [error, setError] = useState('')
  const [correctionType, setCorrectionType] = useState('partial')
  const settlementAction = action === 'correct' ? correctionType : action
  const [attended, setAttended] = useState(1), [chargeRemaining, setChargeRemaining] = useState(false)
  const [instructorId, setInstructorId] = useState(''), [vehicleId, setVehicleId] = useState('')
  useEffect(() => {
    const previous = document.activeElement, element = dialog.current
    let live = true
    element.showModal()
    api(`/bookings/${bookingId}/manage`).then(result => { if (live) { setData(result); setCorrectionType(result.booking.attended === 0 ? 'absent' : 'partial'); setAttended(result.booking.status === 'SETTLED' && result.booking.attended > 0 ? result.booking.attended : 1); setInstructorId(result.booking.instructorId); setVehicleId(result.booking.vehicleId) } }).catch(error => { if (live) setError(error.message) })
    return () => { live = false; element.close(); previous?.focus() }
  }, [bookingId])
  async function submit(event) {
    event.preventDefault(); setError('')
    const form = new FormData(event.currentTarget), booking = data.booking
    const reason = form.get('reason').trim()
    const base = { expectedVersion: booking.version, ...(reason ? { reason } : {}) }
    let path = `/bookings/${bookingId}/settle`, method = 'POST', body, message = 'Rozliczenie jazdy zostało zapisane.'
    try {
      if (action === 'cancel') { path = `/bookings/${bookingId}/staff-cancel`; body = base; message = 'Rezerwacja została anulowana.' }
      else if (action === 'reject') { path = `/bookings/${bookingId}/reject`; body = { reason: base.reason }; message = 'Rezerwacja odrzucona.' }
      else if (action === 'edit') {
        path = `/bookings/${bookingId}`; method = 'PATCH'
        const start = warsawDateTime(form.get('date'), form.get('startTime'))
        body = { ...base, instructorId, vehicleId, locationId: form.get('locationId'), start, end: new Date(Date.parse(start) + Number(form.get('hours')) * 3_600_000).toISOString(), ...(data.proposal ? { expectedProposalId: data.proposal.id } : {}) }
        message = booking.status === 'CONFIRMED' ? 'Propozycja zmiany czeka na akceptację kursanta.' : 'Zmiany jazdy zostały zapisane.'
      } else if (settlementAction === 'partial') {
        const hours = Number(form.get('attended'))
        if (!Number.isInteger(hours) || hours < 1 || hours > booking.hours) { setError(t('Podaj pełne godziny, nie więcej niż przypisano do tej jazdy.')); return }
        const remaining = booking.hours - hours
        if (chargeRemaining && remaining > 0 && !window.confirm(t('Potrącić pozostałe godziny z puli kursanta?') + ' ' + remaining + ' h')) return
        body = { ...base, attended: hours, chargedAbsence: chargeRemaining ? remaining : 0 }
      } else {
        body = { ...base, attended: settlementAction === 'absent' ? 0 : Number(form.get('attended')), chargedAbsence: Number(form.get('absence')) }
        if (body.attended + body.chargedAbsence > booking.hours) { setError(t('Rozliczenie przekracza czas rezerwacji.')); return }
      }
      if (await mutate(path, body, t(message), method, setError)) { onSaved?.(); onClose() }
    } catch (error) { setError(error.message) }
  }
  const booking = data?.booking, editing = action === 'edit', cancelling = action === 'cancel', rejecting = action === 'reject'
  const allowed = data && (editing || cancelling || rejecting ? data.canCalendar : data.canSettle) &&
    (action !== 'correct' || booking.status === 'SETTLED') && (!rejecting || booking.status === 'PENDING')
  return createPortal(<dialog ref={dialog} className="p-resource-dialog b-action-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><h2 id={id}>{t(titles[action])}</h2><button type="button" className="p-icon" disabled={busy} aria-label={t('Zamknij okno')} onClick={onClose}><X size={18} /></button></div>
    {!data && !error && <p className="p-form-help">{t('Wczytywanie danych…')}</p>}
    {booking && <><p className="b-lesson-summary"><strong>{booking.student.user.name}</strong><span>{dateLabel(booking.start)} · {timeLabel(booking.start)}–{timeLabel(booking.end)} · {booking.hours} h</span></p>
      {allowed ? <form className="p-form" onSubmit={submit}>
        {action === 'correct' && <><p className="p-form-help">{t('Korekta zachowa historię poprzedniego rozliczenia i odpowiednio przeliczy pulę godzin.')}</p><label>{t('Sposób rozliczenia')}<select name="correctionType" value={correctionType} onChange={event => { setCorrectionType(event.target.value); setChargeRemaining(false) }} disabled={busy}><option value="partial">{t('Jazda zakończona częściowo')}</option><option value="absent">{t('Jazda się nie odbyła')}</option></select></label></>}

        {cancelling || rejecting ? <p className="p-form-help">{t('Termin i pula rezerwacji zostaną zwolnione. Godziny nie zostaną odjęte z salda kursu.')}</p> : editing ? <>
          <p className="p-form-help">{t(booking.status === 'CONFIRMED' ? 'Potwierdzona jazda pozostaje bez zmian do akceptacji kursanta. Dostępność nowego terminu sprawdzimy ponownie przy akceptacji.' : 'Zmieniasz oczekującą rezerwację. System sprawdzi dostępność i pulę godzin.')}</p>
          {data.proposal && <p className="p-alert warning">{t('Istnieje oczekująca propozycja. Zapisanie nowej zastąpi poprzednią.')}</p>}
          <div className="b-edit-fields"><label>{t('Dzień jazdy')}<input type="date" name="date" min={dayKey()} defaultValue={dayKey(booking.start)} required disabled={busy} /></label><label>{t('Godzina rozpoczęcia')}<input type="time" name="startTime" defaultValue={timeLabel(booking.start)} required disabled={busy} /></label><label>{t('Czas trwania')}<select name="hours" defaultValue={booking.hours} disabled={busy}>{[1, 2, 3, 4].map(hours => <option key={hours} value={hours}>{hours} h</option>)}</select></label>
          <label>{t('Instruktor')}<select value={instructorId} required disabled={busy} onChange={event => { setInstructorId(event.target.value); setVehicleId('') }}><option value="">{t('Wybierz instruktora')}</option>{data.instructors.map(item => <option key={item.id} value={item.id}>{item.user.name}</option>)}</select></label>
          <label>{t('Pojazd')}<select value={vehicleId} required disabled={busy} onChange={event => setVehicleId(event.target.value)}><option value="">{t('Wybierz pojazd')}</option>{data.vehicles.filter(vehicle => vehicle.instructorIds.includes(instructorId)).map(vehicle => <option key={vehicle.id} value={vehicle.id}>{vehicle.name}</option>)}</select></label>
          <label>{t('Miejsce rozpoczęcia')}<select name="locationId" defaultValue={booking.locationId} required disabled={busy}><option value="">{t('Wybierz miejsce')}</option>{data.locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}</select></label></div>
        </> : <>
          {settlementAction === 'absent' && <p className="p-form-help">{t('Jazda zostanie oznaczona jako nieodbyta. Domyślnie godziny wrócą do wykorzystania; możesz rozliczyć płatną nieobecność w całości lub częściowo.')}</p>}
          {settlementAction === 'partial' ? <><label>{t('Odbyte godziny')}<input name="attended" type="number" min="1" max={booking.hours} step="1" value={attended} onChange={event => setAttended(event.target.value)} required disabled={busy} /></label><p className="p-form-help">{t('Pozostałe godziny:')} {Math.max(0, booking.hours - Number(attended || 0))} h. {t('Domyślnie wracają do puli kursanta.')}</p><label className="b-charge-checkbox"><input type="checkbox" name="chargeRemaining" checked={chargeRemaining} onChange={event => setChargeRemaining(event.target.checked)} disabled={busy || Number(attended) >= booking.hours} /><span>{t('Potrąć pozostałe godziny z puli kursanta')}</span></label></> : <div className="b-edit-fields"><label>{t('Płatna nieobecność')}<input name="absence" type="number" min="0" max={booking.hours} step="1" defaultValue={booking.status === 'SETTLED' ? booking.charged - booking.attended : 0} required disabled={busy} /></label></div>}
        </>}
        <label>{t('Uzasadnienie (opcjonalne)')}<textarea name="reason" maxLength={500} rows={3} disabled={busy} /></label>
        {error && <div className="p-alert error" role="alert">{t(error)}</div>}<div className="p-resource-actions"><button type="button" className="p-secondary" disabled={busy} onClick={onClose}>{t('Anuluj')}</button><button className="p-primary" disabled={busy}>{t(busy ? 'Zapisywanie…' : editing && booking.status === 'CONFIRMED' ? 'Wyślij propozycję' : 'Zapisz')}</button></div>
      </form> : <div className="p-alert error">{t('Brak uprawnienia.')}</div>}
    </>}
    {!data && error && <div className="p-alert error" role="alert">{t(error)}</div>}
  </dialog>, document.body)
}

export default function BookingStaffActions({ booking, canCalendar, canSettle, busy, mutate, compact = false }) {
  usePreferences()
  const [action, setAction] = useState(null)
  const [finished, setFinished] = useState(false)
  const [completing, setCompleting] = useState(false), [error, setError] = useState('')
  const completingRef = useRef(false)
  async function complete() {
    if (busy || completingRef.current) return
    completingRef.current = true; setCompleting(true); setError('')
    try { if (await mutate(`/bookings/${booking.id}/settle`, { expectedVersion: booking.version, attended: booking.hours, chargedAbsence: 0, reason: 'Jazda zakończona w całości.' }, t('Rozliczenie jazdy zostało zapisane.'), 'POST', setError)) setFinished(true) }
    catch (error) { setError(error.message) }
    finally { completingRef.current = false; setCompleting(false) }
  }
  const open = ['PENDING', 'CONFIRMED'].includes(booking.status)
  const ended = Date.parse(booking.end) <= Date.now(), future = Date.parse(booking.start) > Date.now()
  if (!canCalendar && !canSettle) return null
  if (compact && canCalendar && booking.status === 'PENDING') {
    return <><div className="b-staff-actions b-pending-calendar-actions">
      <button type="button" className="b-confirm" disabled={busy || !future} onClick={() => mutate(`/bookings/${booking.id}/accept`, null, t('Rezerwacja potwierdzona.'))}>{t('Potwierdź')}</button>
      <button type="button" className="b-edit" disabled={busy || !future} onClick={() => setAction('edit')}>{t('Edytuj termin')}</button>
      <button type="button" className="b-reject" disabled={busy || !future} onClick={() => setAction('reject')}>{t('Odrzuć')}</button>
    </div>{action && <BookingActionDialog bookingId={booking.id} action={action} busy={busy} mutate={mutate} onClose={() => setAction(null)} />}</>
  }
  const settled = booking.status === 'SETTLED' || finished
  const buttons = settled ? (canSettle ? [{ key: 'correct', icon: Pencil, enabled: ended }] : []) : [
    ...(canSettle ? [{ key: 'complete', icon: CircleCheck, enabled: booking.status === 'CONFIRMED' && ended }, { key: 'partial', icon: CircleDashed, enabled: booking.status === 'CONFIRMED' && ended }, { key: 'absent', icon: UserRoundX, enabled: booking.status === 'CONFIRMED' && ended }] : []),
    ...(canCalendar ? [{ key: 'cancel', icon: CalendarX, enabled: open && (future || booking.status === 'PENDING') }, { key: 'edit', icon: Pencil, enabled: open && future }] : []),
  ]
  return <><div className={'b-staff-actions' + (compact ? ' b-compact' : '')}>{buttons.map(({ key, icon: Icon, enabled }) => <button key={key} type="button" className={compact ? 'p-icon' : 'p-secondary'} aria-label={t(titles[key])} title={t(titles[key]) + (!enabled && ['complete', 'partial', 'absent'].includes(key) && !ended ? ' · ' + t('Dostępne po zakończeniu terminu') : '')} disabled={busy || completing || !enabled} onClick={() => key === 'complete' ? complete() : setAction(key)}><Icon size={compact ? 14 : 16} />{!compact && t(titles[key])}</button>)}</div>{error && <div className="p-alert error" role="alert">{t(error)}</div>}{action && <BookingActionDialog bookingId={booking.id} action={action} busy={busy} mutate={mutate} onSaved={() => { if (['partial', 'absent', 'correct'].includes(action)) setFinished(true) }} onClose={() => setAction(null)} />}</>
}
