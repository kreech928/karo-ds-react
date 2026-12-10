import 'reflect-metadata';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Secret, TOTP } from 'otpauth';
import { AuthService, SessionGuard, developmentMfaBypass, digest, encryptSecret, hashPassword } from '../src/auth';
import { AuthController } from '../src/api';

const envKeys = ['NODE_ENV', 'DEV_DISABLE_MFA', 'AUTH_ENCRYPTION_KEY', 'APP_ORIGIN'];
const originalEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
beforeEach(() => { process.env.NODE_ENV = 'production'; process.env.DEV_DISABLE_MFA = 'false'; process.env.AUTH_ENCRYPTION_KEY = 'ab'.repeat(32); process.env.APP_ORIGIN = 'http://localhost:5173'; });
afterEach(() => { for (const key of envKeys) { if (originalEnv[key] === undefined) delete process.env[key]; else process.env[key] = originalEnv[key]; } });

function fixture() {
  const totp = new TOTP({ secret: new Secret({ size: 20 }) });
  let user: any = { id: 'user', name: 'Test Admin', email: 'admin@example.test', passwordHash: hashPassword('test-password-only'), active: true, verifiedAt: new Date(), totpSecret: encryptSecret(totp.secret.base32), lastTotpStep: null, roles: [{ role: { requiresMfa: true, permissions: ['users.manage'] } }] };
  let challenges = new Map<string, any>(), sessions: any[] = [];
  const db: any = {
    user: { findUnique: async () => structuredClone(user), updateMany: async ({ where, data }: any) => {
      if (!user.active || !user.verifiedAt || user.passwordHash !== where.passwordHash || user.email !== where.email || user.totpSecret !== where.totpSecret || (user.lastTotpStep !== null && user.lastTotpStep >= data.lastTotpStep)) return { count: 0 };
      user.lastTotpStep = data.lastTotpStep; return { count: 1 };
    } },
    mfaChallenge: {
      create: async ({ data }: any) => { challenges.set(data.id, { ...data, attempts: 0 }); },
      findUnique: async ({ where }: any) => challenges.has(where.id) ? { ...structuredClone(challenges.get(where.id)), user: structuredClone(user) } : null,
      updateMany: async ({ where }: any) => { const challenge = challenges.get(where.id); if (!challenge || challenge.attempts >= 5 || challenge.expiresAt <= new Date()) return { count: 0 }; challenge.attempts++; return { count: 1 }; },
      deleteMany: async ({ where }: any) => { let count = 0; for (const [id, row] of challenges) if ((where.id ? id === where.id : row.expiresAt <= where.expiresAt.lte) && (!where.expiresAt?.gt || row.expiresAt > where.expiresAt.gt)) { challenges.delete(id); count++; } return { count }; },
    },
    session: {
      create: async ({ data }: any) => { sessions.push(data); },
      findUnique: async ({ where }: any) => { const session = sessions.find(value => value.id === where.id); return session ? { ...session, user } : null; },
    },
    $transaction: async (fn: any) => {
      const snapshot = structuredClone({ user, challenges, sessions });
      try { return await fn(db); } catch (error) { user = snapshot.user; challenges = snapshot.challenges; sessions = snapshot.sessions; throw error; }
    },
  };
  const auth = new AuthService(db);
  const correctCode = () => totp.generate({ timestamp: Date.now() });
  const wrongCode = () => { for (let n = 0; n < 100; n++) { const token = String(n).padStart(6, '0'); if (totp.validate({ token, window: 1 }) === null) return token; } throw new Error('No invalid code'); };
  return { db, auth, correctCode, wrongCode, getUser: () => user, getSessions: () => sessions, getChallenges: () => challenges };
}

