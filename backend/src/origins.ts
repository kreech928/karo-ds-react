import { ForbiddenException } from '@nestjs/common';

export function appOrigins(): string[] {
  return [...new Set([process.env.APP_ORIGIN || '', ...(process.env.APP_ADDITIONAL_ORIGINS || '').split(',')].map(origin => origin.trim()).filter(Boolean))];
}

export function requireAppOrigin(origin: string | undefined): void {
  if (!origin || !appOrigins().includes(origin)) throw new ForbiddenException('Nieprawidłowe źródło żądania.');
}
