import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AvailabilityPlans } from '../src/availability-plans';

test('availability booking contacts are scoped to the instructor calendar and calendar permissions', async () => {
  const queries: any[] = [];
  const bookings = [{ id: 'booking', start: new Date('2026-11-21T09:00:00Z'), end: new Date('2026-11-21T11:00:00Z'), status: 'CONFIRMED', student: { phone: '000000000', user: { name: 'Test Student', email: 'student@example.test' } } }];
  const db: any = {
    instructor: { findUnique: async () => ({ id: 'teacher', userId: 'staff', archivedAt: null, user: { active: true }, autoApproveAvailability: false }) },
    availabilityPlan: { findMany: async () => [] }, availability: { findMany: async () => [] },
    booking: { findMany: async (query: any) => { queries.push(query); return bookings; } },
  };
  const service = new AvailabilityPlans(db, {} as any);
  const own = await service.list({ id: 'staff', permissions: ['calendar.own'] }, 'teacher', '2026-11');
  assert.deepEqual(own.bookings, bookings); assert.equal(own.canViewBookings, true);
  assert.equal(queries[0].where.instructorId, 'teacher');
  assert.deepEqual(queries[0].where.status.in, ['PENDING', 'CONFIRMED']);
  assert.equal(queries[0].where.end.gt.toISOString(), '2026-10-31T23:00:00.000Z');
  assert.equal(queries[0].where.start.lt.toISOString(), '2026-11-30T23:00:00.000Z');
  assert.deepEqual(queries[0].select.student.select, { phone: true, user: { select: { name: true, email: true } } });
  await assert.rejects(service.list({ id: 'other-teacher', permissions: ['calendar.own'] }, 'teacher', '2026-11'), /własną/);
  const approver = await service.list({ id: 'approver', permissions: ['availability.approve'] }, 'teacher', '2026-11');
  assert.equal(approver.canViewBookings, false); assert.deepEqual(approver.bookings, []); assert.equal(queries.length, 1);
  await service.list({ id: 'admin', permissions: ['calendar.all'] }, 'teacher', '2026-11');
  assert.equal(queries.length, 2); assert.equal(queries[1].where.instructorId, 'teacher');
  const planning = await service.list({ id: 'staff', permissions: ['calendar.own'] }, 'teacher');
  assert.deepEqual(planning.bookings, []); assert.equal(queries.length, 2);
});
