import { Body, Controller, Get, Header, Inject, Patch, Req, UseGuards } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, IsUrl, Matches, MaxLength } from 'class-validator';
import { Db } from './db';
import { AuthRequest, SessionGuard, requirePermission } from './auth';
import { Scheduling, audit } from './scheduling';

const text = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() || null : value;
const digits = ({ value }: { value: unknown }) => typeof value === 'string' ? value.replace(/[\s-]/g, '') || null : value;
export class SchoolContactDto {
  @Transform(text) @IsOptional() @IsString() @MaxLength(200) companyName?: string | null;
  @Transform(text) @IsOptional() @Matches(/^\+?[0-9 ()-]{7,25}$/) phone?: string | null;
  @Transform(text) @IsOptional() @IsEmail() @MaxLength(254) email?: string | null;
  @Transform(text) @IsOptional() @IsString() @MaxLength(500) address?: string | null;
  @Transform(digits) @IsOptional() @Matches(/^\d{10}$/) taxId?: string | null;
  @Transform(digits) @IsOptional() @Matches(/^(\d{9}|\d{14})$/) regon?: string | null;
  @Transform(text) @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @MaxLength(500) website?: string | null;
  @Transform(text) @IsOptional() @IsString() @MaxLength(500) contactHours?: string | null;
  @Transform(text) @IsOptional() @IsString() @MaxLength(2000) additionalInfo?: string | null;
}

@Controller('school-contact')
export class SchoolContactController {
  constructor(@Inject(Db) private db: Db, @Inject(Scheduling) private scheduling: Scheduling) {}
  @Get() @Header('Cache-Control', 'no-store')
  async read() {
    return await this.db.schoolContact.findUnique({ where: { id: 'school' } }) || {
      companyName: null, phone: null, email: null, address: null, taxId: null,
      regon: null, website: null, contactHours: null, additionalInfo: null,
    };
  }
  @Patch() @UseGuards(SessionGuard) @Header('Cache-Control', 'no-store')
  update(@Req() req: AuthRequest, @Body() input: SchoolContactDto) {
    requirePermission(req.actor, 'resources.manage');
    return this.scheduling.transact(async tx => {
      const after = await tx.schoolContact.upsert({ where: { id: 'school' }, create: { id: 'school', ...input }, update: input });
      await audit(tx, req.actor.id, 'school.contact.updated', 'school', { fields: Object.keys(input) });
      return after;
    });
  }
}
