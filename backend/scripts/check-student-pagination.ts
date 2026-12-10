import 'reflect-metadata';
import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { listStudents, StudentListQuery } from '../src/student-list';
import { ApiController } from '../src/api';
import type { AuthRequest } from '../src/auth';

// All fixtures are rolled back, including on assertion failure.
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const rollback = new Error('pagination-check-rollback');
async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Run database checks only in development.');
  const marker = randomUUID();
  try {
    await db.$transaction(async tx => {
      const users = Array.from({ length: 206 }, (_, index) => ({ id: randomUUID(), name: `Łukasz Pagination ${String(index).padStart(3, '0')}`, email: `${marker}.${index}@example.test`, passwordHash: 'unusable-test-password', active: false }));
      await tx.user.createMany({ data: users });
      await tx.student.createMany({ data: users.map((user, index) => ({ userId: user.id, courseType: 'FULL', bookingActive: false, internalTheoryPassed: index === 205, phone: '000 123 456' })) });
      const base = Object.assign(new StudentListQuery(), { search: marker });
      const first = await listStudents(tx, base);
      assert.equal(first.total, 206);
      assert.equal(first.items.length, 25);
      assert.equal(first.pages, 9);
      const last = await listStudents(tx, Object.assign(new StudentListQuery(), base, { page: 9 }));
      assert.equal(last.items.length, 6);
      assert.equal(last.items[5].user.email, users[205].email);
      const found = await listStudents(tx, Object.assign(new StudentListQuery(), base, { search: marker + ' lukasz 205', internalTheoryPassed: 'true', active: 'false' }));
      assert.equal(found.total, 1);
      assert.equal(found.items[0].user.email, users[205].email);
      const phone = await listStudents(tx, Object.assign(new StudentListQuery(), base, { search: marker + ' 000123456', sort: 'phone', direction: 'desc' }));
      assert.equal(phone.total, 206);
      const none = await listStudents(tx, Object.assign(new StudentListQuery(), base, { statePracticePassed: 'na' }));
      assert.equal(none.total, 0);
      for (const sort of ['name', 'email', 'phone', 'course', 'active', 'booking', 'internalTheoryPassed', 'internalPracticePassed', 'stateTheoryPassed', 'statePracticePassed']) {
        const sorted = await listStudents(tx, Object.assign(new StudentListQuery(), base, { sort, direction: 'desc' }));
        assert.equal(sorted.items.length, 25);
      }
      const controller = new ApiController(tx as any, { transact: (fn: any) => fn(tx) } as any);
      const actor = { actor: { id: 'pagination-check', permissions: ['users.manage', 'payments.confirm'] } } as AuthRequest;
      const userId = first.items[0].userId;
      await tx.user.update({ where: { id: userId }, data: { active: true } });
      await tx.student.update({ where: { id: first.items[0].id }, data: { bookingActive: true } });
      await tx.session.create({ data: { id: randomUUID(), userId, expiresAt: new Date(Date.now() + 3600000) } });
      const archived = await controller.archiveStudent(actor, first.items[0].id, { reason: 'WITHDRAWN', comment: 'Temporary archive integration check', refundAmountCents: 12345 });
      assert.equal(archived.bookingActive, false);
      assert.equal(archived.refundAmountCents, 12345);
      assert.ok(archived.archivedAt);
      assert.equal((await tx.user.findUniqueOrThrow({ where: { id: userId } })).active, false);
      assert.equal(await tx.session.count({ where: { userId } }), 0);
      const activeAfter = await listStudents(tx, base);
      const archiveAfter = await listStudents(tx, Object.assign(new StudentListQuery(), base, { archived: 'true', sort: 'archivedAt' }));
      assert.equal(activeAfter.total, 205);
      assert.equal(archiveAfter.total, 1);
      assert.equal(archiveAfter.items[0].archiveComment, 'Temporary archive integration check');
      await assert.rejects(controller.activation(actor, archived.id, { active: true, reason: 'Should be blocked' }), /w archiwum/);
      const otherUser = users[1].id;
      await tx.user.update({ where: { id: otherUser }, data: { active: true } });
      await tx.student.update({ where: { userId: otherUser }, data: { bookingActive: true } });
      await tx.session.create({ data: { id: randomUUID(), userId: otherUser, expiresAt: new Date(Date.now() + 3600000) } });
      await tx.user.update({ where: { id: otherUser }, data: { active: false } });
      assert.equal((await tx.student.findUniqueOrThrow({ where: { userId: otherUser } })).bookingActive, false);
      assert.equal(await tx.session.count({ where: { userId: otherUser } }), 0);
      await tx.student.update({ where: { userId: otherUser }, data: { bookingActive: true } });
      assert.equal((await tx.student.findUniqueOrThrow({ where: { userId: otherUser } })).bookingActive, false);
      await tx.user.update({ where: { id: otherUser }, data: { active: true } });
      assert.equal((await tx.student.findUniqueOrThrow({ where: { userId: otherUser } })).bookingActive, false);
      await tx.hourEntry.create({ data: { studentId: archived.id, delta: 4, actorId: 'pagination-check', reason: 'Temporary previous balance' } });
      assert.equal((await controller.restoreInfo(actor, archived.id)).balance, 4);
      await controller.restoreStudent(actor, archived.id, { courseType: 'SUPPLEMENTARY', hours: 6, expectedBalance: 4, bookingActive: true, comment: 'Temporary supplementary return' });
      const restored = await tx.student.findUniqueOrThrow({ where: { id: archived.id }, include: { user: true } });
      assert.equal(restored.user.active, true);
      assert.equal(restored.archivedAt, null);
      assert.equal(restored.bookingActive, true);
      assert.equal(restored.statePracticePassed, false);
      assert.ok(restored.trainingStartedAt);
      assert.equal((await tx.hourEntry.aggregate({ where: { studentId: archived.id }, _sum: { delta: true } }))._sum.delta, 6);
      await controller.archiveStudent(actor, archived.id, { reason: 'WITHDRAWN', comment: 'Temporary repeat archival' });
      await controller.restoreStudent(actor, archived.id, { courseType: 'FULL', pkk: '12345678901234567890', hours: 30, expectedBalance: 6, bookingActive: false, comment: 'Temporary new full course' });
      const restarted = await tx.student.findUniqueOrThrow({ where: { id: archived.id }, include: { user: true } });
      assert.equal(restarted.courseType, 'FULL');
      assert.equal(restarted.user.active, true);
      assert.equal(restarted.bookingActive, false);
      assert.equal((await tx.hourEntry.aggregate({ where: { studentId: archived.id }, _sum: { delta: true } }))._sum.delta, 30);
      const history = await controller.trainingHistory(actor, archived.id);
      assert.equal(history.length, 4);
      assert.ok(history.some(event => event.action === 'student.restored' && (event.data as any).previous.refundAmountCents === 12345));
      throw rollback;
    }, { isolationLevel: 'RepeatableRead', timeout: 30000 });
  } catch (error) { if (error !== rollback) throw error; }
  console.log('PostgreSQL checks passed: pagination, search/filter/sort, archive, deactivation, repeated restoration for supplementary/new full course, ledger balances and training history. All 206 temporary student fixtures rolled back.');
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Pagination check failed.'); process.exitCode = 1; }).finally(() => db.$disconnect());
