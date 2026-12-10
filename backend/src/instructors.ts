import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Header, Inject, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AuthRequest, SessionGuard, hashPassword, requirePermission } from './auth';
import { DateTime } from 'luxon';
import { ActivationDto, InstructorProfileDto, InstructorVehiclesDto } from './dto';
import { Prisma } from '@prisma/client';
import { Db } from './db';
import { Scheduling, audit } from './scheduling';
import { OPEN_STATUSES } from './policy';

function normalize(input: InstructorProfileDto) {
  const data = {
    givenNames: input.givenNames.trim(), familyNames: input.familyNames.trim(),
    birthDate: input.birthDate, phone: input.phone.trim(), instructorNumber: input.instructorNumber.trim(),
    licenseValidUntil: input.licenseValidUntil,
  };
  if (!data.givenNames || !data.familyNames || !data.instructorNumber) throw new BadRequestException('Uzupełnij imiona, nazwiska i numer instruktora.');
  const today = DateTime.now().setZone('Europe/Warsaw').toISODate()!;
  if (data.birthDate < '1940-01-01' || data.birthDate > today) throw new BadRequestException('Data urodzenia musi mieścić się między 01.01.1940 a dzisiejszym dniem.');
  return { data, email: input.email.toLowerCase().trim(), name: data.givenNames + ' ' + data.familyNames };
}

async function selectedRoles(tx: Prisma.TransactionClient, req: AuthRequest, ids: string[] | undefined, mfaConfigured: boolean) {
  const base = await tx.role.findUnique({ where: { name: 'Instruktor' } });
  if (!base) throw new BadRequestException('Brak skonfigurowanej roli Instruktor.');
  if (ids !== undefined) requirePermission(req.actor, 'roles.manage');
  const roleIds = [...new Set([base.id, ...(ids || [])])];
  const roles = await tx.role.findMany({ where: { id: { in: roleIds } } });
  if (roles.length !== roleIds.length) throw new BadRequestException('Wybrana rola nie istnieje.');
  if (roles.some(role => role.name === 'Kursant')) throw new BadRequestException('Dodaj kursanta w zakładce „Kursanci”.');
  if (!mfaConfigured && roles.some(r => r.requiresMfa)) throw new BadRequestException('Wybrana rola wymaga wcześniejszej konfiguracji MFA.');
  return roleIds;
}

@Controller('instructor-profiles')
@UseGuards(SessionGuard)
export class InstructorsController {
  constructor(@Inject(Db) private db: Db, @Inject(Scheduling) private scheduling: Scheduling) {}

  @Get() @Header('Cache-Control', 'no-store')
  list(@Req() req: AuthRequest) {
    requirePermission(req.actor, 'resources.manage');
    return this.db.instructor.findMany({ where: { archivedAt: null }, orderBy: { user: { name: 'asc' } }, select: {
      id: true, userId: true, givenNames: true, familyNames: true, phone: true, instructorNumber: true, licenseValidUntil: true, vehicles: { select: { vehicleId: true, vehicle: { select: { name: true, plate: true } } } },
      user: { select: { name: true, email: true, active: true, verifiedAt: true, roles: { select: { role: { select: { id: true, name: true } } } } } },
    } });
  }

  @Get(':id') @Header('Cache-Control', 'no-store')
  async detail(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    requirePermission(req.actor, 'resources.manage');
    const profile = await this.db.instructor.findUnique({ where: { id }, select: {
      id: true, archivedAt: true, givenNames: true, familyNames: true, birthDate: true, phone: true,
      instructorNumber: true, licenseValidUntil: true,
      user: { select: { email: true, active: true, roles: { select: { roleId: true } } } },
    } });
    if (!profile || profile.archivedAt) throw new NotFoundException('Instruktor nie jest dostępny.');
    const { user, archivedAt, ...fields } = profile;
    return { ...fields, email: user.email, accountActive: user.active, roleIds: user.roles.map(r => r.roleId) };
  }

  @Post() @Header('Cache-Control', 'no-store')
  create(@Req() req: AuthRequest, @Body() input: InstructorProfileDto) {
    requirePermission(req.actor, 'resources.manage');
    requirePermission(req.actor, 'users.manage');
    const { data, email, name } = normalize(input);
    return this.scheduling.transact(async tx => {
      if (await tx.user.findUnique({ where: { email } })) throw new ConflictException('Ten adres e-mail jest już przypisany do konta.');
      if (await tx.instructor.findUnique({ where: { instructorNumber: data.instructorNumber } })) throw new ConflictException('Numer instruktora jest już używany.');
      const roleIds = await selectedRoles(tx, req, input.roleIds, false);
      const user = await tx.user.create({ data: {
        email, name, active: input.accountActive ?? true, passwordHash: hashPassword(randomBytes(48).toString('base64url')),
        roles: { create: roleIds.map(roleId => ({ roleId })) },
        instructor: { create: data },
      }, select: { instructor: { select: { id: true } } } });
      const id = user.instructor!.id;
      // Keep personal details and identifiers out of audit payloads and responses.
      await audit(tx, req.actor.id, 'instructor.created', id, { fields: [...Object.keys(data), 'email'], roleIds, accountActive: input.accountActive ?? true });
      return { id };
    });
  }

