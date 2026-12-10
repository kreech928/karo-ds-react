import { Controller, DefaultValuePipe, Get, Header, Inject, Injectable, NotFoundException, Param, ParseIntPipe, ParseUUIDPipe, Post, Query, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DateTime } from 'luxon';
import { Actor, AuthRequest, SessionGuard } from './auth';
import { Db } from './db';

const bookingTitles: Record<string, string> = {
  'booking.created': 'Nowa rezerwacja jazdy', 'booking.accepted': 'Rezerwacja jazdy potwierdzona',
  'booking.staff-created': 'Szkoła dodała potwierdzoną jazdę',
  'booking.rejected': 'Rezerwacja jazdy odrzucona', 'booking.cancelled': 'Jazda anulowana przez kursanta',
  'booking.staff-cancelled': 'Jazda odwołana przez szkołę', 'booking.edited': 'Zmieniono rezerwację jazdy',
  'booking.settled': 'Zapisano rozliczenie jazdy', 'booking.reschedule-accepted': 'Kursant zaakceptował zmianę jazdy',
  'booking.reschedule-rejected': 'Kursant odrzucił zmianę jazdy', 'booking.closed_on_student_archive': 'Rezerwacja zamknięta po archiwizacji',
};
const when = (start: Date, end: Date) => `${DateTime.fromJSDate(start).setZone('Europe/Warsaw').toFormat('dd.MM.yyyy HH:mm')}–${DateTime.fromJSDate(end).setZone('Europe/Warsaw').toFormat('HH:mm')}`;

@Injectable()
export class Notifications {
  constructor(@Inject(Db) private db: Db) {}

