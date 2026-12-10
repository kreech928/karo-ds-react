import { BadRequestException, Body, ConflictException, Controller, Get, Header, Inject, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { DateTime } from 'luxon';
import { Prisma } from '@prisma/client';
import { Actor, AuthRequest, requirePermission, SessionGuard } from './auth';
import { Db } from './db';
import { OPEN_STATUSES, ZONE } from './policy';
import { audit, Scheduling } from './scheduling';

class HoursDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(124) @ArrayUnique() @IsString({ each: true }) dates!: string[];
  @Matches(/^\d{2}:\d{2}$/) startTime!: string;
  @Matches(/^\d{2}:\d{2}$/) endTime!: string;
}
export class ProposeAvailabilityDto extends HoursDto { @IsUUID() instructorId!: string; }
export class EditAvailabilityDto extends HoursDto { @IsInt() @Min(0) expectedVersion!: number; }
export class RemoveAvailabilityDto { @IsInt() @Min(0) expectedVersion!: number; }
export class AutoAvailabilityDto { @IsBoolean() enabled!: boolean; }
export class SelectedAvailabilityItem {
  @IsOptional() @IsUUID() planId?: string;
  @IsOptional() @IsUUID() availabilityId?: string;
  @IsOptional() @IsIn(['PENDING', 'APPROVED', 'REJECTED']) expectedStatus?: string;
  @IsInt() @Min(0) expectedVersion!: number;
  @IsOptional() @IsUUID() expectedPendingId?: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(124) @ArrayUnique() @Matches(/^\d{4}-\d{2}-\d{2}$/, { each: true }) dates!: string[];
}
export class SelectedAvailabilityDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(124) @ValidateNested({ each: true }) @Type(() => SelectedAvailabilityItem) items!: SelectedAvailabilityItem[];
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) startTime?: string;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) endTime?: string;
}

export function availabilityRanges(input: { dates: string[]; startTime: string; endTime: string }, submitting = false, now = DateTime.now().setZone(ZONE)) {
  const { startTime, endTime } = input;
  const validTime = (value: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!validTime(startTime) || !validTime(endTime) || startTime < '06:00' || endTime > '23:00' || endTime <= startTime) throw new BadRequestException('Podaj godziny pracy w przedziale 06:00–23:00. Koniec musi być późniejszy niż początek.');
  if (!input.dates.length || input.dates.length > 124 || new Set(input.dates).size !== input.dates.length) throw new BadRequestException('Wybierz od 1 do 124 różnych dni.');
  return [...input.dates].sort().map(date => {
    const day = DateTime.fromISO(date, { zone: ZONE });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !day.isValid || day.toISODate() !== date) throw new BadRequestException('Nieprawidłowy dzień dyspozycyjności.');
    if (submitting && (date < now.toISODate()! || date >= now.startOf('month').plus({ months: 4 }).toISODate()!)) throw new BadRequestException('Wybierz dni od dzisiaj do końca trzeciego kolejnego miesiąca.');
    const start = DateTime.fromISO(`${date}T${startTime}`, { zone: ZONE }).toJSDate();
    const end = DateTime.fromISO(`${date}T${endTime}`, { zone: ZONE }).toJSDate();
    if (submitting && start <= now.toJSDate()) throw new BadRequestException('Nie można zgłosić godzin, które już się rozpoczęły.');
    return { start, end };
  });
}

