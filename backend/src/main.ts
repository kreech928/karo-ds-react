import 'reflect-metadata';
import 'dotenv/config';
import { Notifications, NotificationsController } from './notifications';
import { appOrigins } from './origins';
import { Module, Controller, Get, ValidationPipe } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Db } from './db';
import { AuthService, SessionGuard } from './auth';
import { ApiController, AuthController } from './api';
import { Scheduling } from './scheduling';
import { AutoSettlement } from './auto-settlement';
import { PortalController } from './portal';
import { ResourcesController } from './resources';
import { InstructorsController } from './instructors';
import { SchoolContactController } from './school-contact';
import { AvailabilityPlans, AvailabilityPlansController } from './availability-plans';

@Controller('health')
class HealthController { @Get() check() { return { status: 'ok' }; } }
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }])],
  controllers: [NotificationsController, HealthController, AuthController, ApiController, PortalController, ResourcesController, InstructorsController, SchoolContactController, AvailabilityPlansController],
  providers: [Notifications, Db, AuthService, SessionGuard, Scheduling, AutoSettlement, AvailabilityPlans, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class AppModule {}

async function bootstrap() {
  if (process.env.NODE_ENV === 'production' && process.env.DEV_DISABLE_MFA === 'true') throw new Error('DEV_DISABLE_MFA must be false in production.');
  if (!process.env.DATABASE_URL || !process.env.APP_ORIGIN || !/^[a-f0-9]{64}$/i.test(process.env.AUTH_ENCRYPTION_KEY || '')) throw new Error('Configure DATABASE_URL, APP_ORIGIN and AUTH_ENCRYPTION_KEY.');
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({ origin: appOrigins(), credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT || 3000), '0.0.0.0');
}
void bootstrap();