  // Reconcile committed business state on polling. This also picks up pending work
  // created before notifications were installed, without changing audit history.
  async sync(actor: Actor) {
    const now = new Date(), since = new Date(now.getTime() - 30 * 86400000);
    const calendarAll = actor.permissions.includes('calendar.all'), own = actor.permissions.includes('calendar.own');
    const settlementAll = actor.permissions.includes('settlement.all'), settlementOwn = actor.permissions.includes('settlement.own');
    const all = calendarAll || settlementAll;
    const bookings = await this.db.booking.findMany({
      where: all ? {} : { OR: [{ student: { userId: actor.id } }, ...((own || settlementOwn) ? [{ instructor: { userId: actor.id } }] : [])] },
      orderBy: { start: 'desc' }, take: 2000,
      select: { id: true, status: true, version: true, start: true, end: true, createdAt: true, instructor: { select: { userId: true, user: { select: { name: true } } } }, student: { select: { userId: true, user: { select: { name: true } } } }, reschedules: { where: { status: 'PENDING', expiresAt: { gt: now } }, select: { id: true, start: true, end: true, createdAt: true } } },
    });
    const rows: Prisma.NotificationCreateManyInput[] = [];
    const add = (key: string, title: string, message: string, createdAt: Date, actionRequired = false, destination = 'calendar') => rows.push({ userId: actor.id, eventKey: key, title, message, createdAt, actionRequired, destination });
    for (const booking of bookings) {
      const detail = `${booking.student.user.name} · ${booking.instructor.user.name} · ${when(booking.start, booking.end)}`;
      if (booking.status === 'PENDING' && booking.start > now && (calendarAll || (own && booking.instructor.userId === actor.id))) add(`task:booking:${booking.id}:${booking.version}`, 'Jazda czeka na potwierdzenie', detail, booking.createdAt, true);
      if (booking.status === 'CONFIRMED' && booking.end <= now && (settlementAll || (settlementOwn && booking.instructor.userId === actor.id))) add(`task:settlement:${booking.id}`, 'Jazda czeka na rozliczenie', detail, booking.end, true, 'history');
      if (booking.status === 'CONFIRMED' && booking.student.userId === actor.id) for (const proposal of booking.reschedules) add(`task:proposal:${proposal.id}`, 'Propozycja zmiany jazdy', `${booking.instructor.user.name} · ${when(proposal.start, proposal.end)}`, proposal.createdAt, true);
    }
    if (actor.permissions.includes('availability.approve')) {
      const requests = await this.db.availabilityChange.findMany({ where: { status: 'PENDING', plan: { instructor: { archivedAt: null, user: { active: true } } } }, select: { id: true, action: true, dates: true, startTime: true, endTime: true, createdAt: true, plan: { select: { instructor: { select: { user: { select: { name: true } } } } } } } });
      const labels: Record<string, string> = { CREATE: 'Dyspozycyjność czeka na zatwierdzenie', UPDATE: 'Zmiana dyspozycyjności czeka na zatwierdzenie', DELETE: 'Usunięcie dyspozycyjności czeka na zatwierdzenie' };
      for (const request of requests) add(`task:availability:${request.id}`, labels[request.action] || labels.CREATE, `${request.plan.instructor.user.name} · ${[...request.dates].sort().join(', ')} · ${request.startTime}–${request.endTime}`, request.createdAt, true);
      const legacy = await this.db.availability.findMany({ where: { planId: null, status: 'PENDING', end: { gt: now }, instructor: { archivedAt: null, user: { active: true } } }, select: { id: true, start: true, end: true, instructor: { select: { user: { select: { name: true } } } } } });
      for (const item of legacy) add(`task:legacy:${item.id}`, labels.CREATE, `${item.instructor.user.name} · ${when(item.start, item.end)}`, now, true);
    }
    if (own) {
      const results = await this.db.availabilityChange.findMany({ where: { status: { in: ['APPROVED', 'REJECTED'] }, decidedAt: { gte: since }, plan: { instructor: { userId: actor.id } } }, select: { id: true, status: true, dates: true, startTime: true, endTime: true, decidedAt: true } });
      for (const result of results) add(`availability:${result.id}:${result.status}`, result.status === 'APPROVED' ? 'Dyspozycyjność zatwierdzona' : 'Dyspozycyjność odrzucona', `${[...result.dates].sort().join(', ')} · ${result.startTime}–${result.endTime}`, result.decidedAt!);
    }
    const events = bookings.length ? await this.db.audit.findMany({ where: { targetId: { in: bookings.map(booking => booking.id) }, action: { in: Object.keys(bookingTitles) }, createdAt: { gte: since }, actorId: { not: actor.id } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 300, select: { id: true, targetId: true, action: true, createdAt: true } }) : [];
    for (const event of events) {
      const booking = bookings.find(item => item.id === event.targetId)!;
      add(`event:${event.id}`, bookingTitles[event.action], `${booking.student.user.name} · ${booking.instructor.user.name} · ${when(booking.start, booking.end)}`, event.createdAt, false, ['booking.settled', 'booking.staff-cancelled', 'booking.cancelled', 'booking.rejected', 'booking.closed_on_student_archive'].includes(event.action) ? 'history' : 'calendar');
    }
    // Serialize inbox writes; duplicate event keys preserve read and resolution state.
    await this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${actor.id}))::text`;
      if (rows.length) await tx.notification.createMany({ data: rows, skipDuplicates: true });
      await tx.notification.updateMany({ where: { userId: actor.id, actionRequired: true, resolvedAt: null, eventKey: { notIn: rows.filter(row => row.actionRequired).map(row => row.eventKey) } }, data: { resolvedAt: now, readAt: now } });
    });
  }

  async list(actor: Actor, page = 1) {
    if (page < 1 || page > 10000) throw new BadRequestException('Nieprawidłowa strona.');
    await this.sync(actor);
    const where = { userId: actor.id };
    const [items, unread, total] = await Promise.all([
      this.db.notification.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * 30, take: 30, select: { id: true, title: true, message: true, destination: true, actionRequired: true, createdAt: true, readAt: true, resolvedAt: true } }),
      this.db.notification.count({ where: { ...where, readAt: null } }), this.db.notification.count({ where }),
    ]);
    return { items, unread, page, pages: Math.max(1, Math.ceil(total / 30)) };
  }
  async read(actor: Actor, id?: string) {
    const result = await this.db.notification.updateMany({ where: { userId: actor.id, ...(id ? { id } : {}), readAt: null }, data: { readAt: new Date() } });
    if (id && !result.count && !await this.db.notification.findFirst({ where: { id, userId: actor.id }, select: { id: true } })) throw new NotFoundException();
    return { ok: true };
  }
}

@Controller('notifications') @UseGuards(SessionGuard)
export class NotificationsController {
  constructor(@Inject(Notifications) private notifications: Notifications) {}
  @Get() @Header('Cache-Control', 'no-store') list(@Req() req: AuthRequest, @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number) { return this.notifications.list(req.actor, page); }
  @Post('read-all') all(@Req() req: AuthRequest) { return this.notifications.read(req.actor); }
  @Post(':id/read') read(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) { return this.notifications.read(req.actor, id); }
}