@Injectable()
export class AvailabilityPlans {
  constructor(@Inject(Db) private db: Db, @Inject(Scheduling) private scheduling: Scheduling) {}
  private async instructor(tx: Prisma.TransactionClient | Db, actor: Actor, id: string, approving = false) {
    const instructor = await tx.instructor.findUnique({ where: { id }, include: { user: { select: { active: true } } } });
    if (!instructor || instructor.archivedAt || !instructor.user.active) throw new NotFoundException('Instruktor nie jest dostępny.');
    if (approving) requirePermission(actor, 'availability.approve');
    else if (!actor.permissions.includes('calendar.all')) {
      requirePermission(actor, 'calendar.own');
      if (instructor.userId !== actor.id) throw new BadRequestException('Możesz zarządzać wyłącznie własną dyspozycyjnością.');
    }
    return instructor;
  }
  async list(actor: Actor, instructorId: string, month?: string) {
    const instructor = await this.instructor(this.db, actor, instructorId, actor.permissions.includes('availability.approve'));
    if (month !== undefined && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new BadRequestException('Nieprawidłowy miesiąc.');
    const from = month ? DateTime.fromISO(`${month}-01`, { zone: ZONE }) : DateTime.now().setZone(ZONE).startOf('month');
    if (!from.isValid) throw new BadRequestException('Nieprawidłowy miesiąc.');
    const until = from.plus({ months: month ? 1 : 4 });
    const dates: string[] = [];
    for (let day = from; day < until; day = day.plus({ days: 1 })) dates.push(day.toISODate()!);
    const plans = await this.db.availabilityPlan.findMany({ where: { instructorId, OR: [{ dates: { hasSome: dates } }, { requests: { some: { status: 'PENDING', ...(month ? { dates: { hasSome: dates } } : {}) } } }] }, orderBy: { createdAt: 'desc' }, include: { requests: { orderBy: { createdAt: 'desc' } } } });
    const legacy = month ? await this.db.availability.findMany({ where: { instructorId, planId: null, start: { gte: from.toJSDate(), lt: until.toJSDate() } }, orderBy: { start: 'asc' } }) : [];
    const canViewBookings = actor.permissions.includes('calendar.all') || (actor.permissions.includes('calendar.own') && instructor.userId === actor.id);
    const bookings = month && canViewBookings ? await this.db.booking.findMany({
      where: { instructorId, status: { in: OPEN_STATUSES }, start: { lt: until.toJSDate() }, end: { gt: from.toJSDate() } },
      orderBy: [{ start: 'asc' }, { id: 'asc' }],
      select: { id: true, start: true, end: true, hours: true, status: true, version: true, outcome: true, attended: true, charged: true, student: { select: { phone: true, user: { select: { name: true, email: true } } } } },
    }) : [];
    const canSettle = actor.permissions.includes('settlement.all') || (actor.permissions.includes('settlement.own') && instructor.userId === actor.id);
    return { instructorId, autoApproveAvailability: instructor.autoApproveAvailability, plans, bookings, canViewBookings, bookingPermissions: { calendar: canViewBookings, settlement: canSettle }, ...(month ? { legacy } : {}) };
  }
  async autoApproval(actor: Actor, id: string, enabled: boolean) {
    return this.scheduling.transact(async tx => {
      const before = await this.instructor(tx, actor, id, true);
      await tx.instructor.update({ where: { id }, data: { autoApproveAvailability: enabled } });
      await audit(tx, actor.id, 'availability.auto-approval', id, { before: before.autoApproveAvailability, after: enabled });
      return { enabled };
    });
  }
  async propose(actor: Actor, input: ProposeAvailabilityDto) {
    availabilityRanges(input, true);
    return this.scheduling.transact(async tx => {
      const instructor = await this.instructor(tx, actor, input.instructorId);
      const plan = await tx.availabilityPlan.create({ data: { instructorId: instructor.id, dates: [...input.dates].sort(), startTime: input.startTime, endTime: input.endTime } });
      return this.request(tx, actor, instructor, plan, 'CREATE', input);
    });
  }
  async change(actor: Actor, id: string, input: EditAvailabilityDto | RemoveAvailabilityDto, remove = false) {
    if (!remove) availabilityRanges(input as EditAvailabilityDto, true);
    return this.scheduling.transact(async tx => {
      const plan = await tx.availabilityPlan.findUnique({ where: { id } });
      if (!plan || plan.removed) throw new NotFoundException('Zgłoszenie dyspozycyjności nie jest dostępne.');
      const instructor = await this.instructor(tx, actor, plan.instructorId);
      if (plan.version !== input.expectedVersion) throw new ConflictException('Dyspozycyjność zmieniła się. Odśwież dane.');
      if (await tx.availabilityChange.findFirst({ where: { planId: id, status: 'PENDING' } })) throw new ConflictException('To zgłoszenie ma już zmianę oczekującą na decyzję.');
      return this.request(tx, actor, instructor, plan, remove ? 'DELETE' : plan.active ? 'UPDATE' : 'CREATE', remove ? plan : input as EditAvailabilityDto);
    });
  }
  async changeSelected(actor: Actor, input: SelectedAvailabilityDto, remove = false) {
    const count = input.items.reduce((sum, item) => sum + item.dates.length, 0);
    if (!count || count > 124 || input.items.some(item => Boolean(item.planId) === Boolean(item.availabilityId)) || new Set(input.items.map(item => item.planId || item.availabilityId)).size !== input.items.length) throw new BadRequestException('Wybierz od 1 do 124 dni bez powtarzania zgłoszeń.');
    if (!remove && (!input.startTime || !input.endTime)) throw new BadRequestException('Podaj nowe godziny pracy.');
    return this.scheduling.transact(async tx => {
      const prepared: { plan: Awaited<ReturnType<typeof tx.availabilityPlan.findUniqueOrThrow>>; dates: string[] }[] = [];
      let expandedCount = 0;
      for (const item of input.items) {
        if (item.availabilityId) {
          const interval = await tx.availability.findUnique({ where: { id: item.availabilityId } });
          if (!interval || interval.planId || item.expectedStatus !== interval.status || item.expectedVersion !== 0) throw new ConflictException('Dyspozycyjność zmieniła się. Odśwież dane.');
          await this.instructor(tx, actor, interval.instructorId);
          const start = DateTime.fromJSDate(interval.start).setZone(ZONE), end = DateTime.fromJSDate(interval.end).setZone(ZONE);
          const date = start.toISODate()!;
          if (item.dates.length !== 1 || item.dates[0] !== date || end.toISODate() !== date) throw new BadRequestException('Zaznaczone dni nie należą do tego zgłoszenia.');
          if (date < DateTime.now().setZone(ZONE).toISODate()!) throw new BadRequestException('Nie można zmieniać minionych dni dyspozycyjności.');
          if (!remove) availabilityRanges({ dates: [date], startTime: input.startTime!, endTime: input.endTime! }, true);
          const proposed = await tx.audit.findFirst({ where: { targetId: interval.id, action: 'availability.proposed' }, orderBy: { createdAt: 'asc' } });
          const approved = await tx.audit.findFirst({ where: { targetId: interval.id, action: 'availability.approved' }, orderBy: { createdAt: 'desc' } });
          const plan = await tx.availabilityPlan.create({ data: { instructorId: interval.instructorId, dates: [date], startTime: start.toFormat('HH:mm'), endTime: end.toFormat('HH:mm'), active: interval.status === 'APPROVED', version: interval.status === 'APPROVED' ? 1 : 0, ...(proposed ? { createdAt: proposed.createdAt } : {}) } });
          await tx.availabilityChange.create({ data: { planId: plan.id, action: 'CREATE', status: interval.status, basedOnVersion: 0, dates: [date], startTime: plan.startTime, endTime: plan.endTime, requestedBy: proposed?.actorId || actor.id, ...(proposed ? { createdAt: proposed.createdAt } : {}), decidedBy: approved?.actorId, decidedAt: approved?.createdAt } });
          await tx.availability.update({ where: { id: interval.id }, data: { planId: plan.id } });
          await audit(tx, actor.id, 'availability.legacy-converted', plan.id, { availabilityId: interval.id });
          prepared.push({ plan, dates: [date] });
          continue;
        }
        const plan = await tx.availabilityPlan.findUnique({ where: { id: item.planId }, include: { requests: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } } });
        if (!plan || plan.removed) throw new NotFoundException('Zgłoszenie dyspozycyjności nie jest dostępne.');
        await this.instructor(tx, actor, plan.instructorId);
        const pending = plan.requests.find(request => request.status === 'PENDING');
        if (plan.version !== item.expectedVersion || (pending?.id || null) !== (item.expectedPendingId || null)) throw new ConflictException('Dyspozycyjność zmieniła się. Odśwież dane.');
        const availableDates = [...new Set([...plan.dates, ...(pending?.dates || [])])];
        if (new Set(item.dates).size !== item.dates.length || item.dates.some(date => !availableDates.includes(date))) throw new BadRequestException('Zaznaczone dni nie należą do tego zgłoszenia.');
        if (item.dates.some(date => date < DateTime.now().setZone(ZONE).toISODate()!)) throw new BadRequestException('Nie można zmieniać minionych dni dyspozycyjności.');
        if (!remove) availabilityRanges({ dates: item.dates, startTime: input.startTime!, endTime: input.endTime! }, true);
        expandedCount += availableDates.length;
        if (expandedCount > 500) throw new BadRequestException('Zaznacz mniej zgłoszeń i spróbuj ponownie.');
        // Split storage into independent days without changing any published time interval.
        const days = availableDates.length > 1 ? await this.separateDays(tx, actor, plan, availableDates) : new Map([[availableDates[0], plan]]);
        for (const date of item.dates) prepared.push({ plan: days.get(date)!, dates: [date] });
      }
      const result = [];
      for (const { plan, dates } of prepared) {
        const instructor = await this.instructor(tx, actor, plan.instructorId);
        // Replacing an unpublished proposal is a withdrawal, not an administrator rejection.
        const previous = await tx.availabilityChange.findMany({ where: { planId: plan.id, status: 'PENDING' }, select: { id: true } });
        await tx.availabilityChange.updateMany({ where: { planId: plan.id, status: 'PENDING' }, data: { status: 'CANCELLED', decidedBy: actor.id, decidedAt: new Date() } });
        for (const request of previous) await audit(tx, actor.id, 'availability.request-withdrawn', request.id, { reason: 'replaced-selected-day' });
        result.push(await this.request(tx, actor, instructor, plan, remove ? 'DELETE' : plan.active ? 'UPDATE' : 'CREATE', { dates, startTime: remove ? plan.startTime : input.startTime!, endTime: remove ? plan.endTime : input.endTime! }));
      }
      return { requests: result };
    }, 30_000);
  }
  private async separateDays(tx: Prisma.TransactionClient, actor: Actor, plan: Prisma.AvailabilityPlanGetPayload<{ include: { requests: true } }>, dates: string[]) {
    const result = new Map<string, Prisma.AvailabilityPlanGetPayload<{}>>();
    const intervals = await tx.availability.findMany({ where: { planId: plan.id } });
    const pending = plan.requests.find(request => request.status === 'PENDING');
    for (const date of dates) {
      const day = DateTime.fromISO(date, { zone: ZONE }), end = day.plus({ days: 1 });
      const published = intervals.find(interval => interval.status === 'APPROVED' && interval.start >= day.toJSDate() && interval.start < end.toJSDate());
      const times = published ? {
        startTime: DateTime.fromJSDate(published.start).setZone(ZONE).toFormat('HH:mm'),
        endTime: DateTime.fromJSDate(published.end).setZone(ZONE).toFormat('HH:mm'),
      } : pending?.dates.includes(date) ? pending : plan;
      const child = await tx.availabilityPlan.create({ data: {
        instructorId: plan.instructorId, dates: [date], startTime: times.startTime, endTime: times.endTime,
        active: Boolean(published), version: plan.version, createdAt: plan.createdAt, sourcePlanId: plan.id,
      } });
      let wasActive = false;
      for (const original of plan.requests) {
        const included = original.action !== 'DELETE' && original.dates.includes(date);
        if (!included && !wasActive && !original.dates.includes(date)) continue;
        const action = included ? wasActive ? 'UPDATE' : 'CREATE' : 'DELETE';
        await tx.availabilityChange.create({ data: {
          planId: child.id, sourceRequestId: original.id, action, dates: [date],
          startTime: original.startTime, endTime: original.endTime, status: original.status,
          basedOnVersion: original.status === 'PENDING' ? child.version : original.basedOnVersion,
          requestedBy: original.requestedBy, createdAt: original.createdAt, decidedBy: original.decidedBy,
          decidedAt: original.decidedAt, automatic: original.automatic,
        } });
        if (original.status === 'APPROVED') wasActive = included;
      }
      await tx.availability.updateMany({ where: { planId: plan.id, start: { gte: day.toJSDate(), lt: end.toJSDate() } }, data: { planId: child.id } });
      result.set(date, child);
    }
    await tx.availabilityChange.updateMany({ where: { planId: plan.id, status: 'PENDING' }, data: { status: 'CANCELLED', decidedBy: actor.id, decidedAt: new Date() } });
    await tx.availabilityPlan.update({ where: { id: plan.id }, data: { dates: [], active: false, removed: true, version: { increment: 1 } } });
    await audit(tx, actor.id, 'availability.days-separated', plan.id, { derivedPlans: [...result.values()].map(child => ({ id: child.id, date: child.dates[0] })) });
    return result;
  }
  private async request(tx: Prisma.TransactionClient, actor: Actor, instructor: { id: string; autoApproveAvailability: boolean }, plan: { id: string; version: number }, action: string, input: { dates: string[]; startTime: string; endTime: string }) {
    if (action === 'CREATE' && plan.version === 0) await tx.availabilityPlan.update({ where: { id: plan.id }, data: { dates: [...input.dates].sort(), startTime: input.startTime, endTime: input.endTime } });
    const request = await tx.availabilityChange.create({ data: { planId: plan.id, action, basedOnVersion: plan.version, dates: [...input.dates].sort(), startTime: input.startTime, endTime: input.endTime, requestedBy: actor.id } });
    await audit(tx, actor.id, 'availability.requested', request.id, { planId: plan.id, action, dates: input.dates, startTime: input.startTime, endTime: input.endTime });
    if (instructor.autoApproveAvailability || actor.permissions.includes('availability.approve')) return this.apply(tx, actor, request.id, !actor.permissions.includes('availability.approve'));
    return request;
  }
  async decide(actor: Actor, id: string, approve: boolean) {
    requirePermission(actor, 'availability.approve');
    return this.scheduling.transact(async tx => {
      if (approve) return this.apply(tx, actor, id, false);
      const request = await tx.availabilityChange.findUnique({ where: { id }, include: { plan: true } });
      if (!request) throw new NotFoundException();
      await this.instructor(tx, actor, request.plan.instructorId, true);
      if (request.status !== 'PENDING') throw new ConflictException('Zgłoszenie nie oczekuje na decyzję.');
      const result = await tx.availabilityChange.update({ where: { id }, data: { status: 'REJECTED', decidedBy: actor.id, decidedAt: new Date() } });
      await audit(tx, actor.id, 'availability.request-rejected', id, { planId: request.planId });
      return result;
    });
  }
  private async apply(tx: Prisma.TransactionClient, actor: Actor, id: string, automatic: boolean) {
    const request = await tx.availabilityChange.findUnique({ where: { id }, include: { plan: true } });
    if (!request) throw new NotFoundException();
    const plan = request.plan;
    await this.instructor(tx, actor, plan.instructorId, !automatic);
    if (request.status !== 'PENDING' || plan.version !== request.basedOnVersion || plan.removed) throw new ConflictException('Zgłoszenie nie oczekuje na decyzję lub jest nieaktualne.');
    const ranges = request.action === 'DELETE' ? [] : availabilityRanges(request);
    const other = await tx.availability.findMany({ where: { instructorId: plan.instructorId, status: 'APPROVED', OR: [{ planId: null }, { planId: { not: plan.id } }] } });
    if (ranges.some(range => other.some(old => old.start < range.end && old.end > range.start))) throw new ConflictException('Wybrane godziny pokrywają się z zatwierdzoną dyspozycyjnością.');
    const current = await tx.availability.findMany({ where: { planId: plan.id, status: 'APPROVED' } });
    if (current.length) {
      const bookings = await tx.booking.findMany({ where: { instructorId: plan.instructorId, status: { in: OPEN_STATUSES }, OR: current.map(range => ({ start: { lt: range.end }, end: { gt: range.start } })) } });
      if (bookings.some(booking => ![...ranges, ...other].some(range => range.start <= booking.start && range.end >= booking.end))) throw new ConflictException('Zmiana koliduje z istniejącymi jazdami. Najpierw rozwiąż powiązane rezerwacje.');
    }
    // Retain retired intervals for history. Only APPROVED intervals are bookable.
    await tx.availability.updateMany({ where: { planId: plan.id, status: 'APPROVED' }, data: { status: 'REJECTED' } });
    if (ranges.length) await tx.availability.createMany({ data: ranges.map(range => ({ ...range, instructorId: plan.instructorId, planId: plan.id, status: 'APPROVED' })) });
    await tx.availabilityPlan.update({ where: { id: plan.id }, data: { dates: request.dates, startTime: request.startTime, endTime: request.endTime, active: request.action !== 'DELETE', removed: request.action === 'DELETE', version: { increment: 1 } } });
    const result = await tx.availabilityChange.update({ where: { id }, data: { status: 'APPROVED', automatic, decidedBy: automatic ? null : actor.id, decidedAt: new Date() } });
    await audit(tx, actor.id, 'availability.request-approved', id, { planId: plan.id, action: request.action, automatic });
    return result;
  }
}

