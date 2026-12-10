import { ArrayUnique, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Length, Matches, Max, Min, ValidateIf } from 'class-validator';
import { PERMISSIONS } from './policy';

export class LoginDto {
  @IsEmail() email!: string;
  @IsString() @Length(1, 200) password!: string;
}
export class MfaLoginDto { @IsString() @Matches(/^\d{6}$/, { message: 'Podaj sześciocyfrowy kod.' }) code!: string; }
export class RoleDto {
  @IsString() @Length(2, 80) name!: string;
  @IsArray() @ArrayUnique() @IsIn(PERMISSIONS, { each: true }) permissions!: string[];
  @IsBoolean() requiresMfa!: boolean;
}
export class CreateUserDto {
  @IsEmail() email!: string;
  @IsString() @Length(2, 100) name!: string;
  @IsString() @Length(12, 200) password!: string;
  @IsIn(['STUDENT', 'INSTRUCTOR']) type!: string;
  @IsOptional() @IsIn(['FULL', 'SUPPLEMENTARY']) courseType?: string;
}
export class CreateStudentDto {
  @IsString() @Length(2, 100) @Matches(/\S/) name!: string;
  @IsEmail() @Length(3, 254) email!: string;
  @IsString() @Matches(/^\+?[0-9 ()-]{7,25}$/, { message: 'Podaj prawidłowy numer telefonu.' }) phone!: string;
  @IsOptional() @IsString() @Length(0, 500) correspondenceAddress?: string;
  @Matches(/^\d{11}$/, { message: 'PESEL musi zawierać 11 cyfr.' }) pesel!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) birthDate!: string;
  @IsIn(['FULL', 'SUPPLEMENTARY']) courseType!: string;
  @IsOptional() @Matches(/^\d{20}$/) pkk?: string;
  @IsInt() @Min(0) @Max(500) hours!: number;
  @IsBoolean() bookingActive!: boolean;
}
export class StudentExamsDto {
  @ValidateIf((_object, value) => value !== undefined) @IsBoolean() internalTheoryPassed?: boolean;
  @ValidateIf((_object, value) => value !== undefined) @IsBoolean() internalPracticePassed?: boolean;
  @ValidateIf((_object, value) => value !== undefined) @IsBoolean() stateTheoryPassed?: boolean;
  @ValidateIf((_object, value) => value !== undefined) @IsBoolean() statePracticePassed?: boolean;
}
export class ArchiveStudentDto {
  @IsIn(['COMPLETED', 'WITHDRAWN', 'NON_PAYMENT', 'OTHER']) reason!: string;
  @IsOptional() @IsString() @Length(0, 2000) comment?: string;
  @ValidateIf((_object, value) => value !== undefined) @IsInt() @Min(0) @Max(100000000) refundAmountCents?: number;
}
export class RestoreStudentDto {
  @IsInt() expectedBalance!: number;
  @IsIn(['FULL', 'SUPPLEMENTARY']) courseType!: string;
  @IsOptional() @Matches(/^\d{20}$/) pkk?: string;
  @IsInt() @Min(0) @Max(500) hours!: number;
  @IsBoolean() bookingActive!: boolean;
  @IsOptional() @IsString() @Length(0, 2000) comment?: string;
}
export class UpdateStudentDto {
  @IsString() @Length(2, 100) @Matches(/\S/) name!: string;
  @IsEmail() @Length(3, 254) email!: string;
  @IsString() @Matches(/^\+?[0-9 ()-]{7,25}$/) phone!: string;
  @IsOptional() @IsString() @Length(0, 500) correspondenceAddress?: string;
  @IsOptional() @Matches(/^\d{11}$/) pesel?: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) birthDate!: string;
  @IsIn(['FULL', 'SUPPLEMENTARY']) courseType!: string;
  @IsOptional() @Matches(/^\d{20}$/) pkk?: string;
}
export class AvailabilityDto {
  @IsUUID() instructorId!: string;
  @IsISO8601({ strict: true }, { message: 'Podaj datę ISO ze strefą czasową.' }) start!: string;
  @IsISO8601({ strict: true }) end!: string;
}
export class BookingDto extends AvailabilityDto {
  @IsUUID() locationId!: string;
}

