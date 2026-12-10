import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ResourcesController } from '../src/resources';
import { Scheduling } from '../src/scheduling';
import { AuthRequest } from '../src/auth';

const req = { actor: { id: 'admin', permissions: ['resources.manage'] } } as AuthRequest;
function fixture() {
  const calls: { action: string; [key: string]: unknown }[] = [];
  const vehicle = { id: 'car', name: 'Yaris', plate: 'TEST', active: true };
  const location = { id: 'place', name: 'Dworzec', address: 'Plac 1', active: true };
  const tx = {
    vehicle: { findUnique: async () => vehicle, update: async (args: any) => { calls.push({ action: 'vehicle.update', ...args }); return { ...vehicle, ...args.data }; } },
    location: { findUnique: async () => location, update: async (args: any) => { calls.push({ action: 'location.update', ...args }); return { ...location, ...args.data }; } },
    booking: { findFirst: async (): Promise<null | { id: string }> => null, count: async () => 2 },
    vehicleFault: {
      create: async ({ data }: any) => { calls.push({ action: 'fault.created', ...data }); return { id: 'fault', ...data }; },
      findUnique: async (): Promise<any> => ({ id: 'fault', vehicleId: 'car', closedAt: null }),
      update: async ({ data }: any) => { calls.push({ action: 'fault.closed', ...data }); return { id: 'fault', ...data }; },
    },
    instructor: { findMany: async () => [{ id: 'teacher' }], updateMany: async (args: any) => { calls.push({ action: 'unassign', ...args }); return { count: 1 }; } },
    instructorVehicle: { findMany: async () => [{ instructorId: 'teacher' }], deleteMany: async () => ({ count: 1 }) },
    audit: { create: async (args: any) => { calls.push({ action: 'audit', ...args }); return args; } },
  };
  const scheduling = { transact: (fn: any) => fn(tx) } as unknown as Scheduling;
  return { controller: new ResourcesController(scheduling), tx, calls };
}
test('resource mutation requires resource-management permission', () => {
  const { controller, calls } = fixture();
  const denied = { actor: { id: 'student', permissions: [] } } as unknown as AuthRequest;
  assert.throws(() => controller.archiveVehicle(denied, 'car'), /Brak uprawnienia/);
  assert.throws(() => controller.location(denied, 'place', { name: 'New', address: 'New address' }), /Brak uprawnienia/);
  assert.equal(calls.length, 0);
});
test('vehicle edits retain before/after in audit', async () => {
  const { controller, calls } = fixture();
  const result = await controller.vehicle(req, 'car', { name: 'Yaris II', plate: 'TEST2' });
  assert.equal(result.name, 'Yaris II');
  const audit = calls.find(c => c.action === 'audit') as any;
  assert.equal(audit.data.data.before.name, 'Yaris');
  assert.equal(audit.data.data.after.name, 'Yaris II');
});
test('active bookings prevent archival of either resource', async () => {
  const { controller, tx, calls } = fixture();
  tx.booking.findFirst = async () => ({ id: 'booking' });
  await assert.rejects(controller.archiveVehicle(req, 'car'), /aktywne rezerwacje/);
  await assert.rejects(controller.archiveLocation(req, 'place'), /aktywne rezerwacje/);
  assert.equal(calls.length, 0);
});
test('vehicle archival is soft and detaches instructor assignments', async () => {
  const { controller, calls } = fixture();
  assert.equal((await controller.archiveVehicle(req, 'car')).active, false);
  assert.equal(calls.some(c => c.action === 'unassign'), true);
  assert.equal(calls.some(c => c.action === 'audit'), true);
});
test('location archival preserves the record with active=false', async () => {
  const { controller, calls } = fixture();
  const location = await controller.archiveLocation(req, 'place');
  assert.equal(location.id, 'place');
  assert.equal(location.active, false);
  assert.equal(calls.some(c => c.action === 'audit'), true);
});
test('fault creation keeps existing bookings and reports conflicts', async () => {
  const { controller, calls } = fixture();
  const result = await controller.fault(req, 'car', { start: '2026-11-12T10:00:00+01:00', comment: 'Engine failure' });
  assert.equal(result.end, null);
  assert.equal(result.conflicts, 2);
  assert.equal(calls.some(c => c.action === 'audit'), true);
  assert.equal(calls.some(c => c.action === 'unassign'), false);
});
test('fault range and resource permissions are validated', () => {
  const { controller, calls } = fixture();
  assert.throws(() => controller.fault(req, 'car', { start: '2026-11-12T10:00:00+01:00', end: '2026-11-12T09:00:00+01:00', comment: 'Engine failure' }), /Koniec awarii/);
  assert.throws(() => controller.fault({ actor: { id: 'student', permissions: [] } } as unknown as AuthRequest, 'car', { start: '2026-11-12T10:00:00+01:00', comment: 'Failure' }), /Brak uprawnienia/);
  assert.equal(calls.length, 0);
});
test('fault closure is audited and cannot close a different vehicle fault', async () => {
  const { controller, calls } = fixture();
  await assert.rejects(controller.closeFault(req, 'other-car', 'fault'), /Nie znaleziono/);
  const result = await controller.closeFault(req, 'car', 'fault');
  assert.ok(result.closedAt instanceof Date);
  assert.equal(calls.some(c => c.action === 'audit'), true);
});
