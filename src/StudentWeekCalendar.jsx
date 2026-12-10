import { useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { availableSlots, availableVehicleIds, dateLabel, dayKey, openStatuses, timeLabel, warsawDateTime } from './slots'
import { locale, t, usePreferences } from './preferences'
import './student-week-calendar.css'
import usePhoneLayout from './usePhoneLayout'

export function shiftDay(day, amount) {
  const date = new Date(day + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}
export function weekMonday(day) {
  return shiftDay(day, -((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7))
}
const firstMinute = 7 * 60
const times = Array.from({ length: 26 }, (_, index) => {
  const minutes = firstMinute + index * 30
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
})
const minuteOfDay = iso => { const [hour, minute] = timeLabel(iso).split(':').map(Number); return hour * 60 + minute }

export default function StudentWeekCalendar(props) {
  const phone = usePhoneLayout()
  return phone ? <PhoneBookingPicker {...props} /> : <WeekGrid {...props} />
}

function PhoneBookingPicker({ data, instructorId, value, onChange, busy, bookingAction }) {
  usePreferences()
  const today = dayKey()
  const [day, setDay] = useState(() => value.start ? dayKey(value.start) : today)
  const week = weekMonday(day), lastDay = shiftDay(today, 30)
  const days = Array.from({ length: 7 }, (_, index) => shiftDay(week, index))
  const touch = useRef(null)
  const weekday = new Intl.DateTimeFormat(locale(), { weekday: 'short', timeZone: 'UTC' })
  const hours = value.hours
  const slotsByDay = Object.fromEntries(days.map(date => [date, instructorId && date >= today && date <= lastDay
    ? availableSlots(data, instructorId, date, hours) : []]))
  const starts = slotsByDay[day] || []
  function chooseDay(next) {
    setDay(next)
    onChange({ start: '', hours })
  }
  function moveWeek(direction) {
    const next = shiftDay(week, direction * 7)
    if (busy || next < weekMonday(today) || next > weekMonday(lastDay)) return
    chooseDay(next < today ? today : next)
  }
  return <section className="p-phone-picker">
    <div className="p-week-strip" onTouchStart={event => { touch.current = event.touches[0] }}
      onTouchCancel={() => { touch.current = null }}
      onTouchEnd={event => {
        if (!touch.current) return
        const dx = event.changedTouches[0].clientX - touch.current.clientX
        const dy = event.changedTouches[0].clientY - touch.current.clientY
        touch.current = null
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) moveWeek(dx < 0 ? 1 : -1)
      }}>
      <div className="p-week-bar">
        <button type="button" className="p-icon" aria-label={t('Poprzedni tydzień')} disabled={busy || week <= weekMonday(today)} onClick={() => moveWeek(-1)}><ChevronLeft size={18} /></button>
        <strong aria-live="polite">{dateLabel(days[0] + 'T12:00Z')} – {dateLabel(days[6] + 'T12:00Z')}</strong>
        <button type="button" className="p-icon" aria-label={t('Następny tydzień')} disabled={busy || week >= weekMonday(lastDay)} onClick={() => moveWeek(1)}><ChevronRight size={18} /></button>
      </div>
      <div className="p-week-days" role="group" aria-label={t('Dzień jazdy')}>{days.map(date => <button key={date} type="button"
        disabled={busy || date < today || date > lastDay} aria-current={date === today ? 'date' : undefined}
        data-available={slotsByDay[date].length > 0}
        aria-label={dateLabel(date + 'T12:00Z') + (slotsByDay[date].length ? ' · ' + t('Wolne terminy') : '')} aria-pressed={day === date} onClick={() => chooseDay(date)}>
        <small>{weekday.format(new Date(date + 'T12:00Z'))}</small><strong>{Number(date.slice(8))}</strong>
      </button>)}</div>
      {instructorId && <small className="p-week-key"><i aria-hidden="true" />{t('Wolne terminy')}</small>}
    </div>
    <fieldset disabled={busy}><legend>{t('Czas trwania')}</legend>
      <div className="p-phone-times">{[1, 2].map(length => <button type="button" key={length} aria-pressed={length === hours}
        onClick={() => onChange({ start: '', hours: length })}>{length} h</button>)}</div>
    </fieldset>
    {starts.length ? <fieldset disabled={busy}><legend>{t('Godzina rozpoczęcia')}</legend>
      <div className="p-phone-times">{starts.map(start => <button key={start} type="button" aria-pressed={value.start === start}
        onClick={() => onChange({ start, hours })}>{timeLabel(start)}</button>)}</div>
    </fieldset> : <p role="status">{t(instructorId ? 'Brak dostępnych terminów w wybranym dniu.' : 'Wybierz instruktora, aby zobaczyć dostępne godziny.')}</p>}
    {bookingAction}
  </section>
}

function WeekGrid({ data, instructorId, value, onChange, busy, bookingAction, bookingsLabel }) {
  usePreferences()
  const today = dayKey(), firstWeek = weekMonday(today), lastWeek = weekMonday(shiftDay(today, 30))
  const [week, setWeek] = useState(firstWeek), [notice, setNotice] = useState('')
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => shiftDay(week, index)), [week])
  const timeBucket = Math.floor(Date.now() / 30000)
  const cells = useMemo(() => Object.fromEntries(days.map(day => [day, times.map(time => ({ time, start: warsawDateTime(day, time) }))])), [days])
  const slots = useMemo(() => Object.fromEntries(days.map(day => [day, { 1: new Set(availableSlots(data, instructorId, day, 1)), 2: new Set(availableSlots(data, instructorId, day, 2)) }])), [data, instructorId, days, timeBucket])
  function choose(start, hours) {
    if (busy) return false
    if (!slots[dayKey(start)]?.[hours]?.has(start)) { setNotice(t('Ten termin nie jest dostępny dla wybranej długości jazdy.')); return false }
    onChange({ start, hours }); setNotice(''); return true
  }
  function click(start) {
    if (busy) return
    if (value.start === start && value.hours === 2) { onChange({ start: '', hours: 1 }); setNotice(''); return }
    choose(start, value.start === start ? 2 : 1)
  }
  const instructor = data.instructors.find(item => item.id === instructorId)
  const vehicleId = value.start ? availableVehicleIds(data, instructorId, value.start, value.hours)[0] : null
  const vehicle = data.vehicles?.find(item => item.id === vehicleId)
  const ownBookings = data.bookings.filter(booking => openStatuses.includes(booking.status) && booking.studentId === data.user.student.id)
  const navigation = <div className="w-toolbar"><div className="w-navigation"><button type="button" className="p-icon" disabled={busy || week <= firstWeek} aria-label={t('Poprzedni tydzień')} onClick={() => { setWeek(shiftDay(week, -7)); setNotice('') }}><ChevronLeft size={18} /></button><strong>{dateLabel(week + 'T12:00:00Z')} – {dateLabel(shiftDay(week, 6) + 'T12:00:00Z')}</strong><button type="button" className="p-icon" disabled={busy || week >= lastWeek} aria-label={t('Następny tydzień')} onClick={() => { setWeek(shiftDay(week, 7)); setNotice('') }}><ChevronRight size={18} /></button></div><button className="p-link" type="button" disabled={busy || week === firstWeek} onClick={() => setWeek(firstWeek)}>{t('Bieżący tydzień')}</button></div>
  return <div className="w-calendar">
    <nav aria-label={t('Tygodnie — góra')}>{navigation}</nav>
    {!instructorId && <p className="p-form-help">{t('Wybierz instruktora, aby zobaczyć dostępne godziny.')}</p>}
    <div className="w-scroll" role="region" aria-label={t('Tygodniowy kalendarz jazd')} tabIndex={0}>
      <div className="w-grid"><div className="w-head w-corner">{t('Godzina')}</div>{days.map(day => <div className="w-head" data-today={day === today} key={day}><span>{new Intl.DateTimeFormat(locale(), { weekday: 'short', timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z'))}</span><strong>{day.slice(8)}.{day.slice(5, 7)}</strong></div>)}
        <div className="w-time-axis">{times.map(time => <div key={time}>{time}</div>)}</div>
        {days.map(day => <div className="w-day" data-week-day={day} key={day}>{cells[day].map(({ time, start }) => {
          const available = slots[day][1].has(start)
          return <button key={time} type="button" className="w-slot" data-start={start} data-available={available} disabled={busy || !available} aria-label={`${dateLabel(start)}, ${time} · ${t(available ? 'Wolny termin' : 'Termin niedostępny')}`} onClick={() => click(start)}></button>
        })}
          {ownBookings.filter(booking => dayKey(booking.start) === day && minuteOfDay(booking.start) >= firstMinute && minuteOfDay(booking.end) <= 20 * 60).map(booking => <div key={booking.id} className="w-booked" data-status={booking.status} style={{ top: `calc(${(minuteOfDay(booking.start) - firstMinute) / 30} * var(--week-row) * 1px)`, height: `calc(${booking.hours * 2} * var(--week-row) * 1px)` }}><strong>{timeLabel(booking.start)}–{timeLabel(booking.end)}</strong><span>{t(booking.status === 'PENDING' ? 'Oczekuje na potwierdzenie' : 'Potwierdzona')}</span></div>)}
          {value.start && dayKey(value.start) === day && <button type="button" className="w-selection" aria-label={t('Wybrana jazda') + `: ${dateLabel(value.start)}, ${timeLabel(value.start)}, ${value.hours} h`} style={{ top: `calc(${(minuteOfDay(value.start) - firstMinute) / 30} * var(--week-row) * 1px)`, height: `calc(${value.hours * 2} * var(--week-row) * 1px)` }} onClick={() => click(value.start)}><strong>{timeLabel(value.start)}–{timeLabel(Date.parse(value.start) + value.hours * 3600000)}</strong><span>{instructor?.user.name}</span><span>{vehicle?.name || t('Pojazd zostanie przydzielony przy rezerwacji.')}</span></button>}
        </div>)}
      </div>
    </div>
    {bookingAction && <div className="w-booking-action">{bookingAction}</div>}
    <nav className="w-bottom-navigation" aria-label={t('Tygodnie — dół')}>{navigation}</nav>
    <div className="w-legend"><span><i />{t('Wolny termin')}</span><span><i className="w-legend-selected" />{t('Wybrana jazda')}</span><span><i className="w-legend-booked" />{bookingsLabel ?? t('Twoje rezerwacje')}</span></div>
    <p className="w-help">{t('Kliknij wolny termin: 1 h. Drugie kliknięcie: 2 h. Trzecie kliknięcie: usuń zaznaczenie.')}</p>
    <p className="w-notice" role="status">{notice}</p>
  </div>
}
