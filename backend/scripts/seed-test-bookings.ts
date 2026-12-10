import 'reflect-metadata';
import 'dotenv/config';
import { DateTime } from 'luxon';
import { ConflictException } from '@nestjs/common';
import { Db } from '../src/db';
import { Scheduling, assertFree, audit } from '../src/scheduling';
import { AvailabilityPlans } from '../src/availability-plans';
import { OPEN_STATUSES, ZONE, dayBounds } from '../src/policy';

const db = new Db(), actorId = 'system:seed-test-bookings';
async function main() {
  if (process.env.NODE_ENV !== 'development') throw new Error('Test booking fixtures require development mode.');
  const summary = await db.$transaction(async tx => {
    const studentUser = await tx.user.findUnique({ where: { email: 'kursant.test@example.test' }, select: { id: true, active: true, verifiedAt: true, student: true } });
    const instructorUser = await tx.user.findUnique({ where: { email: 'instruktor.test@example.test' }, select: { id: true, active: true, verifiedAt: true, instructor: true, roles: { select: { role: { select: { permissions: true } } } } } });
    if (!studentUser?.student || !instructorUser?.instructor) throw new Error('Create the named test student and instructor accounts first.');
    for (const user of [studentUser, instructorUser]) {
      if (!await tx.audit.findFirst({ where: { actorId: 'system:create-test-accounts', action: 'test-account.created', targetId: user.id } })) throw new Error('The fixture email does not belong to a generated test account.');
      if (!user.active || !user.verifiedAt) throw new Error('A test account is inactive or unverified. Its settings were preserved.');
    }
    const student = studentUser.student, instructor = instructorUser.instructor;
    if (student.archivedAt || instructor.archivedAt || !student.bookingActive) throw new Error('A test profile is archived or booking access is suspended.');
    const now = DateTime.now().setZone(ZONE);
    const existing = await tx.booking.findMany({ where: { studentId: student.id, instructorId: instructor.id, start: { gt: now.toJSDate() }, status: { in: OPEN_STATUSES } }, orderBy: { start: 'asc' }, select: { id: true, start: true, end: true, hours: true, status: true } });
    if (process.argv.includes('--inspect')) {
      const balance = await tx.hourEntry.aggregate({ where: { studentId: student.id }, _sum: { delta: true } });
      const reserved = await tx.booking.aggregate({ where: { studentId: student.id, status: { in: OPEN_STATUSES } }, _sum: { hours: true } });
      return { inspect: true, balance: balance._sum.delta || 0, reserved: reserved._sum.hours || 0, existing };
    }
    if (existing.length >= 3) return { created: 0, bookings: existing.slice(0, 3) };
    const toCreate = 3 - existing.length;
    const balance = await tx.hourEntry.aggregate({ where: { studentId: student.id }, _sum: { delta: true } });
    const reserved = await tx.booking.aggregate({ where: { studentId: student.id, status: { in: OPEN_STATUSES } }, _sum: { hours: true } });
    if (Math.min(10 - (reserved._sum.hours || 0), (balance._sum.delta || 0) - (reserved._sum.hours || 0)) < toCreate * 2) throw new Error('Not enough booking allowance for the test lessons. No hours were credited or limits bypassed.');
    const vehicle = await tx.vehicle.upsert({ where: { plate: 'KARO-TEST-01' }, update: {}, create: { name: 'Toyota Yaris — test', plate: 'KARO-TEST-01' } });
    if (!vehicle.active) throw new Error('The test vehicle is archived. No settings were changed.');
    await tx.instructorVehicle.upsert({ where: { instructorId_vehicleId: { instructorId: instructor.id, vehicleId: vehicle.id } }, update: {}, create: { instructorId: instructor.id, vehicleId: vehicle.id } });
    const location = await tx.location.findFirst({ where: { name: 'Punkt testowy Karo', active: true } }) || await tx.location.create({ data: { name: 'Punkt testowy Karo', address: 'Miejsce demonstracyjne — do testów aplikacji' } });
    // Services share this one serializable transaction: either all fixtures are saved, or none.
    const scheduling = new Scheduling({ $transaction: (fn: any) => fn(tx) } as unknown as Db);
    const plans = new AvailabilityPlans(tx as unknown as Db, scheduling);
    const studentActor = { id: studentUser.id, permissions: [] };
    const instructorActor = { id: instructorUser.id, permissions: [...new Set(instructorUser.roles.flatMap(entry => entry.role.permissions))] };
    const setupActor = { id: actorId, permissions: ['calendar.all', 'availability.approve'] };
    const created = [];
    for (let offset = 1; offset < 30 && created.length < toCreate; offset++) {
      const day = now.startOf('day').plus({ days: offset });
      if (await tx.booking.findFirst({ where: { studentId: student.id, start: dayBounds(day.toJSDate()), status: { in: [...OPEN_STATUSES, 'SETTLED'] } } })) continue;
      for (const hour of [10, 14, 8, 12, 16]) {
        const start = day.set({ hour }), end = start.plus({ hours: 2 });
        try { await assertFree(tx, start.toJSDate(), end.toJSDate(), { studentId: student.id, instructorId: instructor.id, vehicleId: vehicle.id }); }
        catch (error) { if (error instanceof ConflictException) continue; throw error; }
        const covering = await tx.availability.findFirst({ where: { instructorId: instructor.id, status: 'APPROVED', start: { lte: start.toJSDate() }, end: { gte: end.toJSDate() } } });
        if (!covering) {
          const overlaps = await tx.availability.findFirst({ where: { instructorId: instructor.id, status: 'APPROVED', start: { lt: end.toJSDate() }, end: { gt: start.toJSDate() } } });
          if (overlaps) continue;
          const anyOnDay = await tx.availability.findFirst({ where: { instructorId: instructor.id, status: 'APPROVED', start: dayBounds(day.toJSDate()) } });
          await plans.propose(setupActor, { instructorId: instructor.id, dates: [day.toISODate()!], startTime: anyOnDay ? start.toFormat('HH:mm') : '08:00', endTime: anyOnDay ? end.toFormat('HH:mm') : '18:00' });
        }
        let booking = await scheduling.book(studentActor, { instructorId: instructor.id, locationId: location.id, start: start.toISO()!, end: end.toISO()! });
        if (created.length < 2 && booking.status === 'PENDING') booking = await scheduling.decide(instructorActor, booking.id, true);
        await audit(tx, actorId, 'test-booking.created', booking.id, { studentId: student.id, instructorId: instructor.id });
        created.push({ id: booking.id, start: booking.start, end: booking.end, hours: booking.hours, status: booking.status });
        break;
      }
    }
    if (created.length !== toCreate) throw new Error('Could not find enough conflict-free test dates; no fixtures were saved.');
    return { created: created.length, bookings: [...existing, ...created], vehicle: vehicle.name, location: location.name };
  }, { isolationLevel: 'Serializable', timeout: 30_000 });
  console.log(JSON.stringify(summary, null, 2));
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Test booking seed failed.'); process.exitCode = 1; }).finally(() => db.$disconnect());