test('MFA login creates only a short-lived challenge until the second step succeeds', async () => {
  const f = fixture();
  const first = await f.auth.login(' ADMIN@example.test ', 'test-password-only');
  assert.ok(first.mfaRequired);
  if (!first.mfaRequired) return;
  assert.equal(f.getSessions().length, 0);
  assert.ok(f.getChallenges().has(digest(first.challengeToken)));
  assert.ok(!f.getChallenges().has(first.challengeToken));
  const signedIn = await f.auth.completeMfa(first.challengeToken, f.correctCode());
  assert.equal(signedIn.user.id, 'user');
  assert.equal(f.getSessions().length, 1);
  assert.equal(f.getSessions()[0].mfaVerified, true);
  assert.equal(f.getChallenges().size, 0);
  await assert.rejects(f.auth.completeMfa(first.challengeToken, f.correctCode()), /wygasła/);
  const again = await f.auth.login('admin@example.test', 'test-password-only');
  if (!again.mfaRequired) throw new Error('Expected MFA');
  await assert.rejects(f.auth.completeMfa(again.challengeToken, f.correctCode()), /już użyty/);
  assert.equal(f.getSessions().length, 1);
});
test('five incorrect MFA attempts consume the challenge without creating sessions', async () => {
  const f = fixture(); const first = await f.auth.login('admin@example.test', 'test-password-only');
  if (!first.mfaRequired) throw new Error('Expected MFA');
  for (let n = 0; n < 5; n++) await assert.rejects(f.auth.completeMfa(first.challengeToken, f.wrongCode()), /Nieprawidłowy kod/);
  assert.equal(f.getChallenges().size, 0);
  assert.equal(f.getSessions().length, 0);
  await assert.rejects(f.auth.completeMfa(first.challengeToken, f.correctCode()), /wygasła/);
});
test('expired challenges, changed credentials and inactive accounts cannot finish MFA', async () => {
  for (const change of ['expiry', 'password', 'email', 'inactive']) {
    const f = fixture(); const first = await f.auth.login('admin@example.test', 'test-password-only');
    if (!first.mfaRequired) throw new Error('Expected MFA');
    if (change === 'expiry') f.getChallenges().get(digest(first.challengeToken)).expiresAt = new Date(0);
    if (change === 'password') f.getUser().passwordHash = hashPassword('another-test-password');
    if (change === 'email') f.getUser().email = 'changed@example.test';
    if (change === 'inactive') f.getUser().active = false;
    await assert.rejects(f.auth.completeMfa(first.challengeToken, f.correctCode()), /wygasła/);
    assert.equal(f.getSessions().length, 0);
  }
});
test('development bypass requires both explicit development mode and the flag', async () => {
  process.env.DEV_DISABLE_MFA = 'true';
  for (const mode of ['production', 'test', '']) { process.env.NODE_ENV = mode; assert.equal(developmentMfaBypass(), false); }
  process.env.NODE_ENV = 'development';
  const f = fixture();
  const result = await f.auth.login('admin@example.test', 'test-password-only');
  assert.equal(result.mfaRequired, false);
  assert.equal(f.getSessions()[0].mfaVerified, false);
  if (result.mfaRequired) throw new Error('Expected development login');
  const request: any = { method: 'GET', cookies: { karo_session: result.token } };
  const context: any = { switchToHttp: () => ({ getRequest: () => request }) };
  assert.equal(await new SessionGuard(f.db).canActivate(context), true);
  process.env.DEV_DISABLE_MFA = 'false';
  await assert.rejects(new SessionGuard(f.db).canActivate(context), /ponownie z MFA/);
});
test('development mode does not bypass password, activation or email verification', async () => {
  process.env.NODE_ENV = 'development'; process.env.DEV_DISABLE_MFA = 'true';
  const f = fixture();
  await assert.rejects(f.auth.login('admin@example.test', 'incorrect'), /Nieprawidłowe dane/);
  f.getUser().active = false;
  await assert.rejects(f.auth.login('admin@example.test', 'test-password-only'), /Nieprawidłowe dane/);
  f.getUser().active = true; f.getUser().verifiedAt = null;
  await assert.rejects(f.auth.login('admin@example.test', 'test-password-only'), /Nieprawidłowe dane/);
  assert.equal(f.getSessions().length, 0);
});
test('accounts without MFA sign in directly with the development bypass disabled', async () => {
  const f = fixture(); f.getUser().roles = [];
  const result = await f.auth.login('admin@example.test', 'test-password-only');
  assert.equal(result.mfaRequired, false);
  assert.equal(f.getChallenges().size, 0);
});
test('auth controller sets only a challenge cookie in stage one and validates Origin in both stages', async () => {
  const f = fixture(), controller = new AuthController(f.auth, f.db), cookies: any[] = [];
  const response: any = { cookie: (...args: any[]) => cookies.push(args), clearCookie: () => {} };
  const request: any = { headers: { origin: process.env.APP_ORIGIN }, cookies: {} };
  assert.deepEqual(await controller.login({ email: 'admin@example.test', password: 'test-password-only' }, request, response), { mfaRequired: true });
  assert.equal(cookies.length, 1);
  assert.equal(cookies[0][0], 'karo_mfa');
  assert.equal(cookies[0][2].httpOnly, true);
  assert.equal(cookies[0][2].secure, true);
  request.cookies.karo_mfa = cookies[0][1];
  assert.equal((await controller.mfa({ code: f.correctCode() }, request, response)).id, 'user');
  assert.equal(cookies[1][0], 'karo_session');
  request.headers.origin = 'http://other.example.test';
  await assert.rejects(controller.login({ email: 'admin@example.test', password: 'test-password-only' }, request, response));
  await assert.rejects(controller.mfa({ code: f.correctCode() }, request, response));
});
