import { BadRequestException } from '@nestjs/common';
import { DateTime } from 'luxon';

export const ZONE = 'Europe/Warsaw';
export const OPEN_STATUSES = ['PENDING', 'CONFIRMED'];
export const PERMISSIONS = [
  'roles.manage', 'users.manage', 'resources.manage', 'payments.confirm',
  'calendar.own', 'calendar.all', 'availability.approve', 'booking.override',
  'settlement.own', 'settlement.all', 'chat.own', 'chat.all', 'course.complete',
] as const;

export function bookingWindow(start: Date, end: Date, now: Date, manual = false) {
  const hours = (end.getTime() - start.getTime()) / 3_600_000;
  if (!Number.isInteger(hours) || hours < 1 || hours > 4) {
    throw new BadRequestException('Jazda musi trwać od 1 do 4 pełnych godzin.');
  }
  if (!manual) {
    const until = start.getTime() - now.getTime();
    if (until < 30 * 60_000 || until > 30 * 86_400_000) {
      throw new BadRequestException('Rezerwuj od 30 minut do 30 dni przed jazdą.');
    }
    const s = DateTime.fromJSDate(start).setZone(ZONE);
    const e = DateTime.fromJSDate(end).setZone(ZONE);
    if (s.hour < 6 || s.toISODate() !== e.toISODate() || e.hour > 23 || (e.hour === 23 && (e.minute || e.second))) {
      throw new BadRequestException('Jazdy poza 6:00–23:00 wymagają ręcznego wpisu administratora.');
    }
  }
  return hours;
}

export function studentBookingWindow(start: Date, end: Date, now: Date) {
  const hours = bookingWindow(start, end, now);
  if (hours > 2) throw new BadRequestException('Kursant może zarezerwować maksymalnie 2 godziny jazdy.');
  const local = DateTime.fromJSDate(start).setZone(ZONE);
  const localEnd = DateTime.fromJSDate(end).setZone(ZONE);
  if (local.hour < 7 || localEnd.hour > 20 || (localEnd.hour === 20 && localEnd.minute !== 0)) {
    throw new BadRequestException('Jazdę można zgłosić w godzinach 07:00–20:00.');
  }
  if (![0, 30].includes(local.minute) || local.second !== 0 || local.millisecond !== 0) {
    throw new BadRequestException('Wybierz godzinę rozpoczęcia co 30 minut.');
  }
  return hours;
}

export function cancellationDeadline(start: Date) {
  const local = DateTime.fromJSDate(start).setZone(ZONE);
  const morning = local.hour >= 6 && (local.hour < 12 || (local.hour === 12 && local.minute === 0 && local.second === 0 && local.millisecond === 0));
  return morning ? local.startOf('day').minus({ milliseconds: 1 }).toJSDate() : local.minus({ hours: 8 }).toJSDate();
}

export function dayBounds(start: Date) {
  const day = DateTime.fromJSDate(start).setZone(ZONE).startOf('day');
  return { gte: day.toJSDate(), lt: day.plus({ days: 1 }).toJSDate() };
}
