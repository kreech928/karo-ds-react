import { BadRequestException } from '@nestjs/common';
import { DateTime } from 'luxon';
import { CreateStudentDto } from './dto';

// Reuse explicit projections so encrypted identifiers never reach list/portal responses.
export const studentSummarySelect = {
  id: true, userId: true, courseType: true, pkk: true, phone: true,
  correspondenceAddress: true, birthDate: true, bookingActive: true,
  blockReason: true, emergencyLimit: true,
  archivedAt: true, archivedBy: true, archiveReason: true, archiveComment: true, refundAmountCents: true,
  trainingStartedAt: true,
  internalTheoryPassed: true, internalPracticePassed: true,
  stateTheoryPassed: true, statePracticePassed: true,
} as const;
export const studentExamFields = ['internalTheoryPassed', 'internalPracticePassed', 'stateTheoryPassed', 'statePracticePassed'] as const;

export function validateStudentProfile(input: Pick<CreateStudentDto, 'birthDate' | 'pesel' | 'courseType' | 'pkk'>) {
  const date = DateTime.fromISO(input.birthDate, { zone: 'Europe/Warsaw' });
  if (!date.isValid || date > DateTime.now().setZone('Europe/Warsaw').startOf('day')) throw new BadRequestException('Podaj prawidłową datę urodzenia, nie późniejszą niż dzisiaj.');
  const pesel = input.pesel;
  if (!/^\d{11}$/.test(pesel)) throw new BadRequestException('PESEL musi zawierać 11 cyfr.');
  const weights = [1, 3, 7, 9, 1, 3, 7, 9, 1, 3];
  const checksum = (10 - weights.reduce((sum, weight, index) => sum + weight * Number(pesel[index]), 0) % 10) % 10;
  if (checksum !== Number(pesel[10])) throw new BadRequestException('Nieprawidłowa suma kontrolna numeru PESEL.');
  const encodedMonth = Number(pesel.slice(2, 4));
  const centuries = [1900, 2000, 2100, 2200, 1800];
  const century = centuries[Math.floor(encodedMonth / 20)];
  const year = century + Number(pesel.slice(0, 2));
  const month = encodedMonth % 20;
  if (year !== date.year || month !== date.month || Number(pesel.slice(4, 6)) !== date.day) throw new BadRequestException('Numer PESEL nie zgadza się z datą urodzenia.');
  if (input.courseType === 'FULL' && !/^\d{20}$/.test(input.pkk || '')) throw new BadRequestException('Pełny kurs wymaga 20-cyfrowego numeru PKK.');
}
