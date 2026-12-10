import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiController } from '../src/api';
import { AuthRequest, encryptSecret } from '../src/auth';

test('full student details require user permission and exclude encrypted identifiers and credentials', async () => {
  process.env.AUTH_ENCRYPTION_KEY = 'ab'.repeat(32);
  let projection: any;
  const startedAt = new Date('2026-01-01');
  const attendanceQueries: any[] = [];
  const tx: any = {
    student: { findUniqueOrThrow: async (args: any) => { projection = args.select; return { id: 'student', trainingStartedAt: startedAt, archivedBy: 'admin', peselEncrypted: encryptSecret('90010200006'), user: { name: 'Test', roles: [] } }; } },
    hourEntry: { aggregate: async () => ({ _sum: { delta: 4 } }) },
    booking: { aggregate: async (args: any) => { attendanceQueries.push(args); return { _sum: { attended: 26, hours: 0 } }; } },
    user: { findUnique: async () => ({ name: 'Administrator' }) },
  };
  const controller = new ApiController({} as any, { transact: (fn: any) => fn(tx) } as any);
  assert.throws(() => controller.studentDetails({ actor: { id: 'student', permissions: [] } } as unknown as AuthRequest, 'student'), /Brak uprawnienia/);
  assert.equal(projection, undefined);
  const result = await controller.studentDetails({ actor: { id: 'admin', permissions: ['users.manage'] } } as unknown as AuthRequest, 'student');
  assert.equal(result.pesel, '90010200006');
  assert.equal('peselEncrypted' in result, false);
  assert.equal(projection.user.select.passwordHash, undefined);
  assert.equal(projection.user.select.totpSecret, undefined);
  assert.equal(result.archivedByName, 'Administrator');
  assert.deepEqual(result.summary, { balance: 4, attended: 26, reserved: 0 });
  assert.deepEqual(attendanceQueries[0].where.start, { gte: startedAt });
});
