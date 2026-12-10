import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseVehicle, Scheduling } from '../src/scheduling';
import { InstructorsController } from '../src/instructors';
import { Db } from '../src/db';
import { AuthRequest } from '../src/auth';

test('booking uses another assigned vehicle when the first is busy', async () => {
  let instructorBusy = false;
  const tx: any = {
    booking: { findFirst: async ({ where }: any) => instructorBusy || where.OR[0].vehicleId === 'busy' ? { id: 'booking' } : null },
    vehicleBlock: { findFirst: async () => null },
    vehicleFault: { findFirst: async () => null },
  };
  const start = new Date('2026-11-12T10:00:00Z'), end = new Date('2026-11-12T12:00:00Z');
  assert.equal(await chooseVehicle(tx, ['busy', 'free'], start, end, 'student', 'teacher'), 'free');
  instructorBusy = true;
  await assert.rejects(chooseVehicle(tx, ['busy', 'free'], start, end, 'student', 'teacher'), /Brak wolnego pojazdu/);
});
test('booking checks user activity even if booking permission is still true', async () => {
  const tx: any = { student: { findUnique: async () => ({ bookingActive: true, archivedAt: null, user: { active: false } }) } };
  const scheduling = new Scheduling({ $transaction: (fn: any) => fn(tx) } as any);
  const start = new Date(); start.setUTCDate(start.getUTCDate() + 2); start.setUTCHours(9, 0, 0, 0);
  await assert.rejects(scheduling.book({ id: 'student-user', permissions: [] }, { instructorId: 'teacher', locationId: 'place', start: start.toISOString(), end: new Date(start.getTime() + 3600000).toISOString() }), /Konto użytkownika jest nieaktywne/);
});
test('assignment supports multiple cars, clearing, and rejects unknown vehicles before writing', async () => {
  const writes: any[] = [];
  let vehicleExists = true;
  const tx: any = {
    instructor: { findUnique: async () => ({ id: 'teacher', vehicles: [{ vehicleId: 'old' }] }), update: async (args: any) => writes.push(args) },
    vehicle: { findMany: async ({ where }: any) => vehicleExists ? where.id.in.map((id: string) => ({ id })) : [] },
    instructorVehicle: { deleteMany: async (args: any) => writes.push(args), createMany: async (args: any) => writes.push(args) },
    audit: { create: async (args: any) => writes.push(args) },
  };
  const controller = new InstructorsController(tx as Db, { transact: (fn: any) => fn(tx) } as unknown as Scheduling);
  const req = { actor: { id: 'manager', permissions: ['resources.manage'] } } as AuthRequest;
  assert.deepEqual(await controller.vehicles(req, 'teacher', { vehicleIds: ['a', 'b'] }), { id: 'teacher', vehicleIds: ['a', 'b'] });
  assert.ok(writes.some(w => Array.isArray(w.data) && w.data.length === 2));
  assert.deepEqual(await controller.vehicles(req, 'teacher', { vehicleIds: [] }), { id: 'teacher', vehicleIds: [] });
  const previous = writes.length;
  vehicleExists = false;
  await assert.rejects(controller.vehicles(req, 'teacher', { vehicleIds: ['missing'] }), /nieistniejący/);
  assert.equal(writes.length, previous);
  assert.throws(() => controller.vehicles({ actor: { id: 'student', permissions: [] } } as unknown as AuthRequest, 'teacher', { vehicleIds: [] }), /Brak uprawnienia/);
});
