import { requireAppOrigin } from './origins';
import { Body, Controller, Get, Post, Patch, Param, Query, Req, Res, Header, UseGuards, Inject, ForbiddenException, BadRequestException, ParseUUIDPipe } from '@nestjs/common';
import { listStudents, StudentListQuery } from './student-list';
import type { Response } from 'express';
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { ConflictException } from '@nestjs/common';
import { CreateStudentDto, UpdateStudentDto, StudentExamsDto, SetHoursDto, ArchiveStudentDto, RestoreStudentDto, StaffCancelBookingDto, StaffEditBookingDto, StaffCreateBookingDto } from './dto';
import { Db } from './db';
import { AuthRequest, AuthService, SessionGuard, digest, decryptSecret, encryptSecret, hashPassword, requirePermission } from './auth';
import { studentSummarySelect, studentExamFields, validateStudentProfile } from './student-profile';
import { ActivationDto, AssignRoleDto, AvailabilityDto, BlockDto, BookingDto, CreateUserDto, CreditDto, LocationDto, LoginDto, MfaLoginDto, RoleDto, SettlementDto, VehicleAssignmentDto, VehicleDto } from './dto';
import { Scheduling, assertFree, audit, parseTime } from './scheduling';

async function studentRole(tx: Prisma.TransactionClient) {
  const role = await tx.role.upsert({ where: { name: 'Kursant' }, create: { name: 'Kursant', permissions: ['chat.own'], requiresMfa: false }, update: {} });
  if (role.requiresMfa) throw new BadRequestException('Rola Kursant wymaga MFA. Najpierw zmień konfigurację roli lub skonfiguruj MFA użytkownika.');
  return role;
}

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private auth: AuthService, @Inject(Db) private db: Db) {}
  @Post('login') @Header('Cache-Control', 'no-store')
  async login(@Body() input: LoginDto, @Req() req: AuthRequest, @Res({ passthrough: true }) res: Response) {
    requireAppOrigin(req.headers.origin);
    const result = await this.auth.login(input.email, input.password);
    if (result.mfaRequired) {
      res.clearCookie('karo_session', { path: '/api' });
      res.cookie('karo_mfa', result.challengeToken, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 5 * 60_000, path: '/api/auth' });
      return { mfaRequired: true };
    }
    this.setSessionCookie(res, result.token);
    return result.user;
  }
  @Post('mfa') @Header('Cache-Control', 'no-store')
  async mfa(@Body() input: MfaLoginDto, @Req() req: AuthRequest, @Res({ passthrough: true }) res: Response) {
    requireAppOrigin(req.headers.origin);
    const result = await this.auth.completeMfa(req.cookies?.karo_mfa, input.code);
    this.setSessionCookie(res, result.token);
    return result.user;
  }
  private setSessionCookie(res: Response, token: string) {
    res.clearCookie('karo_mfa', { path: '/api/auth' });
    res.cookie('karo_session', token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 3_600_000, path: '/api' });
  }
  @Get('me') @UseGuards(SessionGuard)
  me(@Req() req: AuthRequest) { return req.actor; }
  @Post('logout') @Header('Cache-Control', 'no-store')
  async logout(@Req() req: AuthRequest, @Res({ passthrough: true }) res: Response) {
    requireAppOrigin(req.headers.origin);
    const token = req.cookies?.karo_session;
    if (token) await this.db.session.deleteMany({ where: { id: digest(token) } });
    const challenge = req.cookies?.karo_mfa;
    if (challenge) await this.db.mfaChallenge.deleteMany({ where: { id: digest(challenge) } });
    res.clearCookie('karo_session', { path: '/api' });
    res.clearCookie('karo_mfa', { path: '/api/auth' });
    return { ok: true };
  }
}

@Controller() @UseGuards(SessionGuard)
export class ApiController {
  constructor(@Inject(Db) private db: Db, @Inject(Scheduling) private scheduling: Scheduling) {}

