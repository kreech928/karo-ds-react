import 'reflect-metadata';
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { encryptSecret, hashPassword } from '../src/auth';
import { validateStudentProfile } from '../src/student-profile';

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const actorId = 'system:seed-students';
const fixtures = [
  { name: 'Anna Testowa', date: '2002-03-14', full: true, active: true, booking: true, hours: 30 },
  { name: 'Łukasz Przykładowy', date: '1998-07-22', full: true, active: true, booking: true, hours: 22 },
  { name: 'Zofia Demonstracyjna', date: '2005-11-09', full: true, active: true, booking: false, hours: 30 },
  { name: 'Michał Testowy', date: '2001-01-18', full: true, active: false, booking: false, hours: 18 },
  { name: 'Julia Przykładowa', date: '2006-06-05', full: true, active: true, booking: true, hours: 10 },
  { name: 'Paweł Demonstracyjny', date: '1995-12-02', full: true, active: true, booking: false, hours: 0 },
  { name: 'Natalia Testowa', date: '2003-09-27', full: true, active: true, booking: true, hours: 26 },
  { name: 'Jakub Przykładowy', date: '2004-04-16', full: true, active: false, booking: false, hours: 30 },
  { name: 'Agnieszka Demonstracyjna', date: '1988-08-11', full: false, active: true, booking: true, hours: 6 },
  { name: 'Tomasz Testowy', date: '1990-02-21', full: false, active: true, booking: true, hours: 12 },
  { name: 'Karolina Przykładowa', date: '1997-10-03', full: false, active: true, booking: false, hours: 0 },
  { name: 'Piotr Demonstracyjny', date: '1985-05-30', full: false, active: false, booking: false, hours: 4 },
];

// Synthetic test identifiers: date-encoded prefix plus fixture sequence and checksum.
function syntheticPesel(date: string, index: number) {
  const [year, month, day] = date.split('-').map(Number);
  const prefix = String(year % 100).padStart(2, '0') + String(month + (year >= 2000 ? 20 : 0)).padStart(2, '0') + String(day).padStart(2, '0') + String(index).padStart(4, '0');
  const sum = [1, 3, 7, 9, 1, 3, 7, 9, 1, 3].reduce((total, weight, i) => total + weight * Number(prefix[i]), 0);
  return prefix + String((10 - sum % 10) % 10);
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Test student seeding is disabled in production.');
  if (!process.env.DATABASE_URL) throw new Error('Configure DATABASE_URL first.');
  const result = await db.$transaction(async tx => {
    const role = await tx.role.upsert({ where: { name: 'Kursant' }, create: { name: 'Kursant', permissions: ['chat.own'], requiresMfa: false }, update: {} });
    if (role.requiresMfa) throw new Error('Kursant role requires MFA; test accounts cannot be assigned this role.');
    let created = 0, skipped = 0;
    for (const [index, fixture] of fixtures.entries()) {
      const email = `karo.student.${String(index + 1).padStart(2, '0')}@example.test`;
      if (await tx.user.findUnique({ where: { email }, select: { id: true } })) { skipped++; continue; }
      const courseType = fixture.full ? 'FULL' : 'SUPPLEMENTARY';
      const pkk = fixture.full ? '9999000000000000' + String(index + 1).padStart(4, '0') : undefined;
      const pesel = syntheticPesel(fixture.date, index + 1);
      validateStudentProfile({ birthDate: fixture.date, pesel, courseType, pkk });
      const user = await tx.user.create({ data: {
        name: fixture.name, email, active: fixture.active,
        passwordHash: hashPassword(randomBytes(32).toString('base64url')),
        roles: { create: { roleId: role.id } },
        student: { create: {
          courseType, pkk, phone: '000' + String(index + 1).padStart(6, '0'),
          birthDate: fixture.date, peselEncrypted: encryptSecret(pesel),
          correspondenceAddress: index % 3 === 0 ? null : `ul. Testowa ${index + 1}, 00-000 Miasto Testowe`,
          bookingActive: fixture.booking,
          blockReason: fixture.booking ? null : 'Przykładowa blokada — dane testowe',
        } },
      }, select: { student: { select: { id: true } } } });
      if (fixture.hours) await tx.hourEntry.create({ data: { studentId: user.student!.id, delta: fixture.hours, reason: 'Testowa pula godzin — dane demonstracyjne', actorId } });
      await tx.audit.create({ data: { actorId, action: 'student.seeded', targetId: user.student!.id, data: { fixture: index + 1 } } });
      created++;
    }
    return { created, skipped };
  }, { timeout: 30000 });
  console.log(`Test students: created ${result.created}, skipped ${result.skipped}. Existing records were preserved.`);
  console.log('Accounts use example.test email addresses and remain unverified with undisclosed random passwords. No invitations sent.');
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Student seed failed.'); process.exitCode = 1; }).finally(() => db.$disconnect());
