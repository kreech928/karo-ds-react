import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSync } from 'class-validator';
import { ApiController } from '../src/api';
import { RestoreStudentDto } from '../src/dto';
import { AuthRequest } from '../src/auth';

const req = (permissions = ['users.manage', 'payments.confirm']) => ({ actor: { id: 'admin', permissions } }) as AuthRequest;
const input = { courseType: 'SUPPLEMENTARY', hours: 6, expectedBalance: 4, bookingActive: true, comment: 'Powrót na doszkalanie' };
function fixture() {
  const calls: any[] = [];
  const before: any = { id: 'student', userId: 'user', courseType: 'FULL', pkk: '12345678901234567890', archivedAt: new Date('2026-11-01'), archivedBy: 'admin', archiveReason: 'COMPLETED', archiveComment: 'Pierwsze szkolenie', refundAmountCents: 12000, trainingStartedAt: new Date('2026-01-01'), internalTheoryPassed: true, internalPracticePassed: true, stateTheoryPassed: true, statePracticePassed: true };
  const tx: any = {
    student: { findUniqueOrThrow: async () => before, update: async (args: any) => { calls.push({ kind: 'student', ...args }); return { id: 'student' }; } },
    user: { update: async (args: any) => { calls.push({ kind: 'user', ...args }); } },
    session: { deleteMany: async (args: any) => calls.push({ kind: 'sessions', ...args }) },
    booking: { findFirst: async () => null, aggregate: async (args: any) => { calls.push({ kind: 'attended', ...args }); return { _sum: { attended: 30 } }; } },
    hourEntry: { aggregate: async () => ({ _sum: { delta: 4 } }), create: async (args: any) => calls.push({ kind: 'hours', ...args }) },
    audit: { create: async (args: any) => calls.push({ kind: 'audit', ...args }) },
  };
  return { controller: new ApiController({} as any, { transact: (fn: any) => fn(tx) } as any), tx, before, calls };
}
test('restoration starts a fresh training period and snapshots the previous archived course', async () => {
  const { controller, calls, before } = fixture();
  await controller.restoreStudent(req(), 'student', input);
  const saved = calls.find(call => call.kind === 'student').data;
  assert.equal(saved.archivedAt, null);
  assert.equal(saved.archiveComment, null);
  assert.equal(saved.courseType, 'SUPPLEMENTARY');
  assert.equal(saved.pkk, null);
  assert.equal(saved.bookingActive, true);
  assert.equal(saved.internalTheoryPassed, false);
  assert.equal(saved.statePracticePassed, false);
  assert.ok(saved.trainingStartedAt instanceof Date);
  assert.deepEqual(calls.find(call => call.kind === 'user').data, { active: true });
  assert.deepEqual(calls.filter(call => call.kind === 'hours').map(call => call.data.delta), [-4, 6]);
  const snapshot = calls.find(call => call.kind === 'audit').data.data.previous;
  assert.equal(snapshot.refundAmountCents, 12000);
  assert.equal(snapshot.exams.statePracticePassed, true);
  assert.equal(snapshot.archiveComment, 'Pierwsze szkolenie');
  assert.equal(snapshot.attended, 30);
  assert.deepEqual(calls.find(call => call.kind === 'attended').where.start, { gte: before.trainingStartedAt });
});
test('restoration rejects active profiles, old balances, active bookings and missing credit permission', async () => {
  const { controller, tx, before, calls } = fixture();
  assert.throws(() => controller.restoreStudent(req([]), 'student', input), /Brak uprawnienia/);
  assert.throws(() => controller.restoreStudent(req(['users.manage']), 'student', input), /Brak uprawnienia/);
  await assert.rejects(controller.restoreStudent(req(['users.manage']), 'student', { ...input, hours: 0 }), /Brak uprawnienia/);
  await assert.rejects(controller.restoreStudent(req(), 'student', { ...input, expectedBalance: 3 }), /Saldo godzin zmieniło/);
  assert.throws(() => controller.restoreStudent(req(), 'student', { ...input, courseType: 'FULL' }), /PKK/);
  tx.booking.findFirst = async () => ({ id: 'old' });
  await assert.rejects(controller.restoreStudent(req(), 'student', input), /aktywne rezerwacje/);
  tx.booking.findFirst = async () => null;
  before.archivedAt = null;
  await assert.rejects(controller.restoreStudent(req(), 'student', input), /nie znajduje się w archiwum/);
  assert.equal(calls.length, 0);
});
test('new full course preserves chosen PKK and can leave reservations suspended', async () => {
  const { controller, calls } = fixture();
  await controller.restoreStudent(req(), 'student', { ...input, courseType: 'FULL', pkk: '98765432109876543210', bookingActive: false, hours: 30 });
  const saved = calls.find(call => call.kind === 'student').data;
  assert.equal(saved.pkk, '98765432109876543210');
  assert.equal(saved.bookingActive, false);
  assert.ok(saved.blockReason);
});
test('restore DTO rejects invalid credit and missing expected balance', () => {
  for (const comment of [input.comment, undefined, '']) assert.deepEqual(validateSync(Object.assign(new RestoreStudentDto(), input, { comment })), []);
  for (const patch of [{ hours: -1 }, { hours: 1.5 }, { expectedBalance: undefined }, { bookingActive: 'true' }, { comment: 'x'.repeat(2001) }]) assert.ok(validateSync(Object.assign(new RestoreStudentDto(), input, patch)).length > 0);
});
