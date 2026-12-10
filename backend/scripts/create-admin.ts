import 'reflect-metadata';
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { TOTP, Secret } from 'otpauth';
import { encryptSecret, hashPassword } from '../src/auth';
import { PERMISSIONS } from '../src/policy';

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
async function main() {
  const email = process.env.ADMIN_EMAIL?.toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 12) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (minimum 12 characters).');
  if (await db.user.count()) throw new Error('Bootstrap requires an empty user table. It never overwrites accounts.');
  const secret = new Secret({ size: 20 });
  await db.$transaction(async tx => {
    const admin = await tx.role.create({ data: { name: 'Administrator', permissions: [...PERMISSIONS], requiresMfa: true } });
    await tx.role.create({ data: { name: 'Instruktor', permissions: ['calendar.own', 'settlement.own', 'payments.confirm', 'chat.own'] } });
    await tx.user.create({ data: { email, name: 'Administrator', passwordHash: hashPassword(password), verifiedAt: new Date(), totpSecret: encryptSecret(secret.base32), roles: { create: { roleId: admin.id } } } });
  });
  console.log('Add this URI to your authenticator. Store it privately; it is shown only during bootstrap:');
  console.log(new TOTP({ issuer: 'Karo', label: email, secret }).toString());
}
main().finally(() => db.$disconnect());
