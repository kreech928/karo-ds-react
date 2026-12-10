import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scheduling } from '../src/scheduling';

test('lesson reasons come from the latest settlement, cancellation or rejection and are scoped to visible bookings', async () => {
  let bookingQuery: any, reasonQuery: any;
  const service = new Scheduling({
    instructor: { findUnique: async () => null },
    booking: { findMany: async (query: any) => { bookingQuery = query; return [{ id: 'settled', status: 'SETTLED' }, { id: 'cancelled', status: 'CANCELLED' }, { id: 'rejected', status: 'REJECTED' }, { id: 'pending', status: 'PENDING' }]; } },
    audit: { findMany: async (query: any) => { reasonQuery = query; return [
      { targetId: 'settled', action: 'booking.settled', data: { before: { attended: 2 }, after: { reason: 'Correction without changing charged hours' } } },
      { targetId: 'cancelled', action: 'booking.staff-cancelled', data: { reason: 'Instructor unavailable', before: { hours: 2 } } },
      { targetId: 'rejected', action: 'booking.rejected', data: { reason: 'Please choose another day' } },
    ]; } },
  } as any);
  const result = await service.list({ id: 'student-user', permissions: [] });
  assert.deepEqual(bookingQuery.where, { OR: [{ student: { userId: 'student-user' } }] });
  assert.deepEqual(reasonQuery.where.targetId.in, ['settled', 'cancelled', 'rejected']);
  assert.deepEqual(reasonQuery.distinct, ['targetId', 'action']);
  assert.deepEqual(result.map(item => item.reason), ['Correction without changing charged hours', 'Instructor unavailable', 'Please choose another day', null]);
  assert.equal(JSON.stringify(result).includes('before'), false);
});

test('empty history never queries the audit log', async () => {
  const service = new Scheduling({ instructor: { findUnique: async () => null }, booking: { findMany: async () => [] } } as any);
  assert.deepEqual(await service.list({ id: 'student', permissions: [] }), []);
});
