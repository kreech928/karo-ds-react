import 'reflect-metadata';
import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Db } from '../src/db';
import { Notifications } from '../src/notifications';

const db = new Db(), rollback = new Error('Rollback notification fixtures');
async function main() {
  if (process.env.NODE_ENV !== 'development') throw new Error('Notification checks require development mode.');
  try {
    await db.$transaction(async tx => {
      const service = new Notifications(new Proxy(tx, { get(target, property) { return property === '$transaction' ? async (fn: any) => fn(tx) : Reflect.get(target, property); } }) as any);
      const tag = randomUUID();
      const teacher = await tx.user.create({ data: { email: `notifications-teacher-${tag}@example.test`, name: 'Notification teacher', passwordHash: 'not-a-login', instructor: { create: {} } }, include: { instructor: true } });
      const pupil = await tx.user.create({ data: { email: `notifications-student-${tag}@example.test`, name: 'Notification pupil', passwordHash: 'not-a-login', student: { create: { courseType: 'SUPPLEMENTARY', bookingActive: true } } }, include: { student: true } });
      const other = await tx.user.create({ data: { email: `notifications-other-${tag}@example.test`, name: 'Other pupil', passwordHash: 'not-a-login' } });
      const car = await tx.vehicle.create({ data: { name: 'Temporary car', plate: `NOTIFY-${tag}` } });
      const place = await tx.location.create({ data: { name: 'Temporary place', address: 'Synthetic' } });
      const start = new Date(Date.now() + 2 * 86400000), end = new Date(start.getTime() + 3600000);
      const booking = await tx.booking.create({ data: { studentId: pupil.student!.id, instructorId: teacher.instructor!.id, vehicleId: car.id, locationId: place.id, start, end, hours: 1, status: 'PENDING' } });
      const instructor = { id: teacher.id, permissions: ['calendar.own', 'settlement.own'] }, student = { id: pupil.id, permissions: [] };
      const before = await service.list(instructor);
      const task = before.items.find(item => item.title === 'Jazda czeka na potwierdzenie')!;
      assert.ok(task); assert.equal(task.readAt, null); assert.equal(before.unread, 1);
      assert.equal((await service.list(instructor)).items.filter(item => item.id === task.id).length, 1);
      await assert.rejects(service.read({ id: other.id, permissions: [] }, task.id));
      assert.equal((await tx.notification.findUniqueOrThrow({ where: { id: task.id } })).readAt, null);
      await service.read(instructor, task.id); assert.equal((await service.list(instructor)).unread, 0);
      await tx.booking.update({ where: { id: booking.id }, data: { status: 'REJECTED' } });
      await tx.audit.create({ data: { actorId: teacher.id, action: 'booking.rejected', targetId: booking.id, data: {} } });
      const after = await service.list(instructor);
      assert.ok(after.items.find(item => item.id === task.id)!.resolvedAt);
      const rejected = await service.list(student);
      assert.equal(rejected.unread, 1); assert.equal(rejected.items[0].title, 'Rezerwacja jazdy odrzucona');
      assert.equal(rejected.items[0].destination, 'history');
      assert.equal((await service.list({ id: other.id, permissions: [] })).items.length, 0);
      await service.read(student); assert.equal((await service.list(student)).unread, 0);
      const past = await tx.booking.create({ data: { studentId: pupil.student!.id, instructorId: teacher.instructor!.id, vehicleId: car.id, locationId: place.id, start: new Date(Date.now() - 2 * 86400000), end: new Date(Date.now() - 2 * 86400000 + 3600000), hours: 1, status: 'CONFIRMED' } });
      const unsettled = (await service.list(instructor)).items.find(item => item.title === 'Jazda czeka na rozliczenie')!;
      assert.ok(unsettled); assert.equal(unsettled.destination, 'history');
      await tx.booking.update({ where: { id: past.id }, data: { status: 'SETTLED', attended: 1, charged: 1 } });
      assert.ok((await service.list(instructor)).items.find(item => item.id === unsettled.id)!.resolvedAt);
      const plan = await tx.availabilityPlan.create({ data: { instructorId: teacher.instructor!.id, dates: ['2026-12-01'], startTime: '08:00', endTime: '16:00' } });
      await tx.availabilityChange.create({ data: { planId: plan.id, action: 'CREATE', dates: plan.dates, startTime: plan.startTime, endTime: plan.endTime, basedOnVersion: 0, requestedBy: teacher.id } });
      // Use a separate synthetic approver. Existing school pending work is read-only.
      const admin = { id: other.id, permissions: ['availability.approve'] };
      assert.ok((await service.list(admin)).items.some(item => item.title === 'Dyspozycyjność czeka na zatwierdzenie' && item.message.includes('Notification teacher')));
      assert.equal((await service.list(student)).items.some(item => item.title === 'Dyspozycyjność czeka na zatwierdzenie'), false);
      throw rollback;
    }, { timeout: 30000 });
  } catch (error) { if (error !== rollback) throw error; }
  console.log('Notifications passed: instructor tasks, admin availability approvals, rejected student bookings, per-user isolation, idempotent polling, persistent read state and resolved tasks. All fixture writes rolled back.');
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Notification check failed'); process.exitCode = 1; }).finally(() => db.$disconnect());
