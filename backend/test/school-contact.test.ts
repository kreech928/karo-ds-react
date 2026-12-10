import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { SchoolContactController, SchoolContactDto } from '../src/school-contact';
import { Db } from '../src/db';
import { Scheduling } from '../src/scheduling';
import { AuthRequest } from '../src/auth';

test('school contact trims input, accepts optional fields and rejects malformed identifiers and URLs', () => {
  const dto = plainToInstance(SchoolContactDto, { companyName: ' Karo ', taxId: '123-456-78-90', email: '', phone: '+48 123 456 789' });
  assert.equal(dto.companyName, 'Karo');
  assert.equal(dto.taxId, '1234567890');
  assert.equal(dto.email, null);
  assert.equal(validateSync(dto).length, 0);
  assert.ok(validateSync(plainToInstance(SchoolContactDto, { email: 'bad', website: 'javascript:alert(1)', taxId: '123' })).length >= 3);
});
test('school contact edits require resource permission and update the singleton with an audit entry', async () => {
  const writes: any[] = [];
  const tx: any = {
    schoolContact: { findUnique: async () => null, upsert: async (args: any) => { writes.push(args); return args.create; } },
    audit: { create: async (args: any) => { writes.push(args); } },
  };
  const controller = new SchoolContactController(tx as Db, { transact: (fn: any) => fn(tx) } as unknown as Scheduling);
  assert.throws(() => controller.update({ actor: { id: 'student', permissions: [] } } as unknown as AuthRequest, { phone: '123456789' }), /Brak uprawnienia/);
  assert.equal(writes.length, 0);
  await controller.update({ actor: { id: 'admin', permissions: ['resources.manage'] } } as AuthRequest, { email: 'office@example.test' });
  assert.equal(writes[0].where.id, 'school');
  assert.equal(writes[1].data.action, 'school.contact.updated');
  assert.equal((await controller.read()).phone, null);
});
