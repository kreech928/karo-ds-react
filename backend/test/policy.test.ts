import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookingWindow, studentBookingWindow, cancellationDeadline, dayBounds } from '../src/policy';
import { hashPassword, verifyPassword } from '../src/auth';
import { assertFree, faultOverlap } from '../src/scheduling';

const d = (s: string) => new Date(s);
test('student reservations last one or two whole hours and start on a half-hour grid', () => {
  const now = d('2026-11-12T05:00:00Z');
  for (const start of ['08:00:00', '08:30:00']) {
    const from = d(`2026-11-12T${start}Z`);
    for (const hours of [1, 2]) assert.equal(studentBookingWindow(from, new Date(from.getTime() + hours * 3600000), now), hours);
    for (const hours of [0.5, 1.5, 3, 4]) assert.throws(() => studentBookingWindow(from, new Date(from.getTime() + hours * 3600000), now));
  }
  for (const start of ['08:15:00', '08:30:01', '08:30:00.001']) {
    const from = d(`2026-11-12T${start}Z`);
    assert.throws(() => studentBookingWindow(from, new Date(from.getTime() + 3600000), now), /co 30 minut/);
  }
});
test('student lessons start at or after 07:00 and end no later than 20:00 Warsaw time', () => {
  const now = new Date('2026-11-11T12:00:00+01:00');
  const time = (value: string) => new Date(`2026-11-12T${value}:00+01:00`);
  assert.equal(studentBookingWindow(time('07:00'), time('08:00'), now), 1);
  assert.equal(studentBookingWindow(time('18:00'), time('20:00'), now), 2);
  assert.throws(() => studentBookingWindow(time('06:30'), time('07:30'), now), /07:00–20:00/);
  assert.throws(() => studentBookingWindow(time('19:30'), time('20:30'), now), /07:00–20:00/);
});

test('morning cancellation includes noon and ends at 23:59 of previous Warsaw day', () => {
  assert.equal(cancellationDeadline(d('2026-11-12T12:00:00+01:00')).toISOString(), '2026-11-11T22:59:59.999Z');
  assert.equal(cancellationDeadline(d('2026-07-12T06:00:00+02:00')).toISOString(), '2026-07-11T21:59:59.999Z');
});
test('afternoon and manually entered night lessons use eight-hour deadline', () => {
  assert.equal(cancellationDeadline(d('2026-11-12T12:01:00+01:00')).toISOString(), '2026-11-12T03:01:00.000Z');
  assert.equal(cancellationDeadline(d('2026-11-12T02:00:00+01:00')).toISOString(), '2026-11-11T17:00:00.000Z');
});
test('day bounds follow Warsaw DST rather than fixed 24-hour duration', () => {
  const bounds = dayBounds(d('2026-10-25T12:00:00+01:00'));
  assert.equal((bounds.lt.getTime() - bounds.gte.getTime()) / 3_600_000, 25);
});
test('only integer durations of one to four hours are allowed', () => {
  const now = d('2026-11-12T05:00:00Z');
  assert.equal(bookingWindow(d('2026-11-12T08:00:00Z'), d('2026-11-12T12:00:00Z'), now), 4);
  for (const end of ['08:30', '13:00', '08:00']) assert.throws(() => bookingWindow(d('2026-11-12T08:00:00Z'), d(`2026-11-12T${end}:00Z`), now));
});
test('booking lead-time boundaries and night restriction', () => {
  const now = d('2026-11-12T08:00:00Z');
  assert.equal(bookingWindow(d('2026-11-12T08:30:00Z'), d('2026-11-12T09:30:00Z'), now), 1);
  assert.throws(() => bookingWindow(d('2026-11-12T08:29:00Z'), d('2026-11-12T09:29:00Z'), now));
  assert.throws(() => bookingWindow(d('2026-12-13T09:00:00Z'), d('2026-12-13T10:00:00Z'), now));
  assert.throws(() => bookingWindow(d('2026-11-12T21:00:00Z'), d('2026-11-12T23:00:00Z'), now));
  assert.equal(bookingWindow(d('2026-11-12T21:00:00Z'), d('2026-11-12T23:00:00Z'), now, true), 2);
});
test('password hashes use unique salts and reject incorrect password', () => {
  const a = hashPassword('a-long-private-password');
  assert.notEqual(a, hashPassword('a-long-private-password'));
  assert.equal(verifyPassword('a-long-private-password', a), true);
  assert.equal(verifyPassword('incorrect', a), false);
});
test('an open-ended fault prevents a reservation through the server', async () => {
  let filter: unknown;
  const tx: any = {
    booking: { findFirst: async () => null },
    vehicleBlock: { findFirst: async () => null },
    vehicleFault: { findFirst: async ({ where }: any) => { filter = where; return { id: 'fault' }; } },
  };
  const start = d('2026-11-12T10:00:00Z'), end = d('2026-11-12T12:00:00Z');
  await assert.rejects(assertFree(tx, start, end, { vehicleId: 'car' }), /awarię/);
  assert.deepEqual(filter, faultOverlap('car', start, end));
});
