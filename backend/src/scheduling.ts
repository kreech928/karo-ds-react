import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Booking } from '@prisma/client';
import { DateTime } from 'luxon';
import { Db } from './db';
import { Actor, requirePermission } from './auth';
import { BookingDto, SettlementDto, StaffCancelBookingDto, StaffCreateBookingDto, StaffEditBookingDto } from './dto';
import { bookingWindow, studentBookingWindow, cancellationDeadline, dayBounds, OPEN_STATUSES, ZONE } from './policy';

@Injectable()
export class Scheduling {
  constructor(@Inject(Db) private db: Db) {}

  async transact<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>, timeout = 5000): Promise<T> {
    try { return await this.db.$transaction(fn, { isolationLevel: 'Serializable', timeout }); }
    catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && ['P2034', 'P2004', 'P2002'].includes(e.code)) {
        throw new ConflictException('Termin lub saldo zmieniło się. Odśwież dane i spróbuj ponownie.');
      }
      throw e;
    }
  }

  async book(actor: Actor, input: BookingDto) {
    const start = parseTime(input.start), end = parseTime(input.end);
    const hours = studentBookingWindow(start, end, new Date());
    return this.transact(async tx => {
      const student = await tx.student.findUnique({ where: { userId: actor.id }, include: { user: { select: { active: true } } } });
      if (student && !student.user.active) throw new ForbiddenException('Konto użytkownika jest nieaktywne.');
      if (!student?.bookingActive || student.archivedAt) throw new ForbiddenException(student?.blockReason || 'Rezerwacje nie zostały aktywowane.');
      const instructor = await tx.instructor.findUnique({ where: { id: input.instructorId }, include: { user: true } });
      if (!instructor || !instructor.user.active || instructor.archivedAt) throw new BadRequestException('Instruktor nie jest dostępny.');
      const assignments = await tx.instructorVehicle.findMany({ where: { instructorId: instructor.id, vehicle: { active: true } }, orderBy: { vehicleId: 'asc' } });
      if (!assignments.length) throw new ConflictException('Instruktor nie ma przypisanych pojazdów.');
      const location = await tx.location.findUnique({ where: { id: input.locationId } });
      if (!location?.active) throw new BadRequestException('Miejsce nie jest dostępne.');
      await this.requireAvailableDay(tx, instructor.id, start);
      const reserved = await tx.booking.aggregate({ where: { studentId: student.id, status: { in: OPEN_STATUSES } }, _sum: { hours: true } });
      const pending = reserved._sum.hours || 0;
      if (pending + hours > 10) throw new ConflictException('Limit rezerwacji wynosi 10 godzin.');
      const balance = await tx.hourEntry.aggregate({ where: { studentId: student.id }, _sum: { delta: true } });
      if ((balance._sum.delta || 0) - pending < hours) throw new ConflictException('Za mało dostępnych godzin.');
      const sameDay = await tx.booking.findFirst({ where: { studentId: student.id, start: dayBounds(start), status: { in: [...OPEN_STATUSES, 'SETTLED'] } } });
      if (sameDay) throw new ConflictException('Dozwolona jest jedna jazda jednego dnia.');
      const vehicleId = await chooseVehicle(tx, assignments.map(a => a.vehicleId), start, end, student.id, instructor.id);
      const booking = await tx.booking.create({ data: { studentId: student.id, instructorId: instructor.id, vehicleId, locationId: location.id, start, end, hours, status: 'PENDING' } });
      await audit(tx, actor.id, 'booking.created', booking.id, { start: start.toISOString(), hours });
      return booking;
    });
  }

  async staffBookingStudents(actor: Actor, query: unknown) {
    await this.requireStaffCalendar(this.db, actor);
    if (typeof query !== 'string' || query.length > 100) throw new BadRequestException('Wpisz od 2 do 100 znaków wyszukiwania.');
    const search = query.trim();
    if (search.length < 2) return [];
    return this.db.student.findMany({
      where: {
        archivedAt: null,
        bookingActive: true,
        user: { active: true, OR: [{ name: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } }] },
      },
      orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
      take: 25,
      select: { id: true, preferredLocationId: true, user: { select: { name: true, email: true } } },
    });
  }

  async staffBookingSchedule(actor: Actor, studentId: string, instructorId: string, vehicleId: string) {
    const now = new Date();
    const horizon = new Date(now.getTime() + 30 * 86_400_000);
    const nearTerm = { start: { lt: new Date(horizon.getTime() + 2 * 3_600_000) }, end: { gt: now } };
    const window = { start: true, end: true, vehicleId: true } as const;
    return this.transact(async tx => {
      await this.requireStaffCalendar(tx, actor, instructorId);
      const student = await tx.student.findFirst({
        where: { id: studentId, archivedAt: null, bookingActive: true, user: { active: true } },
        select: { id: true },
      });
      if (!student) throw new NotFoundException('Kursant nie jest dostępny.');
      const assignment = await tx.instructorVehicle.findFirst({
        where: { instructorId, vehicleId, vehicle: { active: true }, instructor: { archivedAt: null, user: { active: true } } },
        select: { vehicleId: true },
      });
      if (!assignment) throw new BadRequestException('Wybierz aktywny pojazd przypisany do instruktora.');
      const [reserved, balance, bookings, busy, blocks, faults, unavailableDays] = await Promise.all([
        tx.booking.aggregate({ where: { studentId, status: { in: OPEN_STATUSES } }, _sum: { hours: true } }),
        tx.hourEntry.aggregate({ where: { studentId }, _sum: { delta: true } }),
        tx.booking.findMany({
          where: { studentId, status: { in: [...OPEN_STATUSES, 'SETTLED'] }, start: nearTerm.start, end: { gt: dayBounds(now).gte } },
          select: { id: true, studentId: true, start: true, end: true, hours: true, status: true },
        }),
        tx.booking.findMany({
          where: { ...nearTerm, status: { in: OPEN_STATUSES }, OR: [{ instructorId }, { vehicleId }] },
          select: { ...window, instructorId: true },
        }),
        tx.vehicleBlock.findMany({ where: { ...nearTerm, vehicleId }, select: window }),
        tx.vehicleFault.findMany({ where: faultOverlap(vehicleId, now, nearTerm.start.lt), select: window }),
        tx.instructorUnavailableDay.findMany({
          where: { instructorId, day: { gte: DateTime.fromJSDate(now, { zone: ZONE }).toISODate()!, lte: DateTime.fromJSDate(horizon, { zone: ZONE }).toISODate()! } },
        }),
      ]);
      const pending = reserved._sum.hours || 0;
      return {
        summary: { reservable: Math.max(0, Math.min(10, balance._sum.delta || 0) - pending) },
        bookings, busy, unavailableDays,
        blocks: [...blocks, ...faults.map(fault => ({ ...fault, end: fault.end ?? nearTerm.start.lt }))],
      };
    });
  }

  private async requireStaffCalendar(db: Prisma.TransactionClient, actor: Actor, instructorId?: string) {
    if (actor.permissions.includes('calendar.all')) return;
    requirePermission(actor, 'calendar.own');
    const instructor = await db.instructor.findFirst({
      where: { id: instructorId, userId: actor.id, archivedAt: null, user: { active: true } },
      select: { id: true },
    });
    if (!instructor) throw new ForbiddenException();
  }

  async bookByStaff(actor: Actor, input: StaffCreateBookingDto) {
    const all = actor.permissions.includes('calendar.all');
    if (!all) requirePermission(actor, 'calendar.own');
    const manual = input.manualOverride === true;
    if (manual) {
      requirePermission(actor, 'calendar.all');
      requirePermission(actor, 'booking.override');
    }
    const reason = input.reason?.trim() || null;
    if (!manual) studentBookingWindow(parseTime(input.start), parseTime(input.end), new Date());

    return this.transact(async tx => {
      await this.requireStaffCalendar(tx, actor, input.instructorId);
      const slot = await this.validateStaffSlot(tx, { studentId: input.studentId }, input, manual);
      if (manual) {
        await this.requireAvailableDay(tx, input.instructorId, slot.start);
        const lastMoment = new Date(slot.end.getTime() - 1);
        if (lastMoment >= dayBounds(slot.start).lt) await this.requireAvailableDay(tx, input.instructorId, lastMoment);
      }
      const booking = await tx.booking.create({ data: { ...slot, studentId: input.studentId, status: 'CONFIRMED' } });
      await audit(tx, actor.id, 'booking.staff-created', booking.id, { reason, manualOverride: manual, ...this.snapshot(booking) });
      return booking;
    });
  }

  private async requireAvailableDay(tx: Prisma.TransactionClient, instructorId: string, start: Date) {
    const day = DateTime.fromJSDate(start, { zone: ZONE }).toISODate()!;
    if (await tx.instructorUnavailableDay.findUnique({ where: { instructorId_day: { instructorId, day } } })) {
      throw new ConflictException('Instruktor jest niedostępny w tym dniu.');
    }
  }

  async list(actor: Actor, completed?: { day: Date } | { offset: number }) {
    const instructor = await this.db.instructor.findUnique({ where: { userId: actor.id } });
    const scope = actor.permissions.includes('calendar.all') ? {} : {
      OR: [{ student: { userId: actor.id } }, ...(actor.permissions.includes('calendar.own') && instructor ? [{ instructorId: instructor.id }] : [])],
    };
    const byDay = completed && 'day' in completed;
    const bookings = await this.db.booking.findMany({
      where: {
        ...scope,
        ...(completed ? { status: 'SETTLED', attended: { gt: 0 } } : {}),
        ...(byDay ? { end: dayBounds(completed.day) } : {}),
      },
      orderBy: completed ? [{ end: 'desc' }, { id: 'desc' }] : { start: 'desc' },
      ...(!completed ? { take: 200 } : 'offset' in completed ? { take: 26, skip: completed.offset } : {}),
      include: { location: true, vehicle: true, instructor: { select: { userId: true, user: { select: { name: true } } } }, student: { select: { user: { select: { name: true } } } }, reschedules: { where: { status: 'PENDING', expiresAt: { gt: new Date() } }, take: 1, select: { id: true, start: true, end: true, hours: true, reason: true, expiresAt: true, instructor: { select: { user: { select: { name: true } } } }, vehicle: { select: { name: true } }, location: { select: { name: true } } } } }
    });
    const reasonActions: Record<string, string> = { SETTLED: 'booking.settled', CANCELLED: 'booking.staff-cancelled', REJECTED: 'booking.rejected' };
    const targets = bookings.filter(booking => reasonActions[booking.status]).map(booking => booking.id);
    const reasons = targets.length ? await this.db.audit.findMany({
      where: { targetId: { in: targets }, action: { in: Object.values(reasonActions) } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], distinct: ['targetId', 'action'],
      select: { targetId: true, action: true, data: true },
    }) : [];
    return bookings.map(booking => {
      const action = reasonActions[booking.status];
      const entry = reasons.find(item => item.targetId === booking.id && item.action === action);
      const payload = entry?.data as { reason?: unknown; after?: { reason?: unknown } } | null | undefined;
      const reason = action === 'booking.settled' ? payload?.after?.reason : payload?.reason;
      // Expose only the latest public lesson reason, never raw audit data or actor IDs.
      return { ...booking, reason: typeof reason === 'string' && reason.trim() ? reason : null };
    });

  }

  async decide(actor: Actor, id: string, accept: boolean, reason?: string) {
    if (reason !== undefined && (typeof reason !== 'string' || reason.length > 500)) {
      throw new BadRequestException('Uzasadnienie może mieć maksymalnie 500 znaków.');
    }
    return this.transact(async tx => {
      const b = await this.staffBooking(tx, actor, id, 'calendar');
      if (b.status !== 'PENDING') throw new ConflictException('Rezerwacja nie oczekuje na decyzję.');
      if (b.start <= new Date()) throw new ConflictException('Termin rozpoczęcia już minął.');
      if (accept && await tx.vehicleFault.findFirst({ where: faultOverlap(b.vehicleId, b.start, b.end) })) throw new ConflictException('Pojazd ma zgłoszoną awarię w terminie jazdy.');
      const updated = await tx.booking.update({ where: { id }, data: { status: accept ? 'CONFIRMED' : 'REJECTED', version: { increment: 1 } } });
      await audit(tx, actor.id, accept ? 'booking.accepted' : 'booking.rejected', id, !accept && reason?.trim() ? { reason: reason.trim() } : {});
      return updated;
    });
  }

  async cancel(actor: Actor, id: string) {
    return this.transact(async tx => {
      const b = await tx.booking.findUnique({ where: { id }, include: { student: true } });
      if (!b) throw new NotFoundException();
      if (b.student.userId !== actor.id) throw new ForbiddenException();
      if (!OPEN_STATUSES.includes(b.status)) throw new ConflictException('Nie można anulować tego terminu.');
      if (new Date() > cancellationDeadline(b.start)) throw new ConflictException('Minął termin anulowania. Skontaktuj się z instruktorem.');
      await this.closeProposals(tx, id, actor.id);
      const updated = await tx.booking.update({ where: { id }, data: { status: 'CANCELLED', version: { increment: 1 } } });
      await audit(tx, actor.id, 'booking.cancelled', id, {});
      return updated;
    });
  }

  async settle(actor: Actor, id: string, input: SettlementDto) {
    return this.transact(async tx => {
      const b = await this.staffBooking(tx, actor, id, 'settlement');
      this.assertVersion(b, input.expectedVersion);
      if (!['CONFIRMED', 'SETTLED'].includes(b.status) || b.end > new Date()) throw new ConflictException('Jazda nie może być jeszcze rozliczona.');
      return this.recordSettlement(tx, b, actor.id, input);
    });
  }

  async autoSettle(id: string, cutoff: Date) {
    return this.transact(async tx => {
      const booking = await tx.booking.findUnique({ where: { id } });
      if (!booking || booking.status !== 'CONFIRMED' || booking.end > cutoff) return null;
      return this.recordSettlement(tx, booking, 'system:auto-settlement', {
        attended: booking.hours,
        chargedAbsence: 0,
        reason: 'Automatycznie uznano jazdę za odbytą po upływie terminu.',
      });
    });
  }

  private async recordSettlement(tx: Prisma.TransactionClient, booking: Booking, actorId: string, input: SettlementDto) {
    const charged = input.attended + input.chargedAbsence;
    if (charged > booking.hours) throw new BadRequestException('Rozliczenie przekracza czas rezerwacji.');
    const id = booking.id;
    const updated = await tx.booking.update({ where: { id }, data: { status: 'SETTLED', attended: input.attended, charged, outcome: input.attended > 0 ? 'COMPLETED' : 'NOT_HELD', version: { increment: 1 } } });
    // Corrections append the difference to the existing ledger.
    const delta = booking.charged - charged;
    const reason = input.reason?.trim() || '';
    if (delta) await tx.hourEntry.create({ data: { studentId: booking.studentId, delta, reason, actorId, bookingId: id } });
    await this.closeProposals(tx, id, actorId);
    await audit(tx, actorId, 'booking.settled', id, { before: { attended: booking.attended, charged: booking.charged }, after: { ...input, reason: reason || null } });
    return updated;
  }

  async manage(actor: Actor, id: string) {
    return this.transact(async tx => {
      const scope = actor.permissions.includes('calendar.all') ? 'calendar' : actor.permissions.includes('settlement.all') ? 'settlement' : actor.permissions.includes('calendar.own') ? 'calendar' : 'settlement';
      const b = await this.staffBooking(tx, actor, id, scope);
      const own = b.instructor.userId === actor.id;
      const canCalendar = actor.permissions.includes('calendar.all') || (own && actor.permissions.includes('calendar.own'));
      const canSettle = actor.permissions.includes('settlement.all') || (own && actor.permissions.includes('settlement.own'));
      const booking = await tx.booking.findUniqueOrThrow({ where: { id }, select: { id: true, start: true, end: true, hours: true, status: true, version: true, outcome: true, attended: true, charged: true, instructorId: true, vehicleId: true, locationId: true, student: { select: { user: { select: { name: true } } } } } });
      const proposal = await tx.bookingReschedule.findFirst({ where: { bookingId: id, status: 'PENDING', expiresAt: { gt: new Date() } }, select: { id: true, start: true, end: true, hours: true, reason: true } });
      const instructors = canCalendar ? await tx.instructor.findMany({ where: { archivedAt: null, user: { active: true }, ...(actor.permissions.includes('calendar.all') ? {} : { id: b.instructorId }) }, select: { id: true, user: { select: { name: true } } } }) : [];
      const vehicles = canCalendar ? await tx.vehicle.findMany({ where: { active: true, assignments: { some: { instructorId: { in: instructors.map(item => item.id) } } } }, select: { id: true, name: true, assignments: { select: { instructorId: true } } } }) : [];
      const locations = canCalendar ? await tx.location.findMany({ where: { active: true }, select: { id: true, name: true } }) : [];
      return { booking, proposal, instructors, vehicles: vehicles.map(vehicle => ({ id: vehicle.id, name: vehicle.name, instructorIds: vehicle.assignments.map(item => item.instructorId) })), locations, canCalendar, canSettle };
    });
  }

  async cancelByStaff(actor: Actor, id: string, input: StaffCancelBookingDto) {
    return this.transact(async tx => {
      const b = await this.staffBooking(tx, actor, id, 'calendar');
      this.assertVersion(b, input.expectedVersion);
      if (!OPEN_STATUSES.includes(b.status)) throw new ConflictException('Nie można anulować tego terminu.');
      if (b.status === 'CONFIRMED' && b.start <= new Date()) throw new ConflictException('Rozpoczętą jazdę rozlicz jako odbytą lub nieodbytą.');
      await this.closeProposals(tx, id, actor.id);
      const result = await tx.booking.update({ where: { id }, data: { status: 'CANCELLED', version: { increment: 1 } } });
      await audit(tx, actor.id, 'booking.staff-cancelled', id, { reason: input.reason?.trim() || null, before: { status: b.status, start: b.start.toISOString(), hours: b.hours } });
      return result;
    });
  }

  async editByStaff(actor: Actor, id: string, input: StaffEditBookingDto) {
    return this.transact(async tx => {
      const b = await this.staffBooking(tx, actor, id, 'calendar');
      this.assertVersion(b, input.expectedVersion);
      if (!OPEN_STATUSES.includes(b.status) || b.start <= new Date()) throw new ConflictException('Można edytować wyłącznie przyszłe, nierozliczone jazdy.');
      if (input.instructorId !== b.instructorId && !actor.permissions.includes('calendar.all')) throw new ForbiddenException('Zmiana instruktora wymaga zarządzania całym kalendarzem.');
      const pending = await tx.bookingReschedule.findFirst({ where: { bookingId: id, status: 'PENDING', expiresAt: { gt: new Date() } } });
      if ((pending?.id || null) !== (input.expectedProposalId || null)) throw new ConflictException('Propozycja zmiany jazdy jest nieaktualna. Odśwież dane.');
      const manual = actor.permissions.includes('booking.override');
      const next = await this.validateStaffSlot(tx, b, input, manual);
      if (b.start.getTime() === next.start.getTime() && b.end.getTime() === next.end.getTime() && b.instructorId === next.instructorId && b.vehicleId === next.vehicleId && b.locationId === next.locationId) throw new BadRequestException('Nie wprowadzono zmian jazdy.');
      await this.closeProposals(tx, id, actor.id);
      if (b.status === 'CONFIRMED') {
        const proposal = await tx.bookingReschedule.create({ data: { ...next, bookingId: id, basedOnVersion: b.version, manualOverride: manual, reason: input.reason?.trim() || '', requestedBy: actor.id, expiresAt: new Date(Math.min(b.start.getTime(), next.start.getTime())) } });
        await audit(tx, actor.id, 'booking.reschedule-proposed', id, { proposalId: proposal.id, reason: proposal.reason || null, before: this.snapshot(b), proposed: this.snapshot(next) });
        return { proposal: true, id: proposal.id };
      }
      const updated = await tx.booking.update({ where: { id }, data: { ...next, version: { increment: 1 } } });
      await audit(tx, actor.id, 'booking.edited', id, { reason: input.reason?.trim() || null, before: this.snapshot(b), after: this.snapshot(updated) });
      return { proposal: false, id };
    });
  }

  async decideReschedule(actor: Actor, bookingId: string, proposalId: string, accept: boolean) {
    return this.transact(async tx => {
      const b = await tx.booking.findUnique({ where: { id: bookingId }, include: { student: true } });
      if (!b) throw new NotFoundException();
      if (b.student.userId !== actor.id) throw new ForbiddenException();
      const proposal = await tx.bookingReschedule.findFirst({ where: { id: proposalId, bookingId, status: 'PENDING' } });
      if (!proposal || b.status !== 'CONFIRMED' || proposal.basedOnVersion !== b.version) throw new ConflictException('Propozycja zmiany jazdy jest nieaktualna. Odśwież dane.');
      if (accept) {
        if (proposal.expiresAt <= new Date() || b.start <= new Date()) throw new ConflictException('Propozycja zmiany jazdy wygasła.');
        const next = await this.validateStaffSlot(tx, b, { ...proposal, start: proposal.start.toISOString(), end: proposal.end.toISOString() }, proposal.manualOverride);
        await tx.booking.update({ where: { id: bookingId }, data: { ...next, version: { increment: 1 } } });
        await audit(tx, actor.id, 'booking.reschedule-accepted', bookingId, { proposalId, before: this.snapshot(b), after: this.snapshot(next) });
      } else await audit(tx, actor.id, 'booking.reschedule-rejected', bookingId, { proposalId });
      return tx.bookingReschedule.update({ where: { id: proposalId }, data: { status: accept ? 'ACCEPTED' : 'REJECTED', decidedBy: actor.id, decidedAt: new Date() } });
    });
  }

  private assertVersion(booking: { version: number }, expected?: number) {
    if (expected !== undefined && booking.version !== expected) throw new ConflictException('Jazda zmieniła się. Zamknij okno i odśwież dane.');
  }
  private snapshot(booking: { start: Date; end: Date; hours: number; instructorId: string; vehicleId: string; locationId: string }) {
    return { start: booking.start.toISOString(), end: booking.end.toISOString(), hours: booking.hours, instructorId: booking.instructorId, vehicleId: booking.vehicleId, locationId: booking.locationId };
  }
  private async closeProposals(tx: Prisma.TransactionClient, bookingId: string, actorId: string) {
    await tx.bookingReschedule.updateMany({ where: { bookingId, status: 'PENDING' }, data: { status: 'CANCELLED', decidedBy: actorId, decidedAt: new Date() } });
  }
  private async validateStaffSlot(tx: Prisma.TransactionClient, original: { id?: string; studentId: string }, input: { start: string; end: string; instructorId: string; vehicleId: string; locationId: string }, manual: boolean) {
    const start = parseTime(input.start), end = parseTime(input.end), hours = bookingWindow(start, end, new Date(), manual);
    if (start <= new Date()) throw new BadRequestException('Wybierz przyszły termin jazdy.');
    const student = await tx.student.findUnique({ where: { id: original.studentId }, include: { user: { select: { active: true } } } });
    if (!student) throw new NotFoundException('Kursant nie jest dostępny.');
    if (!student.user.active || !student.bookingActive || student.archivedAt) throw new ForbiddenException('Rezerwacje nie zostały aktywowane.');
    const instructor = await tx.instructor.findUnique({ where: { id: input.instructorId }, include: { user: { select: { active: true } } } });
    if (!instructor || instructor.archivedAt || !instructor.user.active) throw new BadRequestException('Instruktor nie jest dostępny.');
    const assignment = await tx.instructorVehicle.findFirst({ where: { instructorId: input.instructorId, vehicleId: input.vehicleId, vehicle: { active: true } } });
    if (!assignment) throw new BadRequestException('Wybierz aktywny pojazd przypisany do instruktora.');
    if (!await tx.location.findFirst({ where: { id: input.locationId, active: true } })) throw new BadRequestException('Miejsce nie jest dostępne.');
    if (!manual) await this.requireAvailableDay(tx, input.instructorId, start);
    const excludeCurrent = original.id ? { id: { not: original.id } } : {};
    const reserved = await tx.booking.aggregate({ where: { studentId: original.studentId, ...excludeCurrent, status: { in: OPEN_STATUSES } }, _sum: { hours: true } });
    const balance = await tx.hourEntry.aggregate({ where: { studentId: original.studentId }, _sum: { delta: true } });
    if ((reserved._sum.hours || 0) + hours > 10) throw new ConflictException('Limit rezerwacji wynosi 10 godzin.');
    if ((balance._sum.delta || 0) - (reserved._sum.hours || 0) < hours) throw new ConflictException('Za mało dostępnych godzin.');
    if (await tx.booking.findFirst({ where: { studentId: original.studentId, ...excludeCurrent, status: { in: [...OPEN_STATUSES, 'SETTLED'] }, start: dayBounds(start) } })) throw new ConflictException('Dozwolona jest jedna jazda jednego dnia.');
    await assertFree(tx, start, end, { studentId: original.studentId, instructorId: input.instructorId, vehicleId: input.vehicleId, excludeBookingId: original.id });
    return { start, end, hours, instructorId: input.instructorId, vehicleId: input.vehicleId, locationId: input.locationId };
  }

  private async staffBooking(tx: Prisma.TransactionClient, actor: Actor, id: string, scope: string) {
    const b = await tx.booking.findUnique({ where: { id }, include: { instructor: true } });
    if (!b) throw new NotFoundException();
    if (!actor.permissions.includes(`${scope}.all`)) {
      requirePermission(actor, `${scope}.own`);
      if (b.instructor.userId !== actor.id) throw new ForbiddenException();
    }
    return b;
  }
}

