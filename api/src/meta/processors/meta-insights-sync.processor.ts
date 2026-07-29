import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../database/prisma.service';
import { MetaAdsService, MetaAuthException } from '../services/meta-ads.service';
import { SyncJobType, SyncStatus } from '@prisma/client';

export const QUEUE_META_SYNC = 'meta-sync';

@Processor(QUEUE_META_SYNC)
@Injectable()
export class MetaInsightsSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(MetaInsightsSyncProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly metaAdsService: MetaAdsService,
  ) {
    super();
  }

  async process(job: Job<{ clientId: string }>): Promise<any> {
    const { clientId } = job.data || {};
    this.logger.log(`Iniciando sync Meta Ads para cliente ${clientId}, job ${job?.id}`);

    if (!clientId) {
      this.logger.warn(`Job de sync Meta Ads recebido sem clientId.`);
      return { skipped: true, reason: 'missing_client_id' };
    }

    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
    });

    if (!client || !client.active) {
      this.logger.warn(`Cliente ${clientId} não encontrado ou inativo.`);
      return { skipped: true, reason: 'client_inactive_or_not_found' };
    }

    if (!client.metaAdAccountId) {
      this.logger.log(
        `Cliente ${client.name} (${clientId}) não possui metaAdAccountId configurado.`,
      );
      return { skipped: true, reason: 'no_meta_ad_account_id' };
    }

    // Janela rolante dos últimos 3 dias
    const today = new Date();
    const threeDaysAgo = new Date();
    threeDaysAgo.setDate(today.getDate() - 3);

    const since = threeDaysAgo.toISOString().split('T')[0];
    const until = today.toISOString().split('T')[0];

    const startedAt = new Date();

    try {
      const insights = await this.metaAdsService.fetchDailyInsights(
        client.metaAdAccountId,
        since,
        until,
      );

      let upsertedCount = 0;

      for (const row of insights) {
        const adsetId = row.adsetId || '';
        const adId = row.adId || '';

        await this.prisma.adInsightsDaily.upsert({
          where: {
            unique_ad_insight_daily: {
              clientId: client.id,
              level: row.level,
              campaignId: row.campaignId,
              adsetId,
              adId,
              date: row.date,
            },
          },
          create: {
            clientId: client.id,
            date: row.date,
            level: row.level,
            campaignId: row.campaignId,
            campaignName: row.campaignName,
            adsetId: row.adsetId,
            adsetName: row.adsetName,
            adId: row.adId,
            adName: row.adName,
            status: row.status,
            spendCents: row.spendCents,
            reach: row.reach,
            impressions: row.impressions,
            frequency: row.frequency,
            clicksAll: row.clicksAll,
            linkClicks: row.linkClicks,
            ctr: row.ctr,
            cpcCents: row.cpcCents,
            costPerLinkClickCents: row.costPerLinkClickCents,
            engagement: row.engagement,
            budgetCents: row.budgetCents,
            startDate: row.startDate,
            messagingConversationsStarted: row.messagingConversationsStarted,
            costPerMessagingConversationCents: row.costPerMessagingConversationCents,
            purchases: row.purchases,
            purchaseValueCents: row.purchaseValueCents,
            videoPlays3s: row.videoPlays3s,
            videoPlays15s: row.videoPlays15s,
            raw: row.raw,
          },
          update: {
            campaignName: row.campaignName,
            adsetName: row.adsetName,
            adName: row.adName,
            status: row.status,
            spendCents: row.spendCents,
            reach: row.reach,
            impressions: row.impressions,
            frequency: row.frequency,
            clicksAll: row.clicksAll,
            linkClicks: row.linkClicks,
            ctr: row.ctr,
            cpcCents: row.cpcCents,
            costPerLinkClickCents: row.costPerLinkClickCents,
            engagement: row.engagement,
            budgetCents: row.budgetCents,
            startDate: row.startDate,
            messagingConversationsStarted: row.messagingConversationsStarted,
            costPerMessagingConversationCents: row.costPerMessagingConversationCents,
            purchases: row.purchases,
            purchaseValueCents: row.purchaseValueCents,
            videoPlays3s: row.videoPlays3s,
            videoPlays15s: row.videoPlays15s,
            raw: row.raw,
            syncedAt: new Date(),
          },
        });

        upsertedCount++;
      }

      await this.prisma.syncRun.create({
        data: {
          clientId: client.id,
          jobType: SyncJobType.META_INSIGHTS_SYNC,
          status: SyncStatus.SUCCESS,
          startedAt,
          finishedAt: new Date(),
          itemsProcessed: upsertedCount,
        },
      });

      this.logger.log(
        `Sync Meta Ads finalizado para cliente ${client.name}. Total de ${upsertedCount} métricas inseridas/atualizadas.`,
      );

      return { success: true, itemsProcessed: upsertedCount };
    } catch (error) {
      const errorMessage =
        error instanceof MetaAuthException
          ? `Alerta OAuth Meta: ${error.message}`
          : `Erro de sincronização Meta: ${error.message}`;

      this.logger.error(errorMessage);

      await this.prisma.syncRun.create({
        data: {
          clientId: client.id,
          jobType: SyncJobType.META_INSIGHTS_SYNC,
          status: SyncStatus.ERROR,
          startedAt,
          finishedAt: new Date(),
          errorMessage,
        },
      });

      throw error;
    }
  }
}
