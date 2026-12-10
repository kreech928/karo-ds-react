import { dayKey } from './slots'

export function planningMonths(now = new Date()) {
  const [year, month] = dayKey(now).split('-').map(Number)
  return Array.from({ length: 4 }, (_, offset) => {
    const first = new Date(Date.UTC(year, month - 1 + offset, 1))
    const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
    const dates = Array.from({ length: count }, (_, index) => new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), index + 1)).toISOString().slice(0, 10))
    const cells = [...Array((first.getUTCDay() + 6) % 7).fill(null), ...dates]
    while (cells.length % 7) cells.push(null)
    return { key: dates[0].slice(0, 7), first, dates, weeks: Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7)) }
  })
}
export function toggleDates(selected, dates) {
  const next = new Set(selected), remove = dates.every(date => next.has(date))
  dates.forEach(date => remove ? next.delete(date) : next.add(date))
  return [...next].sort()
}
