import 'reflect-metadata';
import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
import { Db } from '../src/db';
import { Scheduling } from '../src/scheduling';
import { AvailabilityPlans, availabilityRanges } from '../src/availability-plans';

const db = new Db();
async function main() {
  if (process.env.NODE_ENV !== 'development') throw new Error('Availability checks require development mode.');
  const tag = randomUUID(), teacherId = randomUUID(), studentUserId = randomUUID();
  const scheduling = new Scheduling(db), service = new AvailabilityPlans(db, scheduling);
  const teacher = { id: teacherId, permissions: ['calendar.own'] };
  const admin = { id: `availability-check:${tag}`, permissions: ['availability.approve', 'calendar.all'] };
  let instructorId: string | undefined, studentId: string | undefined, vehicleId: string | undefined, locationId: string | undefined;
  try {
    const fixture = await db.user.create({ data: { id: teacherId, email: `availability-${tag}@example.test`, name: 'Availability check', passwordHash: 'not-a-login', instructor: { create: {} } }, select: { instructor: { select: { id: true } } } });
    instructorId = fixture.instructor!.id;
    const day = DateTime.now().setZone('Europe/Warsaw').plus({ days: 2 }).startOf('day');
    const input = { instructorId, dates: [day.toISODate()!, day.plus({ days: 1 }).toISODate()!], startTime: '08:00', endTime: '16:00' };
    const created = await service.propose(teacher, input);
    const planId = created.planId;
    assert.equal(created.status, 'PENDING');
    assert.equal(await db.availability.count({ where: { planId, status: 'APPROVED' } }), 0);
    await assert.rejects(service.decide(teacher, created.id, true), /Brak uprawnienia/);
    await assert.rejects(service.change({ id: randomUUID(), permissions: ['calendar.own'] }, planId, { ...input, expectedVersion: 0 }), /własną/);
    await service.decide(admin, created.id, true);
    assert.equal(await db.availability.count({ where: { planId, status: 'APPROVED' } }), 2);
    const edited = await service.change(teacher, planId, { ...input, startTime: '09:00', expectedVersion: 1 });
    assert.equal((await db.availabilityPlan.findUniqueOrThrow({ where: { id: planId } })).startTime, '08:00');
    await assert.rejects(service.change(teacher, planId, { ...input, expectedVersion: 1 }), /oczekującą/);
    await service.decide(admin, edited.id, false);
    assert.equal((await db.availabilityPlan.findUniqueOrThrow({ where: { id: planId } })).startTime, '08:00');
    const next = await service.change(teacher, planId, { ...input, startTime: '10:00', endTime: '14:00', expectedVersion: 1 });
    await service.decide(admin, next.id, true);
    await assert.rejects(service.change(teacher, planId, { ...input, expectedVersion: 1 }), /zmieniła/);
    assert.equal((await db.availabilityPlan.findUniqueOrThrow({ where: { id: planId } })).version, 2);
    const student = await db.user.create({ data: { id: studentUserId, email: `availability-student-${tag}@example.test`, name: 'Temporary student', passwordHash: 'not-a-login', student: { create: { courseType: 'SUPPLEMENTARY', bookingActive: true } } }, select: { student: { select: { id: true } } } });
    studentId = student.student!.id;
    vehicleId = (await db.vehicle.create({ data: { name: 'Availability check', plate: `CHECK-${tag}` } })).id;
    locationId = (await db.location.create({ data: { name: 'Availability check', address: 'Synthetic fixture' } })).id;
    await db.booking.create({ data: { studentId, instructorId, vehicleId, locationId, start: day.set({ hour: 10 }).toJSDate(), end: day.set({ hour: 12 }).toJSDate(), hours: 2, status: 'CONFIRMED' } });
    const removal = await service.change(teacher, planId, { expectedVersion: 2 }, true);
    assert.equal((await db.availabilityPlan.findUniqueOrThrow({ where: { id: planId } })).active, true);
    await assert.rejects(service.decide(admin, removal.id, true), /istniejącymi jazdami/);
    assert.equal((await db.availabilityChange.findUniqueOrThrow({ where: { id: removal.id } })).status, 'PENDING');
    await service.decide(admin, removal.id, false);
    await assert.rejects(service.autoApproval(teacher, instructorId, true), /Brak uprawnienia/);
    await service.autoApproval(admin, instructorId, true);
    const automaticEdit = await service.change(teacher, planId, { ...input, startTime: '09:00', expectedVersion: 2 });
    assert.equal(automaticEdit.status, 'APPROVED'); assert.equal(automaticEdit.automatic, true);
    await assert.rejects(service.change(teacher, planId, { ...input, startTime: '13:00', expectedVersion: 3 }), /istniejącymi jazdami/);
    assert.equal(await db.availabilityChange.count({ where: { planId, status: 'PENDING' } }), 0);
    await db.booking.deleteMany({ where: { instructorId } });
    const automaticRemoval = await service.change(teacher, planId, { expectedVersion: 3 }, true);
    assert.equal(automaticRemoval.automatic, true);
    assert.equal((await db.availabilityPlan.findUniqueOrThrow({ where: { id: planId } })).removed, true);
    assert.equal(await db.availability.count({ where: { planId, status: 'APPROVED' } }), 0);
    await service.autoApproval(admin, instructorId, false);
    const another = await service.propose(teacher, input);
    await service.decide(admin, another.id, true);
    const concurrent = await Promise.allSettled([
      service.change(teacher, another.planId, { ...input, startTime: '09:00', expectedVersion: 1 }),
      service.change(teacher, another.planId, { ...input, startTime: '10:00', expectedVersion: 1 }),
    ]);
    assert.equal(concurrent.filter(result => result.status === 'fulfilled').length, 1);
    const overlapping = await service.propose(teacher, input);
    await assert.rejects(service.decide(admin, overlapping.id, true), /pokrywają/);
    const list = await service.list(teacher, instructorId);
    assert.ok(list.plans.some(plan => plan.id === another.planId && plan.requests.some(request => request.status === 'PENDING')));
    // Selecting one day from a published multi-day plan leaves the other day intact.
    const selectedInput = { ...input, dates: [day.plus({ days: 5 }).toISODate()!, day.plus({ days: 6 }).toISODate()!] };
    const selectedSource = await service.propose(teacher, selectedInput);
    await service.decide(admin, selectedSource.id, true);
    const selectedEdit = await service.changeSelected(teacher, { items: [{ planId: selectedSource.planId, expectedVersion: 1, dates: [selectedInput.dates[0]] }], startTime: '09:00', endTime: '17:00' });
    const firstDay = await db.availabilityPlan.findUniqueOrThrow({ where: { id: selectedEdit.requests[0].planId } });
    const untouched = await db.availabilityPlan.findFirstOrThrow({ where: { sourcePlanId: selectedSource.planId, dates: { has: selectedInput.dates[1] } }, include: { requests: true } });
    assert.equal(firstDay.active, true); assert.equal(firstDay.startTime, '08:00');
    assert.equal(untouched.active, true); assert.equal(untouched.startTime, '08:00');
    assert.equal(untouched.requests.filter(request => request.status === 'PENDING').length, 0);
    await service.decide(admin, selectedEdit.requests[0].id, true);
    assert.equal((await db.availabilityPlan.findUniqueOrThrow({ where: { id: firstDay.id } })).startTime, '09:00');
    assert.equal((await db.availabilityPlan.findUniqueOrThrow({ where: { id: untouched.id } })).startTime, '08:00');
    await service.autoApproval(admin, instructorId, true);
    await service.changeSelected(teacher, { items: [{ planId: firstDay.id, expectedVersion: 2, dates: firstDay.dates }] }, true);
    assert.equal((await db.availabilityPlan.findUniqueOrThrow({ where: { id: firstDay.id } })).removed, true);
    assert.equal((await db.availabilityPlan.findUniqueOrThrow({ where: { id: untouched.id } })).active, true);
    // Replacing a pending day's proposal preserves unselected pending days.
    await service.autoApproval(admin, instructorId, false);
    const pendingInput = { ...input, dates: [day.plus({ days: 8 }).toISODate()!, day.plus({ days: 9 }).toISODate()!] };
    const pendingSource = await service.propose(teacher, pendingInput);
    const selectedRemoval = await service.changeSelected(teacher, { items: [{ planId: pendingSource.planId, expectedVersion: 0, expectedPendingId: pendingSource.id, dates: [pendingInput.dates[0]] }] }, true);
    const pendingOther = await db.availabilityPlan.findFirstOrThrow({ where: { sourcePlanId: pendingSource.planId, dates: { has: pendingInput.dates[1] } }, include: { requests: true } });
    const remainingPending = pendingOther.requests.find(request => request.status === 'PENDING')!;
    assert.equal(remainingPending.action, 'CREATE'); assert.deepEqual(remainingPending.dates, [pendingInput.dates[1]]);
    assert.equal(await db.availabilityChange.count({ where: { planId: selectedRemoval.requests[0].planId, status: 'CANCELLED' } }), 1);
    await service.decide(admin, selectedRemoval.requests[0].id, true);
    assert.equal((await db.availabilityChange.findUniqueOrThrow({ where: { id: remainingPending.id } })).status, 'PENDING');
    await assert.rejects(service.changeSelected(teacher, { items: [{ planId: pendingOther.id, expectedVersion: 0, dates: pendingOther.dates }], startTime: '10:00', endTime: '18:00' }), /zmieniła/);
    await assert.rejects(service.changeSelected({ id: randomUUID(), permissions: ['calendar.own'] }, { items: [{ planId: pendingOther.id, expectedVersion: 0, expectedPendingId: remainingPending.id, dates: pendingOther.dates }] }, true), /własną/);
    // An automatic bulk removal is atomic when one selected day has a booking.
    await service.autoApproval(admin, instructorId, true);
    const protectedInput = { ...input, dates: [day.plus({ days: 11 }).toISODate()!, day.plus({ days: 12 }).toISODate()!] };
    const protectedSource = await service.propose(teacher, protectedInput);
    await db.booking.create({ data: { studentId, instructorId, vehicleId, locationId, start: day.plus({ days: 12 }).set({ hour: 10 }).toJSDate(), end: day.plus({ days: 12 }).set({ hour: 12 }).toJSDate(), hours: 2, status: 'CONFIRMED' } });
    await assert.rejects(service.changeSelected(teacher, { items: [{ planId: protectedSource.planId, expectedVersion: 1, dates: protectedInput.dates }] }, true), /istniejącymi jazdami/);
    assert.equal((await db.availabilityPlan.findUniqueOrThrow({ where: { id: protectedSource.planId } })).active, true);
    assert.equal(await db.availabilityPlan.count({ where: { sourcePlanId: protectedSource.planId } }), 0);
    assert.equal(await db.availability.count({ where: { planId: protectedSource.planId, status: 'APPROVED' } }), 2);
    const legacySelected = await db.availability.create({ data: { instructorId, start: day.plus({ days: 15 }).set({ hour: 8 }).toJSDate(), end: day.plus({ days: 15 }).set({ hour: 16 }).toJSDate(), status: 'APPROVED' } });
    const legacyUntouched = await db.availability.create({ data: { instructorId, start: day.plus({ days: 16 }).set({ hour: 8 }).toJSDate(), end: day.plus({ days: 16 }).set({ hour: 16 }).toJSDate(), status: 'APPROVED' } });
    const legacyChange = await service.changeSelected(teacher, { items: [{ availabilityId: legacySelected.id, expectedStatus: 'APPROVED', expectedVersion: 0, dates: [day.plus({ days: 15 }).toISODate()!] }], startTime: '09:00', endTime: '17:00' });
    assert.equal(legacyChange.requests[0].status, 'APPROVED');
    assert.equal((await db.availabilityPlan.findUniqueOrThrow({ where: { id: legacyChange.requests[0].planId } })).startTime, '09:00');
    assert.equal((await db.availability.findUniqueOrThrow({ where: { id: legacyUntouched.id } })).planId, null);
    assert.equal((await db.availability.findUniqueOrThrow({ where: { id: legacyUntouched.id } })).status, 'APPROVED');
    const boundary = DateTime.fromISO('2026-12-31T01:00', { zone: 'Europe/Warsaw' });
    assert.equal(availabilityRanges({ ...input, dates: ['2027-03-31'] }, true, boundary).length, 1);
    assert.throws(() => availabilityRanges({ ...input, dates: ['2027-04-01'] }, true, boundary));
    assert.throws(() => availabilityRanges({ ...input, dates: ['2027-02-30'] }));
    assert.throws(() => availabilityRanges({ ...input, endTime: '07:00' }));
    assert.equal(availabilityRanges({ ...input, dates: ['2027-03-28'] })[0].start.toISOString(), '2027-03-28T06:00:00.000Z');
    console.log('Availability checks passed: approval, selected-day edits/removal, unchanged unselected days, preserved pending proposals/history, atomic conflict rollback, permissions, stale/concurrent requests and Warsaw date boundaries.');
  } finally {
    // Remove only records belonging to this invocation, in foreign-key order.
    if (instructorId) {
      const plans = await db.availabilityPlan.findMany({ where: { instructorId }, select: { id: true } });
      const changes = await db.availabilityChange.findMany({ where: { planId: { in: plans.map(plan => plan.id) } }, select: { id: true } });
      await db.audit.deleteMany({ where: { OR: [{ actorId: admin.id }, { actorId: teacherId }, { targetId: { in: changes.map(change => change.id) } }] } });
      await db.booking.deleteMany({ where: { instructorId } });
      await db.availability.deleteMany({ where: { instructorId } });
      await db.availabilityChange.deleteMany({ where: { planId: { in: plans.map(plan => plan.id) } } });
      await db.availabilityPlan.deleteMany({ where: { instructorId } });
      await db.instructor.delete({ where: { id: instructorId } });
      await db.user.delete({ where: { id: teacherId } });
    }
    if (studentId) { await db.student.delete({ where: { id: studentId } }); await db.user.delete({ where: { id: studentUserId } }); }
    if (vehicleId) await db.vehicle.delete({ where: { id: vehicleId } });
    if (locationId) await db.location.delete({ where: { id: locationId } });
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Availability check failed.'); process.exitCode = 1; }).finally(() => db.$disconnect());