export function parseTime(value: string) {
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(value)) throw new BadRequestException('Data musi zawierać strefę czasową.');
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new BadRequestException('Nieprawidłowa data.');
  return date;
}
export async function assertFree(tx: Prisma.TransactionClient, start: Date, end: Date, resource: { studentId?: string; instructorId?: string; vehicleId: string; excludeBookingId?: string }) {
  const conflict = await tx.booking.findFirst({ where: { ...(resource.excludeBookingId ? { id: { not: resource.excludeBookingId } } : {}), status: { in: OPEN_STATUSES }, start: { lt: end }, end: { gt: start }, OR: [{ vehicleId: resource.vehicleId }, ...(resource.studentId ? [{ studentId: resource.studentId }] : []), ...(resource.instructorId ? [{ instructorId: resource.instructorId }] : [])] } });
  const block = await tx.vehicleBlock.findFirst({ where: { vehicleId: resource.vehicleId, start: { lt: end }, end: { gt: start } } });
  const fault = await tx.vehicleFault.findFirst({ where: faultOverlap(resource.vehicleId, start, end) });
  if (fault) throw new ConflictException('Pojazd ma zgłoszoną awarię w tym terminie.');
  if (conflict || block) throw new ConflictException('Kursant, instruktor lub pojazd jest zajęty.');
}
export function faultOverlap(vehicleId: string, start: Date, end: Date) {
  return { vehicleId, closedAt: null, start: { lt: end }, OR: [{ end: null }, { end: { gt: start } }] };
}
export async function chooseVehicle(tx: Prisma.TransactionClient, vehicleIds: string[], start: Date, end: Date, studentId: string, instructorId: string) {
  for (const vehicleId of vehicleIds) {
    try {
      await assertFree(tx, start, end, { vehicleId, studentId, instructorId });
      return vehicleId;
    } catch (error) {
      if (!(error instanceof ConflictException)) throw error;
    }
  }
  throw new ConflictException('Brak wolnego pojazdu lub kursant/instruktor jest zajęty w tym terminie.');
}
export async function audit(tx: Prisma.TransactionClient, actorId: string, action: string, targetId: string, data: Prisma.InputJsonValue) {
  return tx.audit.create({ data: { actorId, action, targetId, data } });
}