@Controller('availability-plans') @UseGuards(SessionGuard)
export class AvailabilityPlansController {
  constructor(@Inject(AvailabilityPlans) private plans: AvailabilityPlans) {}
  @Get(':instructorId') @Header('Cache-Control', 'no-store') list(@Req() req: AuthRequest, @Param('instructorId', ParseUUIDPipe) id: string, @Query('month') month?: string) { return this.plans.list(req.actor, id, month); }
  @Patch('instructors/:id/auto-approval') auto(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: AutoAvailabilityDto) { return this.plans.autoApproval(req.actor, id, body.enabled); }
  @Post() create(@Req() req: AuthRequest, @Body() body: ProposeAvailabilityDto) { return this.plans.propose(req.actor, body); }
  @Post('selected/edit') editSelected(@Req() req: AuthRequest, @Body() body: SelectedAvailabilityDto) { return this.plans.changeSelected(req.actor, body); }
  @Post('selected/removal') removeSelected(@Req() req: AuthRequest, @Body() body: SelectedAvailabilityDto) { return this.plans.changeSelected(req.actor, body, true); }
  @Patch(':id') edit(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: EditAvailabilityDto) { return this.plans.change(req.actor, id, body); }
  @Post(':id/removal') remove(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: RemoveAvailabilityDto) { return this.plans.change(req.actor, id, body, true); }
  @Post('requests/:id/approve') approve(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) { return this.plans.decide(req.actor, id, true); }
  @Post('requests/:id/reject') reject(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) { return this.plans.decide(req.actor, id, false); }
}
