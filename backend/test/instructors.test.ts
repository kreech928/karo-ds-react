import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InstructorsController } from '../src/instructors';
import { AuthRequest } from '../src/auth';
import { Db } from '../src/db';
import { Scheduling } from '../src/scheduling';
import { InstructorProfileDto } from '../src/dto';
import { validateSync } from 'class-validator';

const req = { actor: { id: 'manager', permissions: ['resources.manage', 'users.manage', 'roles.manage'] } } as AuthRequest;
const input = { givenNames: 'Jan Adam', familyNames: 'Testowy Test', birthDate: '1990-01-02', phone: '+48 123 456 789', email: 'test@example.test', instructorNumber: 'TEST-01', licenseValidUntil: '2028-12-31' };
function fixture() {
  const calls: any[] = [];
  const tx: any = {
    user: {
      findUnique: async () => null, findFirst: async () => null,
      create: async ({ data }: any) => { calls.push({ action: 'create', data }); return { instructor: { id: 'teacher' } }; },
      update: async (args: any) => { calls.push({ action: 'user.update', ...args }); return {}; },
    },
    instructor: {
      findUnique: async ({ where }: any) => where.id ? { id: 'teacher', userId: 'teacher-user', user: { active: true, email: 'test@example.test' } } : null,
      findFirst: async () => null, update: async (args: any) => { calls.push({ action: 'instructor.update', ...args }); return {}; },
    },
    role: { findUnique: async () => ({ id: 'role' }), findMany: async () => [{ id: 'role', requiresMfa: false }] },
    booking: { findFirst: async () => null },
    session: { deleteMany: async () => { calls.push({ action: 'sessions.revoked' }); } },
    availability: { updateMany: async () => { calls.push({ action: 'availability.rejected' }); } },
    instructorVehicle: { deleteMany: async () => ({ count: 0 }) },
    audit: { create: async ({ data }: any) => { calls.push({ action: 'audit', data }); } },
  };
  const controller = new InstructorsController(tx as Db, { transact: (fn: any) => fn(tx) } as unknown as Scheduling);
  return { controller, calls, tx };
}
test('instructor personal data and mutations require resource permission', async () => {
  const { controller, calls } = fixture();
  const denied = { actor: { id: 'student', permissions: [] } } as unknown as AuthRequest;
  assert.throws(() => controller.list(denied), /Brak uprawnienia/);
  await assert.rejects(controller.detail(denied, 'teacher'), /Brak uprawnienia/);
  assert.throws(() => controller.create(denied, input), /Brak uprawnienia/);
  assert.throws(() => controller.archive(denied, 'teacher'), /Brak uprawnienia/);
  assert.equal(calls.length, 0);
});
test('new instructor preserves multiple names without storing national identifiers', async () => {
  const { controller, calls } = fixture();
  assert.deepEqual(await controller.create(req, input), { id: 'teacher' });
  const created = calls.find(c => c.action === 'create').data;
  assert.equal(created.name, 'Jan Adam Testowy Test');
  assert.equal('pesel' in created.instructor.create, false);
  assert.equal('peselEncrypted' in created.instructor.create, false);
  assert.equal(created.verifiedAt, undefined);
  assert.equal(JSON.stringify(calls.find(c => c.action === 'audit').data).includes(input.email), false);
});
test('birth date rejects years before 1940 and future dates, accepting the lower bound', async () => {
  const { controller } = fixture();
  assert.throws(() => controller.create(req, { ...input, birthDate: '0896-01-01' }), /1940/);
  assert.throws(() => controller.create(req, { ...input, birthDate: '1939-12-31' }), /1940/);
  assert.throws(() => controller.create(req, { ...input, birthDate: '2999-01-01' }), /1940/);
  assert.deepEqual(await controller.create(req, { ...input, birthDate: '1940-01-01' }), { id: 'teacher' });
});
test('duplicate email is rejected without creating an account', async () => {
  const { controller, tx, calls } = fixture();
  tx.user.findUnique = async () => ({ id: 'existing' });
  await assert.rejects(controller.create(req, input), /e-mail/);
  assert.equal(calls.length, 0);
});

test('instructor creation and editing reject assigning the student role', async () => {
  const { controller, tx, calls } = fixture();
  tx.role.findMany = async () => [{ id: 'role', name: 'Instruktor' }, { id: 'student', name: 'Kursant' }];
  const request = { ...input, roleIds: ['student'] };
  await assert.rejects(controller.create(req, request), /zakładce „Kursanci”/);
  await assert.rejects(controller.update(req, 'teacher', request), /zakładce „Kursanci”/);
  assert.equal(calls.length, 0);
});
test('active bookings prevent instructor archival; otherwise sessions and availability are revoked', async () => {
  const { controller, tx, calls } = fixture();
  tx.booking.findFirst = async () => ({ id: 'booking' });
  await assert.rejects(controller.archive(req, 'teacher'), /aktywne rezerwacje/);
  assert.equal(calls.length, 0);
  tx.booking.findFirst = async () => null;
  await controller.archive(req, 'teacher');
  assert.equal(calls.find(c => c.action === 'user.update').data.active, false);
  assert.ok(calls.some(c => c.action === 'sessions.revoked'));
  assert.ok(calls.some(c => c.action === 'audit'));
});
test('profile DTO validates calendar dates', () => {
  assert.equal(validateSync(Object.assign(new InstructorProfileDto(), input)).length, 0);
  assert.ok(validateSync(Object.assign(new InstructorProfileDto(), input, { birthDate: '1990-02-30' })).length >= 1);
});
test('account deactivation revokes sessions without deleting profile or reservations', async () => {
  const { controller, calls } = fixture();
  assert.deepEqual(await controller.account(req, 'teacher', { active: false, reason: 'Temporary suspension' }), { id: 'teacher', active: false });
  assert.deepEqual(calls.find(c => c.action === 'user.update').data, { active: false });
  assert.ok(calls.some(c => c.action === 'sessions.revoked'));
  assert.ok(!calls.some(c => c.action === 'availability.rejected'));
  assert.ok(!calls.some(c => c.action === 'instructor.update'));
});
test('account activation does not bypass email verification', async () => {
  const { controller, calls } = fixture();
  await controller.account(req, 'teacher', { active: true, reason: 'Restored access' });
  assert.deepEqual(calls.find(c => c.action === 'user.update').data, { active: true });
  assert.ok(!calls.some(c => c.action === 'sessions.revoked'));
});
test('resource permission alone cannot create or deactivate login accounts', () => {
  const { controller } = fixture();
  const limited = { actor: { id: 'manager', permissions: ['resources.manage'] } } as AuthRequest;
  assert.throws(() => controller.create(limited, input), /Brak uprawnienia/);
  assert.throws(() => controller.account(limited, 'teacher', { active: false, reason: 'Temporary suspension' }), /Brak uprawnienia/);
});
test('custom role assignment requires role permission and preconfigured MFA for privileged roles', async () => {
  const { controller, tx } = fixture();
  const limited = { actor: { id: 'manager', permissions: ['resources.manage', 'users.manage'] } } as AuthRequest;
  await assert.rejects(controller.create(limited, { ...input, roleIds: [] }), /Brak uprawnienia/);
  tx.role.findMany = async () => [{ id: 'role', requiresMfa: true }];
  await assert.rejects(controller.create(req, input), /MFA/);
});
