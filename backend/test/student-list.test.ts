import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { listStudents, StudentListQuery, studentListSql } from '../src/student-list';

test('list query validates page bounds, filter values and allowlisted sort keys', () => {
  assert.equal(validateSync(plainToInstance(StudentListQuery, { page: '2', pageSize: '25', active: 'false' })).length, 0);
  for (const input of [{ page: '0' }, { page: 'abc' }, { pageSize: '500' }, { sort: 'passwordHash' }, { direction: 'DROP' }, { active: 'yes' }, { stateTheoryPassed: 'unknown' }]) {
    assert.ok(validateSync(plainToInstance(StudentListQuery, input)).length > 0);
  }
});
test('SQL binds literal search, combines exam constraints and uses deterministic ordering', () => {
  const query = Object.assign(new StudentListQuery(), { search: "Łukasz %_' OR 1=1 --", active: 'false', internalTheoryPassed: 'true', statePracticePassed: 'false' });
  const sql = studentListSql(query);
  assert.ok(!sql.where.sql.includes('Łukasz'));
  assert.ok(sql.where.values.includes('%lukasz%'));
  assert.ok(sql.where.values.includes("%\\%\\_'%"));
  assert.ok(sql.where.sql.includes('"internalTheoryPassed"'));
  assert.ok(sql.where.sql.includes('"statePracticePassed"'));
  assert.ok(sql.order.sql.includes('s."id" ASC'));
  assert.ok(sql.where.sql.includes('s."archivedAt" IS NULL'));
  assert.ok(studentListSql(Object.assign(new StudentListQuery(), { archived: 'true' })).where.sql.includes('s."archivedAt" IS NOT NULL'));
});
test('database pagination counts all results, clamps stale pages and returns only one page in SQL order', async () => {
  const calls: any[] = [];
  const tx: any = {
    student: { count: async () => 280, findMany: async (args: any) => { calls.push(args); return [{ id: 'second' }, { id: 'first' }]; } },
    $queryRaw: async (query: any) => { calls.push(query); return query.sql.includes('count(*)') ? [{ count: 260 }] : [{ id: 'first' }, { id: 'second' }]; },
  };
  const result = await listStudents(tx, Object.assign(new StudentListQuery(), { page: 99 }));
  assert.equal(result.total, 260);
  assert.equal(result.schoolTotal, 280);
  assert.equal(result.page, 11);
  assert.equal(result.pages, 11);
  assert.deepEqual(result.items.map(row => row.id), ['first', 'second']);
  assert.deepEqual(calls[1].values.slice(-2), [25, 250]);
  assert.equal(calls[2].select.peselEncrypted, undefined);
});
