import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { SubscriptionsService } from './subscriptions.service.js';

const SWEEP_INTERVAL_MS = 10 * 60 * 1000;

// Suspends companies whose trial or paid time is over: once at start-up, then
// every 10 minutes. Safe with several API instances (each suspension is a
// conditional update).
@Injectable()
export class BillingSweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(BillingSweeper.name);
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> = Promise.resolve();

  constructor(private readonly subscriptions: SubscriptionsService) {}

  onApplicationBootstrap() {
    this.run();
    this.timer = setInterval(() => this.run(), SWEEP_INTERVAL_MS);
    // A pending pass must not keep a script (seed, create-admin) alive.
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }

  // One pass, after any pass already running. Never throws.
  private run() {
    this.running = this.running.then(async () => {
      try {
        const suspended = await this.subscriptions.suspendEnded();
        if (suspended > 0) this.logger.log(`Suspended ${suspended} ${suspended === 1 ? 'company' : 'companies'} for non-payment`);
      } catch (error) {
        this.logger.error('Billing sweep failed', error instanceof Error ? error.stack : undefined);
      }
    });
  }
}
