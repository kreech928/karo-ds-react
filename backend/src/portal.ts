import { BadRequestException, Body, Controller, DefaultValuePipe, ForbiddenException, Get, Header, Inject, Param, ParseIntPipe, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { DateTime } from 'luxon';
import { Db } from './db';
import { AuthRequest, SessionGuard } from './auth';
import { Scheduling } from './scheduling';
import { OPEN_STATUSES, ZONE } from './policy';
import { studentSummarySelect } from './student-profile';
import { PreferredLocationDto } from './dto';
const { archiveComment: _comment, archivedBy: _actor, refundAmountCents: _refund, ...studentPortalSelect } = studentSummarySelect;

@Controller('portal')
@UseGuards(SessionGuard)
export class PortalController {
  constructor(@Inject(Db) private db: Db, @Inject(Scheduling) private scheduling: Scheduling) {}

  @Patch('preferred-location')
  async setPreferredLocation(@Req() req: AuthRequest, @Body() input: PreferredLocationDto) {
    const where = { userId: req.actor.id, archivedAt: null };
    const student = await this.db.student.findFirst({ where, select: { id: true } });
    if (!student) throw new ForbiddenException();
    const location = await this.db.location.findFirst({ where: { id: input.locationId, active: true }, select: { id: true } });
    if (!location) throw new BadRequestException('Miejsce nie jest dostępne.');
    const result = await this.db.student.updateMany({ where, data: { preferredLocationId: location.id } });
    if (!result.count) throw new ForbiddenException();
    return { preferredLocationId: location.id };
  }

  @Patch('unavailable-days/:day')
  async setUnavailableDay(@Req() req: AuthRequest, @Param('day') day: string, @Body('unavailable') unavailable: boolean) {
    if (!req.actor.permissions.some(permission => ['calendar.own', 'calendar.all'].includes(permission))) throw new ForbiddenException();
    const date = DateTime.fromISO(day, { zone: ZONE });
    if (date.toISODate() !== day || day < DateTime.now().setZone(ZONE).toISODate()! || typeof unavailable !== 'boolean') {
      throw new BadRequestException('Wybierz prawidłowy dzień od dzisiaj.');
    }
    const instructor = await this.db.instructor.findFirst({ where: { userId: req.actor.id, archivedAt: null }, select: { id: true } });
    if (!instructor) throw new ForbiddenException();
    const key = { instructorId: instructor.id, day };
    if (unavailable) await this.db.instructorUnavailableDay.upsert({ where: { instructorId_day: key }, create: key, update: {} });
    else await this.db.instructorUnavailableDay.deleteMany({ where: key });
    return { day, unavailable };
  }

  @Get('completed-lessons')
  @Header('Cache-Control', 'no-store')
  async completedLessons(@Req() req: AuthRequest, @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number) {
    if (!Number.isSafeInteger(page) || page < 1 || page > Math.floor(Number.MAX_SAFE_INTEGER / 25)) {
      throw new BadRequestException('Nieprawidłowy numer strony.');
    }
    const items = await this.scheduling.list(req.actor, { offset: (page - 1) * 25 });
    return { items: items.slice(0, 25), hasNext: items.length > 25 };
  }

  @Get()
  async overview(@Req() req: AuthRequest) {
    const actor = req.actor;
    const user = await this.db.user.findUniqueOrThrow({ where: { id: actor.id }, select: {
      id: true, name: true, email: true, student: { select: { ...studentPortalSelect, preferredLocationId: true } }, instructor: { select: { id: true, autoAccept: true } },
      roles: { select: { role: { select: { name: true } } } },
    } });
    const now = new Date();
    const horizon = new Date(now.getTime() + 30 * 86_400_000);
    const all = actor.permissions.includes('calendar.all') || actor.permissions.includes('availability.approve');
    const [bookings, availability, busy, blocks, vehicles, locations, instructors, ledger, faults, unavailableDays, completedToday] = await Promise.all([
      this.scheduling.list(actor),
      this.db.availability.findMany({ where: { end: { gte: now }, start: { lte: horizon }, AND: [{ OR: [{ planId: null }, { status: 'APPROVED' }] }], ...(all ? {} : { OR: [{ status: 'APPROVED' }, ...(user.instructor && actor.permissions.includes('calendar.own') ? [{ instructorId: user.instructor.id }] : [])] }) }, orderBy: { start: 'asc' }, take: 2000 }),
      // Occupancy contains no student identity; it is only used to hide unavailable slots.
      this.db.booking.findMany({ where: { status: { in: OPEN_STATUSES }, end: { gte: now }, start: { lte: horizon } }, select: { start: true, end: true, instructorId: true, vehicleId: true }, take: 2000 }),
      this.db.vehicleBlock.findMany({ where: { end: { gte: now }, start: { lte: horizon } }, select: { start: true, end: true, vehicleId: true }, take: 500 }),
      this.db.vehicle.findMany({ where: { active: true }, include: { assignments: { select: { instructorId: true, instructor: { select: { user: { select: { name: true, active: true } } } } } } } }), this.db.location.findMany({ where: { active: true } }),
      this.db.instructor.findMany({ where: { user: { active: true }, archivedAt: null }, select: { id: true, vehicles: { select: { vehicleId: true } }, autoAccept: true, user: { select: { name: true, active: true } } } }),
      user.student ? this.db.hourEntry.findMany({ where: { studentId: user.student.id }, select: { id: true, delta: true, reason: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1000 }) : [],
      this.db.vehicleFault.findMany({ where: { closedAt: null, OR: [{ end: null }, { end: { gte: now } }] }, orderBy: { start: 'desc' } }),
      this.db.instructorUnavailableDay.findMany({
        where: {
          day: { gte: DateTime.fromJSDate(now, { zone: ZONE }).toISODate()!, ...(user.student ? { lte: DateTime.fromJSDate(horizon, { zone: ZONE }).toISODate()! } : {}) },
          ...(user.student ? {} : { instructorId: user.instructor?.id || '' }),
        },
        orderBy: { day: 'asc' },
      }),
      user.student ? [] : this.scheduling.list(actor, { day: now }),
    ]);
    const reserved = bookings.filter(b => OPEN_STATUSES.includes(b.status) && b.studentId === user.student?.id).reduce((n, b) => n + b.hours, 0);
    const balance = user.student ? await this.db.hourEntry.aggregate({ where: { studentId: user.student.id }, _sum: { delta: true } }) : null;
    const attended = user.student ? await this.db.booking.aggregate({ where: { studentId: user.student.id, status: 'SETTLED', ...(user.student.trainingStartedAt ? { start: { gte: user.student.trainingStartedAt } } : {}) }, _sum: { attended: true } }) : null;
    const faultWindows = faults.filter(f => !f.closedAt && (!f.end || f.end > now)).map(f => ({
      vehicleId: f.vehicleId, start: f.start, end: f.end || new Date('9999-12-31T00:00:00Z'),
    }));
    const availabilityRequests = all || (user.instructor && actor.permissions.includes('calendar.own')) ? await this.db.availabilityChange.findMany({
      where: { status: 'PENDING', plan: { instructor: { archivedAt: null, user: { active: true } }, ...(all ? {} : { instructorId: user.instructor!.id }) } },
      select: { id: true, action: true, plan: { select: { instructorId: true } } },
    }) : [];
    return {
      user: { ...user, roles: user.roles.map(r => r.role.name), permissions: actor.permissions },
      bookings, availability, availabilityRequests, busy, blocks: [...blocks, ...faultWindows], vehicles, locations, instructors: instructors.map(i => ({ ...i, vehicleIds: i.vehicles.map(v => v.vehicleId) })), ledger,
      faultWindows, unavailableDays, completedToday,
      faults: actor.permissions.includes('resources.manage') ? faults : [],
      summary: { balance: balance?._sum.delta || 0, reserved, reservable: Math.max(0, Math.min(10 - reserved, (balance?._sum.delta || 0) - reserved)), attended: attended?._sum.attended || 0 },
    };
  }
}
