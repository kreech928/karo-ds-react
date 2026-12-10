import 'reflect-metadata';
import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Secret, TOTP } from 'otpauth';
import { AuthService, SessionGuard, digest, encryptSecret, hashPassword } from '../src/auth';

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Authentication checks are development-only.');
  process.env.NODE_ENV = 'development'; process.env.DEV_DISABLE_MFA = 'false';
  const id = randomUUID(), roleId = randomUUID(), password = randomBytes(32).toString('base64url');
  const email = `auth-check-${id}@example.test`, totp = new TOTP({ secret: new Secret({ size: 20 }) });
  const auth = new AuthService(db as any);
  let createdRole = false, createdUser = false;
  try {
    await db.role.create({ data: { id: roleId, name: `Auth check ${roleId}`, requiresMfa: true, permissions: [] } }); createdRole = true;
    await db.user.create({ data: { id, name: 'Temporary authentication check', email, passwordHash: hashPassword(password), verifiedAt: new Date(), totpSecret: encryptSecret(totp.secret.base32), roles: { create: { roleId } } } }); createdUser = true;
    const first = await auth.login(email, password);
    if (!first.mfaRequired) throw new Error('Expected second factor');
    assert.equal(await db.session.count({ where: { userId: id } }), 0);
    assert.ok(await db.mfaChallenge.findUnique({ where: { id: digest(first.challengeToken) } }));
    let wrong = '000000';
    for (let n = 0; totp.validate({ token: wrong, window: 1 }) !== null; n++) wrong = String(n + 1).padStart(6, '0');
    for (let n = 0; n < 5; n++) await assert.rejects(auth.completeMfa(first.challengeToken, wrong), /Nieprawidłowy kod/);
    assert.equal(await db.mfaChallenge.count({ where: { userId: id } }), 0);
    const next = await auth.login(email, password);
    if (!next.mfaRequired) throw new Error('Expected second factor');
    const code = totp.generate();
    const attempts = await Promise.allSettled([auth.completeMfa(next.challengeToken, code), auth.completeMfa(next.challengeToken, code)]);
    assert.equal(attempts.filter(value => value.status === 'fulfilled').length, 1);
    assert.equal(await db.session.count({ where: { userId: id } }), 1);
    assert.equal(await db.mfaChallenge.count({ where: { userId: id } }), 0);
    await assert.rejects(auth.completeMfa(next.challengeToken, code));
    process.env.DEV_DISABLE_MFA = 'true';
    const developmentLogin = await auth.login(email, password);
    if (developmentLogin.mfaRequired) throw new Error('Expected development bypass');
    const context: any = { switchToHttp: () => ({ getRequest: () => ({ method: 'GET', cookies: { karo_session: developmentLogin.token } }) }) };
    assert.equal(await new SessionGuard(db as any).canActivate(context), true);
    process.env.DEV_DISABLE_MFA = 'false';
    await assert.rejects(new SessionGuard(db as any).canActivate(context), /ponownie z MFA/);
    const pending = await auth.login(email, password);
    assert.equal(pending.mfaRequired, true);
    await db.user.update({ where: { id }, data: { active: false } });
    assert.equal(await db.session.count({ where: { userId: id } }), 0);
    assert.equal(await db.mfaChallenge.count({ where: { userId: id } }), 0);
  } finally {
    // Delete only fixture records created by this invocation, using their exact UUIDs.
    if (createdUser) await db.user.delete({ where: { id } });
    if (createdRole) await db.role.delete({ where: { id: roleId } });
  }
  console.log('PostgreSQL auth checks passed: separate MFA stages, attempt limit, concurrent one-use completion, development bypass and session enforcement, deactivation cleanup. Temporary account and role removed.');
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Authentication check failed.'); process.exitCode = 1; }).finally(() => db.$disconnect());
