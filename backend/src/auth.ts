import { requireAppOrigin } from './origins';
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException, Inject } from '@nestjs/common';
import { randomBytes, scryptSync, timingSafeEqual, createHash, createCipheriv, createDecipheriv } from 'node:crypto';
import { TOTP, Secret } from 'otpauth';
import { Db } from './db';
import type { Request } from 'express';

export type Actor = { id: string; permissions: string[] };
export type AuthRequest = Request & { actor: Actor };
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
function key() {
  const hex = process.env.AUTH_ENCRYPTION_KEY || '';
  if (!/^[a-f0-9]{64}$/i.test(hex)) throw new Error('AUTH_ENCRYPTION_KEY must contain 32 random bytes in hex.');
  return Buffer.from(hex, 'hex');
}
export function encryptSecret(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map(x => x.toString('hex')).join(':');
}
export function decryptSecret(value: string) {
  const [iv, tag, data] = value.split(':').map(x => Buffer.from(x, 'hex'));
  const cipher = createDecipheriv('aes-256-gcm', key(), iv);
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(data), cipher.final()]).toString('utf8');
}
export function requirePermission(actor: Actor, permission: string) {
  if (!actor.permissions.includes(permission)) throw new ForbiddenException('Brak uprawnienia.');
}

export function developmentMfaBypass() {
  return process.env.NODE_ENV === 'development' && process.env.DEV_DISABLE_MFA === 'true';
}
const roleInclude = { roles: { include: { role: true } } } as const;
const credentialHash = (user: { passwordHash: string; totpSecret: string | null; email: string }) => digest(user.passwordHash + ':' + (user.totpSecret || '') + ':' + user.email);

@Injectable()
export class AuthService {
  constructor(@Inject(Db) private db: Db) {}
  async login(email: string, password: string) {
    const user = await this.db.user.findUnique({ where: { email: email.toLowerCase().trim() }, include: roleInclude });
    const valid = verifyPassword(password, user?.passwordHash || `${'0'.repeat(32)}:${'0'.repeat(128)}`);
    if (!user || !valid || !user.active || !user.verifiedAt) throw new UnauthorizedException('Nieprawidłowe dane lub nieaktywne konto.');
    if (!developmentMfaBypass() && user.roles.some(entry => entry.role.requiresMfa)) {
      if (!user.totpSecret) throw new UnauthorizedException('MFA nie jest skonfigurowane. Skontaktuj się z administratorem.');
      const challengeToken = randomBytes(32).toString('base64url');
      const now = new Date();
      await this.db.mfaChallenge.deleteMany({ where: { expiresAt: { lte: now } } });
      await this.db.mfaChallenge.create({ data: { id: digest(challengeToken), userId: user.id, credentialHash: credentialHash(user), expiresAt: new Date(now.getTime() + 5 * 60_000) } });
      return { mfaRequired: true as const, challengeToken };
    }
    return this.issueSession(this.db, user, false);
  }

  async completeMfa(token: string | undefined, code: string) {
    if (!token) throw new UnauthorizedException('Sesja logowania wygasła. Zaloguj się ponownie.');
    const id = digest(token);
    const challenge = await this.db.mfaChallenge.findUnique({ where: { id }, include: { user: { include: roleInclude } } });
    const user = challenge?.user;
    if (!challenge || challenge.expiresAt <= new Date() || challenge.attempts >= 5 || !user?.active || !user.verifiedAt || !user.totpSecret || credentialHash(user) !== challenge.credentialHash) {
      await this.db.mfaChallenge.deleteMany({ where: { id } });
      throw new UnauthorizedException('Sesja logowania wygasła. Zaloguj się ponownie.');
    }
    // Persist failed attempts outside the final transaction so rollback cannot reset them.
    const attempt = await this.db.mfaChallenge.updateMany({ where: { id, attempts: { lt: 5 }, expiresAt: { gt: new Date() } }, data: { attempts: { increment: 1 } } });
    if (!attempt.count) throw new UnauthorizedException('Wyczerpano próby logowania. Zaloguj się ponownie.');
    const timestamp = Date.now();
    const totp = new TOTP({ secret: Secret.fromBase32(decryptSecret(user.totpSecret)) });
    const delta = totp.validate({ token: code, timestamp, window: 1 });
    if (delta === null) {
      if (challenge.attempts >= 4) await this.db.mfaChallenge.deleteMany({ where: { id } });
      throw new UnauthorizedException('Nieprawidłowy kod.');
    }
    const step = BigInt(Math.floor(timestamp / 30_000) + delta);
    return this.db.$transaction(async tx => {
      const current = await tx.user.findUnique({ where: { id: user.id }, include: roleInclude });
      if (!current?.active || !current.verifiedAt || credentialHash(current) !== challenge.credentialHash) throw new UnauthorizedException('Sesja logowania wygasła. Zaloguj się ponownie.');
      const consumed = await tx.mfaChallenge.deleteMany({ where: { id, expiresAt: { gt: new Date() } } });
      if (!consumed.count) throw new UnauthorizedException('Ta próba logowania została już wykorzystana lub wygasła.');
      const updated = await tx.user.updateMany({ where: { id: user.id, active: true, verifiedAt: { not: null }, email: user.email, passwordHash: user.passwordHash, totpSecret: user.totpSecret, OR: [{ lastTotpStep: null }, { lastTotpStep: { lt: step } }] }, data: { lastTotpStep: step } });
      if (!updated.count) throw new UnauthorizedException('Kod został już użyty.');
      return this.issueSession(tx, current, true);
    });
  }

  private async issueSession(db: Pick<Db, 'session'>, user: { id: string; name: string; email: string }, mfaVerified: boolean) {
    const token = randomBytes(32).toString('base64url');
    await db.session.create({ data: { id: digest(token), userId: user.id, mfaVerified, expiresAt: new Date(Date.now() + 8 * 3_600_000) } });
    return { mfaRequired: false as const, token, user: { id: user.id, name: user.name, email: user.email } };
  }
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(Db) private db: Db) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) requireAppOrigin(req.headers.origin);
    const token = req.cookies?.karo_session;
    if (!token) throw new UnauthorizedException();
    const session = await this.db.session.findUnique({ where: { id: digest(token) }, include: { user: { include: { roles: { include: { role: true } } } } } });
    if (!session || session.expiresAt < new Date() || !session.user.active) throw new UnauthorizedException();
    if (!developmentMfaBypass() && session.user.roles.some(x => x.role.requiresMfa) && !session.mfaVerified) throw new UnauthorizedException('Zaloguj się ponownie z MFA.');
    req.actor = { id: session.userId, permissions: [...new Set(session.user.roles.flatMap(x => x.role.permissions))] };
    return true;
  }
}
