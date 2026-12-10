import { locale } from './preferences'
export const openStatuses = ['PENDING', 'CONFIRMED']
const parts = value => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value)).map(p => [p.type, p.value]))
export function dayKey(value = new Date()) { const p = parts(value); return p.year + '-' + p.month + '-' + p.day }
export function warsawDateTime(day, time) {
  const [year, month, date] = day.split('-').map(Number), [hour, minute] = time.split(':').map(Number)
  const target = Date.UTC(year, month - 1, date, hour, minute)
  let value = target
  for (let attempt = 0; attempt < 4; attempt++) {
    const local = parts(value)
    const shown = Date.UTC(Number(local.year), Number(local.month) - 1, Number(local.day), Number(local.hour), Number(local.minute))
    value += target - shown
  }
  if (dayKey(value) !== day || timeLabel(value) !== time) throw new Error('Nieprawidłowa godzina w polskiej strefie czasowej.')
  return new Date(value).toISOString()
}
export const timeLabel = value => new Intl.DateTimeFormat(locale(), { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
export const dateLabel = value => new Intl.DateTimeFormat(locale(), { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value))
const overlaps = (s, e, b) => s < Date.parse(b.end) && e > Date.parse(b.start)
export function availableSlots(data, instructorId, day, hours, now = Date.now()) {
  if (![1, 2].includes(hours)) return []
  const instructor = data.instructors.find(i => i.id === instructorId)
  if (!instructor?.vehicleIds?.length || !instructor.user.active || !data.user.student?.bookingActive || hours > data.summary.reservable) return []
  if (data.bookings.some(b => b.studentId === data.user.student.id && [...openStatuses, 'SETTLED'].includes(b.status) && dayKey(b.start) === day)) return []
  if (data.unavailableDays?.some(item => item.instructorId === instructorId && item.day === day)) return []
  const candidates = []
  const lower = Date.parse(warsawDateTime(day, '07:00'))
  const upper = Date.parse(warsawDateTime(day, '20:00'))
  for (let s = lower; s + hours * 3_600_000 <= upper; s += 1_800_000) {
    const e = s + hours * 3_600_000
    if (s < now + 1_800_000 || s > now + 30 * 86_400_000) continue
    if (data.busy.some(b => b.instructorId === instructorId && overlaps(s, e, b))) continue
    const start = new Date(s).toISOString()
    if (!availableVehicleIds(data, instructorId, start, hours).length) continue
    if (data.bookings.some(b => openStatuses.includes(b.status) && overlaps(s, e, b))) continue
    candidates.push(start)
  }
  return candidates
}

// Match the API's deterministic vehicle ordering; availability is rechecked on save.
export function availableVehicleIds(data, instructorId, start, hours) {
  const instructor = data.instructors.find(item => item.id === instructorId)
  const s = Date.parse(start), e = s + hours * 3600000
  return [...(instructor?.vehicleIds || [])].sort().filter(id =>
    !data.vehicles?.some(vehicle => vehicle.id === id && vehicle.active === false) &&
    !data.busy.some(booking => booking.vehicleId === id && overlaps(s, e, booking)) &&
    !data.blocks.some(block => block.vehicleId === id && overlaps(s, e, block)))
}
