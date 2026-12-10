import { ConflictException, Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { Db } from './db';
import { Scheduling } from './scheduling';

@Injectable()
export class AutoSettlement implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AutoSettlement.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private stopping = false;

  constructor(@Inject(Db) private db: Db, @Inject(Scheduling) private scheduling: Scheduling) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.run(), 30_000);
    void this.run();
  }

  onModuleDestroy() {
    this.stopping = true;
    clearInterval(this.timer);
  }

  private async run() {
    if (this.running || this.stopping) return;
    this.running = true;
    const cutoff = new Date();
    try {
      const bookings = await this.db.booking.findMany({
        where: { status: 'CONFIRMED', end: { lte: cutoff } },
        orderBy: [{ end: 'asc' }, { id: 'asc' }],
        take: 100,
        select: { id: true },
      });
      for (const { id } of bookings) {
        if (this.stopping) break;
        try {
          await this.scheduling.autoSettle(id, cutoff);
        } catch (error) {
          // A concurrent edit can win. The next pass checks the committed state again.
          if (!(error instanceof ConflictException)) this.logger.error(`Could not settle booking ${id}.`);
        }
      }
    } catch {
      if (!this.stopping) this.logger.error('Could not load bookings for automatic settlement.');
    } finally {
      this.running = false;
    }
  }
}
