import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../database/prisma.service';
import { QUEUE_META_SYNC } from '../processors/meta-insights-sync.processor';

@Injectable()
export class MetaSyncSchedulerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MetaSyncSchedulerService.name);

  constructor(
    @InjectQueue(QUEUE_META_SYNC)
    private readonly metaSyncQueue: Queue,
    private readonly prisma: PrismaService,
  ) {}

  async onApplicationBootstrap() {
    this.logger.log('Inicializando agendador de sync Meta Ads (jobs repeatables)...');
    await this.scheduleActiveClients();
  }

  /**
   * Agenda jobs repeatables a cada 1 hora para todos os clientes ativos com metaAdAccountId.
   */
  async scheduleActiveClients() {
    const clients = await this.prisma.client.findMany({
      where: {
        active: true,
        metaAdAccountId: { not: null },
      },
    });

    for (const client of clients) {
      if (!client.metaAdAccountId) continue;

      const jobId = `meta-sync-repeat-${client.id}`;
      await this.metaSyncQueue.add(
        'sync-insights-repeatable',
        { clientId: client.id },
        {
          jobId,
          repeat: {
            pattern: '0 * * * *', // A cada 1 hora
          },
          removeOnComplete: true,
        },
      );
      this.logger.log(
        `Job repeatable de sync Meta Ads agendado para cliente ${client.name} (${client.id})`,
      );
    }
  }

  /**
   * Dispara um sync imediato em segundo plano para um determinado cliente.
   */
  async triggerSyncNow(clientId: string) {
    const job = await this.metaSyncQueue.add(
      'sync-insights-now',
      { clientId },
      {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
        removeOnComplete: true,
      },
    );

    return { jobId: job.id, message: 'Sync Meta Ads iniciado em segundo plano.' };
  }
}
