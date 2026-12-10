import 'reflect-metadata';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { AuthController } from '../src/api';
import { digest } from '../src/auth';
import { appOrigins, requireAppOrigin } from '../src/origins';

const keys = ['APP_ORIGIN', 'APP_ADDITIONAL_ORIGINS'];
const original = keys.map(key => process.env[key]);
afterEach(() => keys.forEach((key, i) => { if (original[i] === undefined) delete process.env[key]; else process.env[key] = original[i]; }));

test('LAN and explicitly allowed local origins work without accepting arbitrary origins', () => {
  process.env.APP_ORIGIN = 'http://192.168.100.6:5173';
  process.env.APP_ADDITIONAL_ORIGINS = ' http://localhost:5173, http://127.0.0.1:5173, http://localhost:5173 ';
  assert.equal(appOrigins().length, 3);
  requireAppOrigin('http://localhost:5173');
  requireAppOrigin('http://192.168.100.6:5173');
  for (const origin of [undefined, 'null', 'http://other.example', 'http://localhost:5174', 'http://192.168.100.6:5173.evil.test']) assert.throws(() => requireAppOrigin(origin));
});

test('logout revokes presented tokens and clears cookies without requiring a valid session', async () => {
  process.env.APP_ORIGIN = 'http://localhost:5173';
  const revoked: any[] = [], challenges: any[] = [], cleared: any[] = [];
  const db: any = { session: { deleteMany: async (query: any) => { revoked.push(query); return { count: 0 }; } }, mfaChallenge: { deleteMany: async (query: any) => { challenges.push(query); return { count: 0 }; } } };
  const controller = new AuthController({} as any, db);
  const res: any = { clearCookie: (...args: any[]) => cleared.push(args) };
  assert.deepEqual(await controller.logout({ headers: { origin: process.env.APP_ORIGIN }, cookies: { karo_session: 'expired-token', karo_mfa: 'pending-challenge' } } as any, res), { ok: true });
  assert.deepEqual(revoked, [{ where: { id: digest('expired-token') } }]);
  assert.deepEqual(challenges, [{ where: { id: digest('pending-challenge') } }]);
  assert.deepEqual(cleared, [['karo_session', { path: '/api' }], ['karo_mfa', { path: '/api/auth' }]]);
  await controller.logout({ headers: { origin: process.env.APP_ORIGIN } } as any, res);
  assert.equal(revoked.length, 1);
  assert.equal(cleared.length, 4);
  await assert.rejects(controller.logout({ headers: { origin: 'http://untrusted.example' }, cookies: { karo_session: 'token' } } as any, res));
  assert.equal(revoked.length, 1); assert.equal(cleared.length, 4);
});
