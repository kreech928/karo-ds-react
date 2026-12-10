import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Prisma } from '@prisma/client';
import { validateSync } from 'class-validator';
import { ApiController } from '../src/api';
import { CreateStudentDto, StudentExamsDto } from '../src/dto';
import { AuthRequest, decryptSecret, encryptSecret } from '../src/auth';
import { validateStudentProfile, studentSummarySelect } from '../src/student-profile';

// Synthetic identifier with a valid checksum, used only for validation tests.
const input = { name: ' Ola Testowa ', email: 'OLA@example.test', phone: '+48 123 456 789', pesel: '90010200006', birthDate: '1990-01-02', pkk: '12345678901234567890', courseType: 'FULL', hours: 30, bookingActive: true };
const request = (permissions: string[]) => ({ actor: { id: 'admin', permissions } }) as AuthRequest;
function fixture() {
  process.env.AUTH_ENCRYPTION_KEY = 'ab'.repeat(32);
  const calls: any[] = [];
  const tx: any = {
    role: { upsert: async () => ({ id: 'student-role', requiresMfa: false }) },
    user: { create: async (args: any) => { calls.push(args); return { id: 'user', student: { id: 'student' } }; } },
    hourEntry: { create: async (args: any) => calls.push(args) },
    audit: { create: async (args: any) => calls.push(args) },
  };
  const db: any = { $transaction: (fn: any) => fn(tx) };
  return { controller: new ApiController(db, { transact: (fn: any) => fn(tx) } as any), calls, tx };
}
test('student provisioning checks user and credit permissions before writing', async () => {
  const { controller, calls } = fixture();
  await assert.rejects(controller.createStudent(request([]), input), /Brak uprawnienia/);
  await assert.rejects(controller.createStudent(request(['users.manage']), input), /Brak uprawnienia/);
  assert.equal(calls.length, 0);
});
test('student provisioning creates normalized unverified account, ledger and audit without exposing password', async () => {
  const { controller, calls } = fixture();
  assert.deepEqual(await controller.createStudent(request(['users.manage', 'payments.confirm']), input), { id: 'student' });
  assert.equal(calls[0].data.email, 'ola@example.test');
  assert.equal(calls[0].data.name, 'Ola Testowa');
  assert.equal(calls[0].data.verifiedAt, undefined);
  assert.ok(calls[0].data.passwordHash);
  assert.deepEqual(calls[0].data.roles, { create: { roleId: 'student-role' } });
  const profile = calls[0].data.student.create;
  assert.equal(profile.phone, input.phone);
  assert.equal(profile.correspondenceAddress, null);
  assert.equal(profile.birthDate, input.birthDate);
  assert.equal(decryptSecret(profile.peselEncrypted), input.pesel);
  assert.equal('pesel' in profile, false);
  assert.equal(JSON.stringify(calls[2]).includes(input.pesel), false);
  assert.equal('peselEncrypted' in studentSummarySelect, false);
  assert.equal(calls[1].data.delta, 30);
  assert.equal(calls[2].data.action, 'student.created');
});
test('student details enforce PESEL checksum, birth date agreement and PKK for full courses', () => {
  validateStudentProfile(input);
  validateStudentProfile({ ...input, courseType: 'SUPPLEMENTARY', pkk: undefined });
  assert.throws(() => validateStudentProfile({ ...input, pkk: undefined }), /PKK/);
  assert.throws(() => validateStudentProfile({ ...input, pesel: '90010200004' }), /kontrolna/);
  assert.throws(() => validateStudentProfile({ ...input, birthDate: '1990-01-03' }), /datą urodzenia/);
  assert.throws(() => validateStudentProfile({ ...input, birthDate: '2990-01-02' }), /datę urodzenia/);
});
test('student can be created without credit permission with zero hours', async () => {
  const { controller, calls } = fixture();
  await controller.createStudent(request(['users.manage']), { ...input, hours: 0 });
  assert.equal(calls.length, 2);
});
test('duplicate student email produces actionable conflict', async () => {
  const { controller, tx } = fixture();
  tx.user.create = async () => { throw new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', clientVersion: '7' }); };
  await assert.rejects(controller.createStudent(request(['users.manage']), { ...input, hours: 0 }), /e-mail już istnieje/);
});
test('student DTO rejects invalid hours, course and PKK', () => {
  assert.equal(validateSync(Object.assign(new CreateStudentDto(), input)).length, 0);
  assert.equal(validateSync(Object.assign(new CreateStudentDto(), input, { correspondenceAddress: '' })).length, 0);
  assert.equal(validateSync(Object.assign(new CreateStudentDto(), input, { correspondenceAddress: 'Testowa 1, 00-001 Warszawa' })).length, 0);
  for (const patch of [{ hours: -1 }, { hours: 1.5 }, { hours: 501 }, { courseType: 'OTHER' }, { pkk: '123' }, { name: '  ' }, { phone: '' }, { birthDate: '1990-02-30' }, { pesel: '123' }]) {
    assert.ok(validateSync(Object.assign(new CreateStudentDto(), input, patch)).length > 0);
  }
});
test('hour correction appends difference and audit while preserving reservations', async () => {
  const { controller, tx, calls } = fixture();
  tx.student = { findUniqueOrThrow: async () => ({ id: 'student' }) };
  tx.hourEntry.aggregate = async () => ({ _sum: { delta: 20 } });
  tx.booking = { aggregate: async () => ({ _sum: { hours: 6 } }) };
  const req = request(['payments.confirm']);
  assert.deepEqual(await controller.studentHours(req, 'student'), { balance: 20, reserved: 6 });
  assert.throws(() => controller.setStudentHours(request([]), 'student', { hours: 10, expectedBalance: 20, reason: 'Correction' }), /Brak uprawnienia/);
  await assert.rejects(controller.setStudentHours(req, 'student', { hours: 10, expectedBalance: 19, reason: 'Correction' }), /Saldo zmieniło/);
  await assert.rejects(controller.setStudentHours(req, 'student', { hours: 5, expectedBalance: 20, reason: 'Correction' }), /zarezerwowanych/);
  assert.equal(calls.length, 0);
  await controller.setStudentHours(req, 'student', { hours: 10, expectedBalance: 20, reason: 'Correction' });
  assert.equal(calls[0].data.delta, -10);
  assert.deepEqual(calls[1].data.data, { before: 20, after: 10, reason: 'Correction' });
});
test('student edit preserves encrypted PESEL and separates profile edits from hours', async () => {
  const { controller, tx, calls } = fixture();
  const encrypted = encryptSecret(input.pesel);
  tx.student = {
    findUniqueOrThrow: async () => ({ id: 'student', userId: 'user', peselEncrypted: encrypted, user: { email: 'ola@example.test' } }),
    update: async (args: any) => { calls.push({ action: 'student.update', ...args }); return { id: 'student' }; },
  };
  tx.user.update = async (args: any) => { calls.push({ action: 'user.update', ...args }); };
  tx.session = { deleteMany: async () => { calls.push({ action: 'sessions.revoked' }); } };
  const { hours, bookingActive, pesel, ...edit } = input;
  await assert.rejects(controller.updateStudent(request([]), 'student', edit), /Brak uprawnienia/);
  await controller.updateStudent(request(['users.manage']), 'student', edit);
  const saved = calls.find(c => c.action === 'student.update');
  assert.equal('peselEncrypted' in saved.data, false);
  assert.equal('bookingActive' in saved.data, false);
  assert.equal(calls.some(c => c.action === 'sessions.revoked'), false);
  assert.equal(JSON.stringify(calls).includes(pesel), false);
  calls.length = 0;
  await controller.updateStudent(request(['users.manage']), 'student', { ...edit, email: 'new@example.test', courseType: 'SUPPLEMENTARY', correspondenceAddress: '', pesel });
  assert.equal(calls.find(c => c.action === 'user.update').data.verifiedAt, null);
  assert.ok(calls.some(c => c.action === 'sessions.revoked'));
  const profile = calls.find(c => c.action === 'student.update').data;
  assert.equal(profile.pkk, null);
  assert.equal(profile.correspondenceAddress, null);
  assert.equal(decryptSecret(profile.peselEncrypted), pesel);
  assert.equal(JSON.stringify(calls.at(-1)).includes(pesel), false);
});
test('student edit rejects birth date mismatching preserved PESEL before writing', async () => {
  const { controller, tx, calls } = fixture();
  tx.student = { findUniqueOrThrow: async () => ({ userId: 'user', peselEncrypted: encryptSecret(input.pesel), user: { email: input.email } }) };
  await assert.rejects(controller.updateStudent(request(['users.manage']), 'student', { ...input, pesel: undefined, birthDate: '1990-01-03' }), /datą urodzenia/);
  assert.equal(calls.length, 0);
});
test('exam flags accept booleans only and record before/after without altering hours', async () => {
  const { controller, tx, calls } = fixture();
  tx.student = {
    findUniqueOrThrow: async () => ({ courseType: 'FULL', internalTheoryPassed: false, internalPracticePassed: true, stateTheoryPassed: false, statePracticePassed: false }),
    update: async (args: any) => { calls.push({ action: 'profile', ...args }); return { id: 'student' }; },
  };
  const edit = { internalTheoryPassed: true, internalPracticePassed: false };
  assert.equal(validateSync(Object.assign(new StudentExamsDto(), edit)).length, 0);
  for (const value of ['true', 1, null]) assert.ok(validateSync(Object.assign(new StudentExamsDto(), edit, { statePracticePassed: value })).length > 0);
  assert.throws(() => controller.updateStudentExams(request([]), 'student', edit), /Brak uprawnienia/);
  assert.throws(() => controller.updateStudentExams(request(['users.manage']), 'student', {}), /Wybierz status/);
  await controller.updateStudentExams(request(['users.manage']), 'student', edit);
  assert.equal(calls[0].data.internalTheoryPassed, true);
  assert.equal(calls[0].data.internalPracticePassed, false);
  assert.equal('stateTheoryPassed' in calls[0].data, false);
  const audit = calls.find(c => c.data?.action === 'student.exams.updated');
  assert.deepEqual(audit.data.data, { before: { internalTheoryPassed: false, internalPracticePassed: true }, after: { internalTheoryPassed: true, internalPracticePassed: false } });
  tx.student.findUniqueOrThrow = async () => ({ courseType: 'SUPPLEMENTARY' });
  await assert.rejects(controller.updateStudentExams(request(['users.manage']), 'student', edit), /pełnego kursu/);
});