  @Patch(':id') @Header('Cache-Control', 'no-store')
  update(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: InstructorProfileDto) {
    requirePermission(req.actor, 'resources.manage');
    const { data, email, name } = normalize(input);
    return this.scheduling.transact(async tx => {
      const before = await tx.instructor.findUnique({ where: { id }, include: { user: { select: { active: true, email: true, totpSecret: true } } } });
      if (!before || before.archivedAt) throw new NotFoundException('Instruktor nie jest dostępny.');
      if (input.accountActive !== undefined && input.accountActive !== before.user.active) {
        requirePermission(req.actor, 'users.manage');
        if (before.userId === req.actor.id) throw new BadRequestException('Nie można zmienić aktywności własnego konta.');
      }
      if (input.roleIds !== undefined) {
        requirePermission(req.actor, 'users.manage');
        const roleIds = await selectedRoles(tx, req, input.roleIds, !!before.user.totpSecret);
        if (before.userId === req.actor.id) throw new BadRequestException('Role własnego konta zmień przez innego administratora.');
        await tx.userRole.deleteMany({ where: { userId: before.userId, role: { name: { not: 'Kursant' } } } });
        await tx.userRole.createMany({ data: roleIds.map(roleId => ({ userId: before.userId, roleId })) });
        await audit(tx, req.actor.id, 'instructor.roles.updated', id, { roleIds });
        await tx.session.deleteMany({ where: { userId: before.userId } });
      }
      const duplicateEmail = await tx.user.findFirst({ where: { email, id: { not: before.userId } } });
      const duplicateNumber = await tx.instructor.findFirst({ where: { instructorNumber: data.instructorNumber, id: { not: id } } });
      if (duplicateEmail || duplicateNumber) throw new ConflictException('E-mail lub numer instruktora jest już używany.');
      await tx.instructor.update({ where: { id }, data });
      await tx.user.update({ where: { id: before.userId }, data: { name, email, ...(input.accountActive !== undefined ? { active: input.accountActive } : {}), ...(before.user.email !== email ? { verifiedAt: null } : {}) } });
      if (before.user.email !== email || input.accountActive === false) await tx.session.deleteMany({ where: { userId: before.userId } });
      if (input.accountActive !== undefined && input.accountActive !== before.user.active) await audit(tx, req.actor.id, 'instructor.account.updated', id, { before: before.user.active, after: input.accountActive });
      await audit(tx, req.actor.id, 'instructor.updated', id, { fields: [...Object.keys(data), 'email'] });
      return { id };
    });
  }

  @Post(':id/vehicles')
  vehicles(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: InstructorVehiclesDto) {
    requirePermission(req.actor, 'resources.manage');
    return this.scheduling.transact(async tx => {
      const instructor = await tx.instructor.findUnique({ where: { id }, include: { vehicles: true } });
      if (!instructor || instructor.archivedAt) throw new NotFoundException('Instruktor nie jest dostępny.');
      const vehicles = await tx.vehicle.findMany({ where: { id: { in: input.vehicleIds }, active: true } });
      if (vehicles.length !== input.vehicleIds.length) throw new BadRequestException('Wybrano nieistniejący lub zarchiwizowany pojazd.');
      await tx.instructorVehicle.deleteMany({ where: { instructorId: id } });
      if (input.vehicleIds.length) await tx.instructorVehicle.createMany({ data: input.vehicleIds.map(vehicleId => ({ instructorId: id, vehicleId })) });
      // Legacy one-to-many column is retained for migration compatibility, not used for booking.
      await tx.instructor.update({ where: { id }, data: { vehicleId: null } });
      await audit(tx, req.actor.id, 'instructor.vehicles.updated', id, { before: instructor.vehicles.map(v => v.vehicleId), after: input.vehicleIds });
      return { id, vehicleIds: input.vehicleIds };
    });
  }

  @Post(':id/account')
  account(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: ActivationDto) {
    requirePermission(req.actor, 'resources.manage');
    requirePermission(req.actor, 'users.manage');
    return this.scheduling.transact(async tx => {
      const profile = await tx.instructor.findUnique({ where: { id }, include: { user: { select: { active: true } } } });
      if (!profile || profile.archivedAt) throw new NotFoundException('Instruktor nie jest dostępny.');
      if (profile.userId === req.actor.id) throw new BadRequestException('Nie można zmienić aktywności własnego konta.');
      await tx.user.update({ where: { id: profile.userId }, data: { active: input.active } });
      if (!input.active) await tx.session.deleteMany({ where: { userId: profile.userId } });
      await audit(tx, req.actor.id, 'instructor.account.updated', id, { before: profile.user.active, after: input.active, reason: input.reason?.trim() || null });
      return { id, active: input.active };
    });
  }

  @Delete(':id')
  archive(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    requirePermission(req.actor, 'resources.manage');
    requirePermission(req.actor, 'users.manage');
    return this.scheduling.transact(async tx => {
      const profile = await tx.instructor.findUnique({ where: { id }, include: { user: { select: { active: true } } } });
      if (!profile || profile.archivedAt) throw new NotFoundException('Instruktor nie jest dostępny.');
      if (profile.userId === req.actor.id) throw new BadRequestException('Nie można zarchiwizować własnego konta.');
      if (await tx.booking.findFirst({ where: { instructorId: id, status: { in: OPEN_STATUSES }, end: { gt: new Date() } } })) throw new ConflictException('Instruktor ma aktywne rezerwacje. Najpierw rozwiąż powiązane terminy.');
      await tx.user.update({ where: { id: profile.userId }, data: { active: false } });
      await tx.session.deleteMany({ where: { userId: profile.userId } });
      await tx.instructor.update({ where: { id }, data: { vehicleId: null, archivedAt: new Date() } });
      await tx.instructorVehicle.deleteMany({ where: { instructorId: id } });
      await tx.availability.updateMany({ where: { instructorId: id, end: { gt: new Date() } }, data: { status: 'REJECTED' } });
      await audit(tx, req.actor.id, 'instructor.archived', id, {});
      return { id, archived: true };
    });
  }
}