export class StaffCreateBookingDto extends BookingDto {
  @IsUUID() studentId!: string;
  @IsUUID() vehicleId!: string;
  @IsOptional() @IsString() @Length(0, 500) reason?: string;
  @IsOptional() @IsBoolean() manualOverride?: boolean;
}

export class PreferredLocationDto {
  @IsUUID() locationId!: string;
}
export class SettlementDto {
  @IsOptional() @IsInt() @Min(0) expectedVersion?: number;
  @IsInt() @Min(0) @Max(4) attended!: number;
  @IsInt() @Min(0) @Max(4) chargedAbsence!: number;
  @IsOptional() @IsString() @Length(0, 500) reason?: string;
}
export class StaffCancelBookingDto {
  @IsInt() @Min(0) expectedVersion!: number;
  @IsOptional() @IsString() @Length(0, 500) reason?: string;
}
export class StaffEditBookingDto extends StaffCancelBookingDto {
  @IsUUID() instructorId!: string;
  @IsUUID() vehicleId!: string;
  @IsUUID() locationId!: string;
  @IsISO8601({ strict: true }) start!: string;
  @IsISO8601({ strict: true }) end!: string;
  @IsOptional() @IsUUID() expectedProposalId?: string;
}
export class CreditDto {
  @IsInt() @Min(1) @Max(500) hours!: number;
  @IsOptional() @IsString() @Length(0, 500) reason?: string;
}
export class SetHoursDto {
  @IsInt() @Min(0) @Max(10000) hours!: number;
  @IsInt() expectedBalance!: number;
  @IsOptional() @IsString() @Length(0, 500) reason?: string;
}
export class ActivationDto {
  @IsBoolean() active!: boolean;
  @IsOptional() @IsString() @Length(0, 500) reason?: string;
}
export class VehicleDto {
  @IsString() @Length(2, 80) name!: string;
  @IsString() @Length(2, 20) plate!: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) inspectionDue?: string | null;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) insuranceDue?: string | null;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) servicePlannedOn?: string | null;
}
export class LocationDto {
  @IsString() @Length(2, 100) name!: string;
  @IsString() @Length(3, 300) address!: string;
}
export class VehicleAssignmentDto { @IsUUID() vehicleId!: string; }
export class InstructorVehiclesDto { @IsArray() @ArrayUnique() @IsUUID('all', { each: true }) vehicleIds!: string[]; }
export class BlockDto {
  @IsUUID() vehicleId!: string;
  @IsISO8601({ strict: true }) start!: string;
  @IsISO8601({ strict: true }) end!: string;
  @IsOptional() @IsString() @Length(0, 500) reason?: string;
}
export class AssignRoleDto { @IsUUID() roleId!: string; }
export class VehicleFaultDto {
  @IsISO8601({ strict: true }) start!: string;
  @IsOptional() @IsISO8601({ strict: true }) end?: string;
  @IsOptional() @IsString() @Length(0, 1000) comment?: string;
}
export class InstructorProfileDto {
  @IsString() @Length(1, 100) givenNames!: string;
  @IsString() @Length(1, 100) familyNames!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) birthDate!: string;
  @IsString() @Matches(/^\+?[0-9 ()-]{7,25}$/) phone!: string;
  @IsEmail() @Length(3, 254) email!: string;
  @IsString() @Length(1, 60) instructorNumber!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) licenseValidUntil!: string;
  @IsOptional() @IsBoolean() accountActive?: boolean;
  @IsOptional() @IsArray() @ArrayUnique() @IsUUID('all', { each: true }) roleIds?: string[];
}
