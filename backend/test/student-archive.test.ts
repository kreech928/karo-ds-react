import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSync } from 'class-validator';
import { ApiController } from '../src/api';
import { ArchiveStudentDto } from '../src/dto';
import { AuthRequest } from '../src/auth';

const req = (permissions = ['users.manage', 'course.complete', 'payments.confirm']) => ({ actor: { id: 'admin', permissions } }) as AuthRequest;
const input = { reason: 'WITHDRAWN', comment: 'Rezygnacja kursanta', refundAmountCents: 12345 };
function fixture() {
  const calls: any[] = [];
  const student = { id: 'student', userId: 'student-user', courseType: 'FULL', archivedAt: null, bookingActive: true, internalTheoryPassed: true, internalPracticePassed: true, stateTheoryPassed: true, statePracticePassed: true };
  const tx: any = {
    user: { update: async (args: any) => { calls.push({ kind: 'account', ...args }); } },
    session: { deleteMany: async (args: any) => { calls.push({ kind: 'sessions', ...args }); } },
    student: { findUniqueOrThrow: async () => student, update: async (args: any) => { calls.push({ kind: 'student', ...args }); return { id: 'student' }; } },
    booking: {
      aggregate: async () => ({ _sum: { attended: 30 } }), findFirst: async () => null,
      findMany: async () => [{ id: 'future', start: new Date('2099-01-01'), status: 'CONFIRMED' }, { id: 'old-pending', start: new Date('2000-01-01'), status: 'PENDING' }],
      update: async (args: any) => { calls.push({ kind: 'booking', ...args }); },
    },
    audit: { create: async (args: any) => { calls.push({ kind: 'audit', ...args }); } },
  };
  return { controller: new ApiController({} as any, { transact: (fn: any) => fn(tx) } as any), tx, student, calls };
}

test('archival checks account, course completion and refund permissions before writing', () => {
  const { controller, calls } = fixture();
  assert.throws(() => controller.archiveStudent(req([]), 'student', input), /Brak uprawnienia/);
  assert.throws(() => controller.archiveStudent(req(['users.manage']), 'student', input), /Brak uprawnienia/);
  assert.throws(() => controller.archiveStudent(req(['users.manage']), 'student', { ...input, reason: 'COMPLETED', refundAmountCents: 0 }), /Brak uprawnienia/);
  assert.equal(calls.length, 0);
});
test('manual archive stores reason and refund, closes future slots and preserves financial history', async () => {
  const { controller, calls } = fixture();
  await controller.archiveStudent(req(), 'student', input);
  const saved = calls.find(call => call.kind === 'student').data;
  assert.equal(saved.archiveReason, 'WITHDRAWN');
  assert.equal(saved.archiveComment, input.comment);
  assert.equal(saved.refundAmountCents, 12345);
  assert.equal(saved.archivedBy, 'admin');
  assert.ok(saved.archivedAt instanceof Date);
  assert.equal(saved.bookingActive, false);
  assert.equal(calls.find(call => call.kind === 'account').data.active, false);
  assert.equal(calls.find(call => call.kind === 'sessions').where.userId, 'student-user');
  assert.deepEqual(calls.filter(call => call.kind === 'booking').map(call => call.data.status), ['CANCELLED', 'EXPIRED']);
  assert.equal(calls.filter(call => call.kind === 'audit').length, 3);
});
test('course completion requires all exams and actual driving hours', async () => {
  const { controller, tx, student, calls } = fixture();
  student.statePracticePassed = false;
  await assert.rejects(controller.archiveStudent(req(), 'student', { ...input, reason: 'COMPLETED' }), /czterech egzaminów/);
  student.statePracticePassed = true;
  tx.booking.aggregate = async () => ({ _sum: { attended: 29 } });
  await assert.rejects(controller.archiveStudent(req(), 'student', { ...input, reason: 'COMPLETED' }), /30 faktycznie/);
  assert.equal(calls.length, 0);
  tx.booking.aggregate = async () => ({ _sum: { attended: 30 } });
  await controller.archiveStudent(req(), 'student', { ...input, reason: 'COMPLETED' });
  assert.equal(calls.find(call => call.kind === 'student').data.archiveReason, 'COMPLETED');
});
test('unsettled confirmed lessons and repeat archiving are rejected without changes', async () => {
  const { controller, tx, student, calls } = fixture();
  tx.booking.findFirst = async () => ({ id: 'ongoing' });
  await assert.rejects(controller.archiveStudent(req(), 'student', input), /Najpierw rozlicz/);
  Object.assign(student, { archivedAt: new Date() });
  await assert.rejects(controller.archiveStudent(req(), 'student', input), /już zarchiwizowany/);
  assert.equal(calls.length, 0);
  await assert.rejects(controller.updateStudentExams(req(), 'student', { statePracticePassed: false }), /w archiwum/);
});
test('archive DTO rejects invalid reason, comment and fractional or negative refunds', () => {
  assert.equal(validateSync(Object.assign(new ArchiveStudentDto(), input)).length, 0);
  for (const comment of [undefined, '', '   ']) assert.deepEqual(validateSync(Object.assign(new ArchiveStudentDto(), input, { comment })), []);
  for (const patch of [{ reason: 'INVALID' }, { comment: 'x'.repeat(2001) }, { refundAmountCents: -1 }, { refundAmountCents: 1.5 }, { refundAmountCents: null }]) assert.ok(validateSync(Object.assign(new ArchiveStudentDto(), input, patch)).length > 0);
});
test('inactive student account cannot have reservation access enabled', async () => {
  const { controller, tx, calls } = fixture();
  tx.student.findUniqueOrThrow = async () => ({ archivedAt: null, bookingActive: false, user: { active: false } });
  await assert.rejects(controller.activation(req(), 'student', { active: true, reason: 'Aktywacja rezerwacji' }), /nieaktywnego konta/);
  assert.equal(calls.length, 0);
});