  @Get('roles')
  roles(@Req() req: AuthRequest) { requirePermission(req.actor, 'roles.manage'); return this.db.role.findMany(); }
  @Post('roles')
  async role(@Req() req: AuthRequest, @Body() input: RoleDto) {
    requirePermission(req.actor, 'roles.manage');
    if (input.permissions.includes('roles.manage') && !input.requiresMfa) throw new BadRequestException('Zarządzanie rolami wymaga MFA.');
    return this.db.$transaction(async tx => {
      const role = await tx.role.create({ data: input });
      await audit(tx, req.actor.id, 'role.created', role.id, { ...input });
      return role;
    });
  }
  @Post('users/:id/roles')
  async assignRole(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) userId: string, @Body() input: AssignRoleDto) {
    requirePermission(req.actor, 'roles.manage');
    return this.db.$transaction(async tx => {
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const role = await tx.role.findUniqueOrThrow({ where: { id: input.roleId } });
      if (role.name === 'Kursant' && !await tx.student.findUnique({ where: { userId }, select: { id: true } })) {
        throw new BadRequestException('Dodaj kursanta w zakładce „Kursanci”.');
      }
      if (role.requiresMfa && !user.totpSecret) throw new BadRequestException('Najpierw skonfiguruj MFA użytkownika.');
      const result = await tx.userRole.upsert({ where: { userId_roleId: { userId, roleId: role.id } }, create: { userId, roleId: role.id }, update: {} });
      await audit(tx, req.actor.id, 'role.assigned', userId, { roleId: role.id });
      return result;
    });
  }
  @Post('users')
  async user(@Req() req: AuthRequest, @Body() input: CreateUserDto) {
    requirePermission(req.actor, 'users.manage');
    // Provisioning only; verification/invitation email is a separate milestone.
    if (input.type === 'STUDENT') throw new BadRequestException('Dodaj kursanta przez formularz Kursanci lub POST /students z pełnymi danymi profilu.');
    return this.db.$transaction(async tx => {
      const role = input.type === 'STUDENT' ? await studentRole(tx) : null;
      const user = await tx.user.create({ data: { email: input.email.toLowerCase().trim(), name: input.name, passwordHash: hashPassword(input.password), student: input.type === 'STUDENT' ? { create: { courseType: input.courseType || 'FULL' } } : undefined, instructor: input.type === 'INSTRUCTOR' ? { create: {} } : undefined }, select: { id: true, email: true, student: true, instructor: true } });
      if (user.instructor) {
        const role = await tx.role.findUniqueOrThrow({ where: { name: 'Instruktor' } });
        await tx.userRole.create({ data: { userId: user.id, roleId: role.id } });
      }
      if (role) await tx.userRole.create({ data: { userId: user.id, roleId: role.id } });
      await audit(tx, req.actor.id, 'user.created', user.id, { type: input.type });
      return user;
    });
  }
  @Post('students')
  async createStudent(@Req() req: AuthRequest, @Body() input: CreateStudentDto) {
    requirePermission(req.actor, 'users.manage');
    if (input.hours > 0) requirePermission(req.actor, 'payments.confirm');
    validateStudentProfile(input);
    const name = input.name.trim();
    if (name.length < 2) throw new BadRequestException('Podaj imię i nazwisko.');
    try {
      return await this.db.$transaction(async tx => {
        const role = await studentRole(tx);
        const user = await tx.user.create({
          data: {
            name, email: input.email.trim().toLowerCase(),
            passwordHash: hashPassword(randomBytes(32).toString('base64url')),
            roles: { create: { roleId: role.id } },
            student: { create: { courseType: input.courseType, pkk: input.courseType === 'FULL' ? input.pkk : null, phone: input.phone.trim(), correspondenceAddress: input.correspondenceAddress?.trim() || null, birthDate: input.birthDate, peselEncrypted: encryptSecret(input.pesel), bookingActive: input.bookingActive } },
          },
          select: { id: true, name: true, email: true, student: { select: studentSummarySelect } },
        });
        if (input.hours > 0) await tx.hourEntry.create({ data: { studentId: user.student!.id, delta: input.hours, reason: 'Początkowa pula godzin — ręczne dodanie kursanta', actorId: req.actor.id } });
        await audit(tx, req.actor.id, 'student.created', user.student!.id, { userId: user.id, courseType: input.courseType, hours: input.hours, bookingActive: input.bookingActive });
        return user.student;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('Konto z podanym adresem e-mail już istnieje.');
      throw error;
    }
  }
  @Patch('students/:id')
  async updateStudent(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: UpdateStudentDto) {
    requirePermission(req.actor, 'users.manage');
    const name = input.name.trim(), email = input.email.trim().toLowerCase();
    if (name.length < 2) throw new BadRequestException('Podaj imię i nazwisko.');
    try {
      return await this.scheduling.transact(async tx => {
        const before = await tx.student.findUniqueOrThrow({ where: { id }, include: { user: { select: { email: true } } } });
        if (before.archivedAt) throw new ConflictException('Profil kursanta jest w archiwum.');
        const pesel = input.pesel || (before.peselEncrypted ? decryptSecret(before.peselEncrypted) : '');
        if (!pesel) throw new BadRequestException('Uzupełnij numer PESEL kursanta.');
        validateStudentProfile({ ...input, pesel });
        const emailChanged = email !== before.user.email;
        await tx.user.update({ where: { id: before.userId }, data: { name, email, ...(emailChanged ? { verifiedAt: null } : {}) } });
        if (emailChanged) await tx.session.deleteMany({ where: { userId: before.userId } });
        const student = await tx.student.update({ where: { id }, data: {
          phone: input.phone.trim(), correspondenceAddress: input.correspondenceAddress?.trim() || null,
          birthDate: input.birthDate, courseType: input.courseType,
          pkk: input.courseType === 'FULL' ? input.pkk : null,
          ...(input.pesel ? { peselEncrypted: encryptSecret(input.pesel) } : {}),
        }, select: studentSummarySelect });
        await audit(tx, req.actor.id, 'student.updated', id, { fields: ['name', 'email', 'phone', 'correspondenceAddress', 'birthDate', 'courseType', 'pkk', ...(input.pesel ? ['pesel'] : [])], emailChanged });
        return student;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('Konto z podanym adresem e-mail już istnieje.');
      throw error;
    }
  }
  @Patch('students/:id/exams')
  updateStudentExams(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: StudentExamsDto) {
    requirePermission(req.actor, 'users.manage');
    const fields = studentExamFields.filter(field => input[field] !== undefined);
    if (!fields.length) throw new BadRequestException('Wybierz status egzaminu do zmiany.');
    return this.scheduling.transact(async tx => {
      const before = await tx.student.findUniqueOrThrow({ where: { id } });
      if (before.archivedAt) throw new ConflictException('Profil kursanta jest w archiwum.');
      if (before.courseType !== 'FULL') throw new BadRequestException('Egzaminy dotyczą wyłącznie pełnego kursu.');
      const result = await tx.student.update({ where: { id }, data: Object.fromEntries(fields.map(field => [field, input[field]])), select: studentSummarySelect });
      const changed = fields.filter(field => input[field] !== before[field]);
      if (changed.length) await audit(tx, req.actor.id, 'student.exams.updated', id, { before: Object.fromEntries(changed.map(field => [field, before[field]])), after: Object.fromEntries(changed.map(field => [field, input[field]])) });
      return result;
    });
  }
  @Post('students/:id/archive')
  archiveStudent(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: ArchiveStudentDto) {
    requirePermission(req.actor, 'users.manage');
    if (input.reason === 'COMPLETED') requirePermission(req.actor, 'course.complete');
    if ((input.refundAmountCents || 0) > 0) requirePermission(req.actor, 'payments.confirm');
    const comment = input.comment?.trim() || null;
    return this.scheduling.transact(async tx => {
      const student = await tx.student.findUniqueOrThrow({ where: { id } });
      if (student.archivedAt) throw new ConflictException('Kursant jest już zarchiwizowany.');
      if (input.reason === 'COMPLETED') {
        if (student.courseType !== 'FULL' || !studentExamFields.every(field => student[field])) throw new ConflictException('Zakończenie kursu wymaga potwierdzenia wszystkich czterech egzaminów.');
        const driven = await tx.booking.aggregate({ where: { studentId: id, status: 'SETTLED', ...(student.trainingStartedAt ? { start: { gte: student.trainingStartedAt } } : {}) }, _sum: { attended: true } });
        if ((driven._sum.attended || 0) < 30) throw new ConflictException('Zakończenie kursu wymaga 30 faktycznie odbytych godzin jazd.');
      }
      const now = new Date();
      const unresolved = await tx.booking.findFirst({ where: { studentId: id, status: 'CONFIRMED', start: { lte: now } } });
      if (unresolved) throw new ConflictException('Najpierw rozlicz trwające lub zakończone jazdy kursanta.');
      const open = await tx.booking.findMany({ where: { studentId: id, status: { in: ['PENDING', 'CONFIRMED'] } }, select: { id: true, start: true, status: true } });
      for (const booking of open) {
        const status = booking.start <= now ? 'EXPIRED' : 'CANCELLED';
        await tx.booking.update({ where: { id: booking.id }, data: { status } });
        await audit(tx, req.actor.id, 'booking.closed_on_student_archive', booking.id, { before: booking.status, after: status, studentId: id });
      }
      const archived = await tx.student.update({ where: { id }, data: { archivedAt: now, archivedBy: req.actor.id, archiveReason: input.reason, archiveComment: comment, refundAmountCents: input.refundAmountCents ?? null, bookingActive: false, blockReason: input.reason === 'COMPLETED' ? 'Kurs zakończony — profil w archiwum.' : 'Profil kursanta zarchiwizowany.' }, select: studentSummarySelect });
      await tx.user.update({ where: { id: student.userId }, data: { active: false } });
      await tx.session.deleteMany({ where: { userId: student.userId } });
      await audit(tx, req.actor.id, 'student.archived', id, { reason: input.reason, comment, refundAmountCents: input.refundAmountCents ?? null, previousBookingActive: student.bookingActive, closedBookings: open.length });
      return archived;
    });
  }
  @Get('students/:id/details') @Header('Cache-Control', 'no-store')
  studentDetails(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    requirePermission(req.actor, 'users.manage');
    return this.scheduling.transact(async tx => {
      const student = await tx.student.findUniqueOrThrow({ where: { id }, select: { ...studentSummarySelect, peselEncrypted: true, user: { select: { id: true, name: true, email: true, active: true, verifiedAt: true, createdAt: true, roles: { select: { role: { select: { name: true } } } } } } } });
      const balance = await tx.hourEntry.aggregate({ where: { studentId: id }, _sum: { delta: true } });
      const attended = await tx.booking.aggregate({ where: { studentId: id, status: 'SETTLED', ...(student.trainingStartedAt ? { start: { gte: student.trainingStartedAt } } : {}) }, _sum: { attended: true } });
      const reserved = await tx.booking.aggregate({ where: { studentId: id, status: { in: ['PENDING', 'CONFIRMED'] } }, _sum: { hours: true } });
      const archivedByUser = student.archivedBy ? await tx.user.findUnique({ where: { id: student.archivedBy }, select: { name: true } }) : null;
      const { peselEncrypted, ...details } = student;
      return { ...details, pesel: peselEncrypted ? decryptSecret(peselEncrypted) : null, archivedByName: archivedByUser?.name || null, summary: { balance: balance._sum.delta || 0, attended: attended._sum.attended || 0, reserved: reserved._sum.hours || 0 } };
    });
  }
  @Get('students/:id/restore')
  restoreInfo(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    requirePermission(req.actor, 'users.manage');
    return this.scheduling.transact(async tx => {
      const student = await tx.student.findUniqueOrThrow({ where: { id } });
      if (!student.archivedAt) throw new ConflictException('Kursant nie znajduje się w archiwum.');
      const balance = await tx.hourEntry.aggregate({ where: { studentId: id }, _sum: { delta: true } });
      return { balance: balance._sum.delta || 0 };
    });
  }
  @Post('students/:id/restore')
  restoreStudent(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: RestoreStudentDto) {
    requirePermission(req.actor, 'users.manage');
    if (input.hours > 0) requirePermission(req.actor, 'payments.confirm');
    const comment = input.comment?.trim() || null;
    if (input.courseType === 'FULL' && !/^\d{20}$/.test(input.pkk || '')) throw new BadRequestException('Pełny kurs wymaga 20-cyfrowego numeru PKK.');
    return this.scheduling.transact(async tx => {
      const before = await tx.student.findUniqueOrThrow({ where: { id } });
      if (!before.archivedAt) throw new ConflictException('Kursant nie znajduje się w archiwum.');
      if (await tx.booking.findFirst({ where: { studentId: id, status: { in: ['PENDING', 'CONFIRMED'] } } })) throw new ConflictException('Najpierw rozwiąż aktywne rezerwacje poprzedniego szkolenia.');
      const balance = await tx.hourEntry.aggregate({ where: { studentId: id }, _sum: { delta: true } });
      const previousBalance = balance._sum.delta || 0;
      if (previousBalance !== input.expectedBalance) throw new ConflictException('Saldo godzin zmieniło się. Zamknij i ponownie otwórz przywracanie.');
      if (previousBalance !== 0) requirePermission(req.actor, 'payments.confirm');
      const attended = await tx.booking.aggregate({ where: { studentId: id, status: 'SETTLED', ...(before.trainingStartedAt ? { start: { gte: before.trainingStartedAt } } : {}) }, _sum: { attended: true } });
      const now = new Date();
      if (previousBalance) await tx.hourEntry.create({ data: { studentId: id, delta: -previousBalance, actorId: req.actor.id, reason: ['Zamknięcie salda poprzedniego szkolenia przy przywróceniu.', comment].filter(Boolean).join(' ') } });
      if (input.hours) await tx.hourEntry.create({ data: { studentId: id, delta: input.hours, actorId: req.actor.id, reason: ['Początkowa pula nowego szkolenia.', comment].filter(Boolean).join(' ') } });
      await tx.user.update({ where: { id: before.userId }, data: { active: true } });
      await tx.session.deleteMany({ where: { userId: before.userId } });
      const student = await tx.student.update({ where: { id }, data: {
        archivedAt: null, archivedBy: null, archiveReason: null, archiveComment: null, refundAmountCents: null,
        courseType: input.courseType, pkk: input.courseType === 'FULL' ? input.pkk : null,
        trainingStartedAt: now, bookingActive: input.bookingActive,
        blockReason: input.bookingActive ? null : 'Rezerwacje wstrzymane po przywróceniu kursanta.',
        internalTheoryPassed: false, internalPracticePassed: false, stateTheoryPassed: false, statePracticePassed: false,
      }, select: studentSummarySelect });
      await audit(tx, req.actor.id, 'student.restored', id, { comment, previous: {
        courseType: before.courseType, pkk: before.pkk,
        trainingStartedAt: before.trainingStartedAt?.toISOString() || null,
        archivedAt: before.archivedAt.toISOString(), archivedBy: before.archivedBy,
        archiveReason: before.archiveReason, archiveComment: before.archiveComment, refundAmountCents: before.refundAmountCents,
        exams: Object.fromEntries(studentExamFields.map(field => [field, before[field]])),
        attended: attended._sum.attended || 0, balance: previousBalance,
      }, next: { courseType: input.courseType, hours: input.hours, bookingActive: input.bookingActive, trainingStartedAt: now.toISOString() } });
      return student;
    });
  }
  @Get('students/:id/training-history')
  async trainingHistory(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    requirePermission(req.actor, 'users.manage');
    await this.db.student.findUniqueOrThrow({ where: { id }, select: { id: true } });
    return this.db.audit.findMany({ where: { targetId: id, action: { in: ['student.archived', 'student.restored'] } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { id: true, action: true, data: true, createdAt: true, actorId: true } });
  }
  @Get('students')
  students(@Req() req: AuthRequest, @Query() query: StudentListQuery) {
    requirePermission(req.actor, 'users.manage');
    return this.db.$transaction(tx => listStudents(tx, query), { isolationLevel: 'RepeatableRead' });
  }
  @Post('students/:id/activation')
  activation(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: ActivationDto) {
    requirePermission(req.actor, 'users.manage');
    return this.scheduling.transact(async tx => {
      const before = await tx.student.findUniqueOrThrow({ where: { id }, include: { user: { select: { active: true } } } });
      if (before.archivedAt) throw new ConflictException('Kursant w archiwum nie może mieć aktywowanych rezerwacji.');
      if (input.active && !before.user.active) throw new ConflictException('Nie można aktywować rezerwacji dla nieaktywnego konta.');
      const reason = input.reason?.trim() || null;
      const student = await tx.student.update({ where: { id }, data: { bookingActive: input.active, blockReason: input.active ? null : reason }, select: studentSummarySelect });
      await audit(tx, req.actor.id, 'student.activation', id, { before: before.bookingActive, after: input.active, reason });
      return student;
    });
  }
  @Get('students/:id/hours')
  async studentHours(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    requirePermission(req.actor, 'payments.confirm');
    return this.scheduling.transact(async tx => {
      await tx.student.findUniqueOrThrow({ where: { id } });
      const balance = await tx.hourEntry.aggregate({ where: { studentId: id }, _sum: { delta: true } });
      const reserved = await tx.booking.aggregate({ where: { studentId: id, status: { in: ['PENDING', 'CONFIRMED'] } }, _sum: { hours: true } });
      return { balance: balance._sum.delta || 0, reserved: reserved._sum.hours || 0 };
    });
  }
  @Post('students/:id/hours/total')
  setStudentHours(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: SetHoursDto) {
    requirePermission(req.actor, 'payments.confirm');
    return this.scheduling.transact(async tx => {
      await tx.student.findUniqueOrThrow({ where: { id } });
      const balance = await tx.hourEntry.aggregate({ where: { studentId: id }, _sum: { delta: true } });
      const before = balance._sum.delta || 0;
      if (before !== input.expectedBalance) throw new ConflictException('Saldo zmieniło się. Zamknij i otwórz okno ponownie.');
      const reserved = await tx.booking.aggregate({ where: { studentId: id, status: { in: ['PENDING', 'CONFIRMED'] } }, _sum: { hours: true } });
      if (input.hours < (reserved._sum.hours || 0)) throw new ConflictException('Saldo nie może być mniejsze niż liczba zarezerwowanych godzin.');
      const delta = input.hours - before;
      const reason = input.reason?.trim() || '';
      if (delta) await tx.hourEntry.create({ data: { studentId: id, delta, reason, actorId: req.actor.id } });
      await audit(tx, req.actor.id, 'hours.adjusted', id, { before, after: input.hours, reason: reason || null });
      return { balance: input.hours };
    });
  }
  @Post('students/:id/hours')
  credit(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: CreditDto) {
    requirePermission(req.actor, 'payments.confirm');
    return this.db.$transaction(async tx => {
      const reason = input.reason?.trim() || '';
      const entry = await tx.hourEntry.create({ data: { studentId: id, delta: input.hours, reason, actorId: req.actor.id } });
      await audit(tx, req.actor.id, 'hours.credited', id, { hours: input.hours, reason: reason || null });
      return entry;
    });
  }
  @Get('resources')
  async resources() {
    const [vehicles, locations, instructors] = await Promise.all([
      this.db.vehicle.findMany({ where: { active: true } }), this.db.location.findMany({ where: { active: true } }),
      this.db.instructor.findMany({ where: { user: { active: true }, archivedAt: null }, select: { id: true, vehicles: { select: { vehicleId: true } }, autoAccept: true, user: { select: { name: true } } } }),
    ]);
    return { vehicles, locations, instructors: instructors.map(i => ({ ...i, vehicleIds: i.vehicles.map(v => v.vehicleId) })) };
  }
  @Post('vehicles')
  vehicle(@Req() req: AuthRequest, @Body() input: VehicleDto) {
    requirePermission(req.actor, 'resources.manage');
    return this.db.$transaction(async tx => { const result = await tx.vehicle.create({ data: input }); await audit(tx, req.actor.id, 'vehicle.created', result.id, { ...input }); return result; });
  }
  @Post('locations')
  location(@Req() req: AuthRequest, @Body() input: LocationDto) {
    requirePermission(req.actor, 'resources.manage');
    return this.db.$transaction(async tx => { const result = await tx.location.create({ data: input }); await audit(tx, req.actor.id, 'location.created', result.id, { ...input }); return result; });
  }
  @Post('vehicle-blocks')
  block(@Req() req: AuthRequest, @Body() input: BlockDto) {
    requirePermission(req.actor, 'resources.manage');
    const start = parseTime(input.start), end = parseTime(input.end);
    if (end <= start) throw new BadRequestException('Nieprawidłowy przedział.');
    return this.scheduling.transact(async tx => {
      await assertFree(tx, start, end, { vehicleId: input.vehicleId });
      const block = await tx.vehicleBlock.create({ data: { vehicleId: input.vehicleId, start, end, reason: input.reason?.trim() || '' } });
      await audit(tx, req.actor.id, 'vehicle.blocked', block.id, { reason: block.reason || null });
      return block;
    });
  }
  @Post('availability')
  async availability(@Req() req: AuthRequest, @Body() input: AvailabilityDto) {
    const instructor = await this.db.instructor.findUniqueOrThrow({ where: { id: input.instructorId } });
    if (!req.actor.permissions.includes('calendar.all')) {
      requirePermission(req.actor, 'calendar.own');
      if (instructor.userId !== req.actor.id) throw new ForbiddenException();
    }
    const start = parseTime(input.start), end = parseTime(input.end);
    if (end <= start) throw new BadRequestException('Nieprawidłowy przedział.');
    return this.db.$transaction(async tx => {
      const result = await tx.availability.create({ data: { instructorId: instructor.id, start, end } });
      await audit(tx, req.actor.id, 'availability.proposed', result.id, {});
      return result;
    });
  }
  @Post('availability/:id/approve')
  approve(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    requirePermission(req.actor, 'availability.approve');
    return this.scheduling.transact(async tx => {
      const before = await tx.availability.findUnique({ where: { id } });
      if (!before || before.planId || before.status !== 'PENDING') throw new BadRequestException('Zatwierdź oczekujące zgłoszenie dyspozycyjności w jego liście zmian.');
      const result = await tx.availability.update({ where: { id }, data: { status: 'APPROVED' } });
      await audit(tx, req.actor.id, 'availability.approved', id, {}); return result;
    });
  }
  @Get('bookings') bookings(@Req() req: AuthRequest) { return this.scheduling.list(req.actor); }
  @Post('bookings') book(@Req() req: AuthRequest, @Body() body: BookingDto) { return this.scheduling.book(req.actor, body); }
  @Get('bookings/staff-students') @Header('Cache-Control', 'no-store')
  staffBookingStudents(@Req() req: AuthRequest, @Query('q') query?: string) {
    return this.scheduling.staffBookingStudents(req.actor, query);
  }
  @Get('bookings/staff-students/:id/schedule') @Header('Cache-Control', 'no-store')
  staffBookingSchedule(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) studentId: string,
    @Query('instructorId', ParseUUIDPipe) instructorId: string,
    @Query('vehicleId', ParseUUIDPipe) vehicleId: string,
  ) {
    return this.scheduling.staffBookingSchedule(req.actor, studentId, instructorId, vehicleId);
  }
  @Post('bookings/staff') staffBook(@Req() req: AuthRequest, @Body() body: StaffCreateBookingDto) {
    return this.scheduling.bookByStaff(req.actor, body);
  }
  @Post('bookings/:id/accept') accept(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) { return this.scheduling.decide(req.actor, id, true); }
  @Post('bookings/:id/reject') reject(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body('reason') reason?: string) { return this.scheduling.decide(req.actor, id, false, reason); }
  @Post('bookings/:id/cancel') cancel(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) { return this.scheduling.cancel(req.actor, id); }
  @Post('bookings/:id/settle') settle(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: SettlementDto) { return this.scheduling.settle(req.actor, id, body); }
  @Get('bookings/:id/manage') @Header('Cache-Control', 'no-store') manageBooking(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) { return this.scheduling.manage(req.actor, id); }
  @Post('bookings/:id/staff-cancel') cancelBookingByStaff(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: StaffCancelBookingDto) { return this.scheduling.cancelByStaff(req.actor, id, body); }
  @Patch('bookings/:id') editBookingByStaff(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: StaffEditBookingDto) { return this.scheduling.editByStaff(req.actor, id, body); }
  @Post('bookings/:id/reschedule/:proposalId/accept') acceptReschedule(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Param('proposalId', ParseUUIDPipe) proposalId: string) { return this.scheduling.decideReschedule(req.actor, id, proposalId, true); }
  @Post('bookings/:id/reschedule/:proposalId/reject') rejectReschedule(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Param('proposalId', ParseUUIDPipe) proposalId: string) { return this.scheduling.decideReschedule(req.actor, id, proposalId, false); }
}
