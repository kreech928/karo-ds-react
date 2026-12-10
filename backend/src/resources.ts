import { Body, Controller, Delete, Inject, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards, ConflictException, BadRequestException } from '@nestjs/common';
import { AuthRequest, SessionGuard, requirePermission } from './auth';
import { LocationDto, VehicleDto, VehicleFaultDto } from './dto';
import { Scheduling, audit, parseTime } from './scheduling';
import { OPEN_STATUSES } from './policy';

@Controller()
@UseGuards(SessionGuard)
export class ResourcesController {
  constructor(@Inject(Scheduling) private scheduling: Scheduling) {}

  @Post('vehicles/:id/faults')
  fault(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: VehicleFaultDto) {
    requirePermission(req.actor, 'resources.manage');
    const start = parseTime(input.start), end = input.end ? parseTime(input.end) : null;
    if (end && end <= start) throw new BadRequestException('Koniec awarii musi przypadać po jej rozpoczęciu.');
    return this.scheduling.transact(async tx => {
      const vehicle = await tx.vehicle.findUnique({ where: { id } });
      if (!vehicle?.active) throw new NotFoundException('Pojazd nie jest dostępny.');
      const fault = await tx.vehicleFault.create({ data: { vehicleId: id, start, end, comment: input.comment?.trim() || '' } });
      const conflicts = await tx.booking.count({ where: { vehicleId: id, status: { in: OPEN_STATUSES }, end: { gt: start }, ...(end ? { start: { lt: end } } : {}) } });
      await audit(tx, req.actor.id, 'vehicle.fault.created', fault.id, { vehicleId: id, start: start.toISOString(), end: end?.toISOString() || null, comment: fault.comment, conflicts });
      return { ...fault, conflicts };
    });
  }

  @Post('vehicles/:id/faults/:faultId/close')
  closeFault(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Param('faultId', ParseUUIDPipe) faultId: string) {
    requirePermission(req.actor, 'resources.manage');
    return this.scheduling.transact(async tx => {
      const before = await tx.vehicleFault.findUnique({ where: { id: faultId } });
      if (!before || before.vehicleId !== id) throw new NotFoundException('Nie znaleziono awarii.');
      if (before.closedAt) throw new ConflictException('Zgłoszenie jest już zamknięte.');
      const closedAt = new Date();
      const fault = await tx.vehicleFault.update({ where: { id: faultId }, data: { closedAt } });
      await audit(tx, req.actor.id, 'vehicle.fault.closed', faultId, { vehicleId: id, closedAt: closedAt.toISOString() });
      return fault;
    });
  }

  @Patch('vehicles/:id')
  vehicle(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: VehicleDto) {
    requirePermission(req.actor, 'resources.manage');
    return this.scheduling.transact(async tx => {
      const before = await tx.vehicle.findUnique({ where: { id } });
      if (!before || !before.active) throw new NotFoundException('Pojazd nie jest dostępny.');
      const after = await tx.vehicle.update({ where: { id }, data: input });
      await audit(tx, req.actor.id, 'vehicle.updated', id, { before, after });
      return after;
    });
  }

  @Patch('locations/:id')
  location(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: LocationDto) {
    requirePermission(req.actor, 'resources.manage');
    return this.scheduling.transact(async tx => {
      const before = await tx.location.findUnique({ where: { id } });
      if (!before || !before.active) throw new NotFoundException('Miejsce nie jest dostępne.');
      const after = await tx.location.update({ where: { id }, data: input });
      await audit(tx, req.actor.id, 'location.updated', id, { before, after });
      return after;
    });
  }

  @Delete('vehicles/:id')
  archiveVehicle(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    requirePermission(req.actor, 'resources.manage');
    return this.scheduling.transact(async tx => {
      const before = await tx.vehicle.findUnique({ where: { id } });
      if (!before || !before.active) throw new NotFoundException('Pojazd nie jest dostępny.');
      const booking = await tx.booking.findFirst({ where: { vehicleId: id, status: { in: OPEN_STATUSES }, end: { gt: new Date() } } });
      if (booking) throw new ConflictException('Pojazd ma aktywne rezerwacje. Najpierw przypisz do nich inny pojazd lub rozwiąż rezerwacje.');
      const assignments = await tx.instructorVehicle.findMany({ where: { vehicleId: id }, select: { instructorId: true } });
      await tx.instructorVehicle.deleteMany({ where: { vehicleId: id } });
      await tx.instructor.updateMany({ where: { vehicleId: id }, data: { vehicleId: null } });
      const after = await tx.vehicle.update({ where: { id }, data: { active: false } });
      await audit(tx, req.actor.id, 'vehicle.archived', id, { before, unassignedInstructors: assignments.map(i => i.instructorId) });
      return after;
    });
  }

  @Delete('locations/:id')
  archiveLocation(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    requirePermission(req.actor, 'resources.manage');
    return this.scheduling.transact(async tx => {
      const before = await tx.location.findUnique({ where: { id } });
      if (!before || !before.active) throw new NotFoundException('Miejsce nie jest dostępne.');
      const booking = await tx.booking.findFirst({ where: { locationId: id, status: { in: OPEN_STATUSES }, end: { gt: new Date() } } });
      if (booking) throw new ConflictException('Miejsce ma aktywne rezerwacje. Najpierw rozwiąż powiązane rezerwacje.');
      const after = await tx.location.update({ where: { id }, data: { active: false } });
      await audit(tx, req.actor.id, 'location.archived', id, { before });
      return after;
    });
  }
}
