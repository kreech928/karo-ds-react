import 'reflect-metadata';
import 'dotenv/config';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DateTime } from 'luxon';
import { randomUUID } from 'node:crypto';
import { Db } from '../src/db';
import { Scheduling } from '../src/scheduling';

test('PostgreSQL: concurrent conflicts, reservation budget, resource blocks and settlement corrections', { skip: process.env.RUN_DB_TESTS !== '1' }, async () => {
  // Run exclusively against a disposable test database after migrations.
  const db = new Db();
  const service = new Scheduling(db);
  const tag = randomUUID();
  try {
    await db.$connect();
    const staff = await db.user.create({ data: { email: `staff-${tag}@example.test`, name: 'Test instructor', passwordHash: 'not-a-login-hash' } });
    const vehicle = await db.vehicle.create({ data: { name: 'Test', plate: tag } });
    const instructor = await db.instructor.create({ data: { userId: staff.id, vehicles: { create: { vehicleId: vehicle.id } }, autoAccept: true } });
    const location = await db.location.create({ data: { name: 'Test place', address: 'Test address' } });
    const start = DateTime.now().setZone('Europe/Warsaw').plus({ days: 2 }).startOf('day').set({ hour: 8 });
    const makeStudent = async (n: number, credit: number) => {
      const user = await db.user.create({ data: { email: `${n}-${tag}@example.test`, name: 'Test student', passwordHash: 'not-a-login-hash', student: { create: { courseType: 'FULL', bookingActive: true } } }, include: { student: true } });
      await db.hourEntry.create({ data: { studentId: user.student!.id, delta: credit, reason: 'Test credit', actorId: staff.id } });
      return { actor: { id: user.id, permissions: [] }, studentId: user.student!.id };
    };
    const a = await makeStudent(1, 30), b = await makeStudent(2, 30);
    const input = (day: number, hours: number) => ({ instructorId: instructor.id, locationId: location.id, start: start.plus({ days: day }).toISO()!, end: start.plus({ days: day, hours }).toISO()! });
    const results = await Promise.allSettled([service.book(a.actor, input(0, 2)), service.book(b.actor, input(0, 2))]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1, 'only one concurrent reservation may win');
    const winner = results[0].status === 'fulfilled' ? a : b;
    for (let day = 1; day < 5; day++) {
      assert.equal((await service.book(winner.actor, input(day, 2))).status, 'PENDING');
    }
    await assert.rejects(service.book(winner.actor, input(5, 1)), /10 godzin/);

    // Pending bookings count against the limit, even after scheduled start.
    const c = await makeStudent(3, 1);
    const blockedDay = start.plus({ days: 5 });
    await db.instructorUnavailableDay.create({ data: { instructorId: instructor.id, day: blockedDay.toISODate()! } });
    await assert.rejects(service.book(c.actor, input(5, 1)), /niedostępny/);
    await assert.rejects(service.book(c.actor, input(6, 2)), /Za mało/);
    await db.vehicleBlock.create({ data: { vehicleId: vehicle.id, start: start.plus({ days: 6 }).toJSDate(), end: start.plus({ days: 6, hours: 4 }).toJSDate(), reason: 'WORD' } });
    await assert.rejects(service.book(c.actor, input(6, 1)), /zajęty/);

    const pastStart = start.minus({ days: 5 }).toJSDate();
    const past = await db.booking.create({ data: { studentId: c.studentId, instructorId: instructor.id, vehicleId: vehicle.id, locationId: location.id, start: pastStart, end: new Date(pastStart.getTime() + 4 * 3_600_000), hours: 4, status: 'CONFIRMED' } });
    const teacher = { id: staff.id, permissions: ['settlement.own'] };
    await service.settle(teacher, past.id, { attended: 1, chargedAbsence: 1, reason: 'Partial attendance' });
    await service.settle(teacher, past.id, { attended: 1, chargedAbsence: 0, reason: 'Correct absence charge' });
    const balance = await db.hourEntry.aggregate({ where: { studentId: c.studentId }, _sum: { delta: true } });
    assert.equal(balance._sum.delta, 0);
    assert.equal(await db.audit.count({ where: { targetId: past.id, action: 'booking.settled' } }), 2);
    await assert.rejects(service.settle({ id: randomUUID(), permissions: ['settlement.own'] }, past.id, { attended: 1, chargedAbsence: 0, reason: 'Unauthorized correction' }));
  } finally { await db.$disconnect(); }
});
