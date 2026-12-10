import 'reflect-metadata';
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { AuthService, digest, encryptSecret, hashPassword } from '../src/auth';
import { validateStudentProfile } from '../src/student-profile';

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const actorId = 'system:create-test-accounts';

async function main() {
  if (process.env.NODE_ENV !== 'development') throw new Error('Test login accounts can only be created in development mode.');
  const accounts = await db.$transaction(async tx => {
    const result: { type: string; email: string; password: string }[] = [];
    for (const type of ['student', 'instructor']) {
      const name = type === 'student' ? 'Kursant' : 'Instruktor';
      const role = await tx.role.upsert({ where: { name }, update: {}, create: {
        name, requiresMfa: false,
        permissions: type === 'student' ? ['chat.own'] : ['calendar.own', 'settlement.own', 'payments.confirm', 'chat.own'],
      } });
      if (role.requiresMfa) throw new Error(`${name} requires MFA. Configure a separate test role before creating these accounts.`);
      let email = `${name.toLowerCase()}.test@example.test`;
      // Preserve existing accounts and their passwords, including previous fixtures.
      if (await tx.user.findUnique({ where: { email }, select: { id: true } })) email = `${name.toLowerCase()}.test.${randomBytes(6).toString('hex')}@example.test`;
      const password = randomBytes(18).toString('base64url');
      const birthDate = '2000-01-01';
      const pesel = '00210100004'; // Synthetic fixture with a valid date and checksum.
      const pkk = '99990000000000009999';
      if (type === 'student') validateStudentProfile({ birthDate, pesel, courseType: 'FULL', pkk });
      const user = await tx.user.create({ data: {
        name: type === 'student' ? 'Kursant Testowy' : 'Instruktor Testowy', email,
        passwordHash: hashPassword(password), active: true, verifiedAt: new Date(),
        roles: { create: { roleId: role.id } },
        ...(type === 'student' ? { student: { create: {
          courseType: 'FULL', birthDate, pkk, peselEncrypted: encryptSecret(pesel),
          phone: '000000101', bookingActive: true,
        } } } : { instructor: { create: {
          givenNames: 'Instruktor', familyNames: 'Testowy', birthDate: '1990-01-01',
          phone: '000000102', instructorNumber: `TEST-${randomBytes(6).toString('hex')}`,
          licenseValidUntil: '2030-12-31',
        } } }),
      }, select: { id: true, student: { select: { id: true } }, instructor: { select: { id: true } } } });
      if (user.student) await tx.hourEntry.create({ data: {
        studentId: user.student.id, delta: 30, reason: 'Testowe konto logowania — początkowa pula 30 h', actorId,
      } });
      await tx.audit.create({ data: { actorId, action: 'test-account.created', targetId: user.id, data: { type, developmentOnly: true } } });
      result.push({ type, email, password });
    }
    return result;
  });
  const auth = new AuthService(db as any);
  for (const account of accounts) {
    const login = await auth.login(account.email, account.password);
    if (login.mfaRequired) throw new Error('Unexpected MFA challenge for a test account.');
    await db.session.deleteMany({ where: { id: digest(login.token) } });
  }
  console.log('Created and verified two development login accounts. No existing accounts were changed; verification sessions removed.');
  console.log(JSON.stringify(accounts, null, 2));
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Test account creation failed.'); process.exitCode = 1; }).finally(() => db.$disconnect());
