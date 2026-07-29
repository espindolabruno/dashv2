import { Test, TestingModule } from '@nestjs/testing';
import { MetaInsightsSyncProcessor } from './meta-insights-sync.processor';
import { PrismaService } from '../../database/prisma.service';
import { MetaAdsService } from '../services/meta-ads.service';
import { Job } from 'bullmq';
import { InsightLevel, SyncJobType, SyncStatus } from '@prisma/client';

describe('MetaInsightsSyncProcessor', () => {
  let processor: MetaInsightsSyncProcessor;
  let prisma: jest.Mocked<any>;
  let metaAdsService: jest.Mocked<any>;

  beforeEach(async () => {
    prisma = {
      client: {
        findUnique: jest.fn(),
      },
      adInsightsDaily: {
        upsert: jest.fn(),
      },
      syncRun: {
        create: jest.fn(),
      },
    };

    metaAdsService = {
      fetchDailyInsights: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MetaInsightsSyncProcessor,
        { provide: PrismaService, useValue: prisma },
        { provide: MetaAdsService, useValue: metaAdsService },
      ],
    }).compile();

    processor = module.get<MetaInsightsSyncProcessor>(MetaInsightsSyncProcessor);
  });

  it('deve sincronizar insights do Meta Ads e gravar registros via upsert em ad_insights_daily', async () => {
    prisma.client.findUnique.mockResolvedValue({
      id: 'client-uuid-1',
      name: 'Graomestre',
      metaAdAccountId: '123456789',
      active: true,
    });

    const mockInsightRows = [
      {
        date: new Date('2026-07-26T00:00:00.000Z'),
        level: InsightLevel.CAMPAIGN,
        campaignId: 'CMP123',
        campaignName: 'Campanha Graomestre',
        adsetId: null,
        adId: null,
        status: 'ACTIVE',
        spendCents: BigInt(10000),
        reach: 5000,
        impressions: 8000,
        frequency: 1.6,
        clicksAll: 200,
        linkClicks: 150,
        ctr: 2.5,
        cpcCents: BigInt(50),
        costPerLinkClickCents: BigInt(66),
        messagingConversationsStarted: 20,
        costPerMessagingConversationCents: BigInt(500),
        purchases: 2,
        purchaseValueCents: BigInt(50000),
        raw: {},
      },
    ];

    metaAdsService.fetchDailyInsights.mockResolvedValue(mockInsightRows);

    const mockJob = {
      id: 'job-meta-1',
      data: { clientId: 'client-uuid-1' },
    } as unknown as Job<{ clientId: string }>;

    const result = await processor.process(mockJob);

    expect(result).toEqual({ success: true, itemsProcessed: 1 });
    expect(prisma.adInsightsDaily.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          unique_ad_insight_daily: expect.objectContaining({
            clientId: 'client-uuid-1',
            campaignId: 'CMP123',
          }),
        }),
      }),
    );
    expect(prisma.syncRun.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          clientId: 'client-uuid-1',
          jobType: SyncJobType.META_INSIGHTS_SYNC,
          status: SyncStatus.SUCCESS,
          itemsProcessed: 1,
        }),
      }),
    );
  });
});
