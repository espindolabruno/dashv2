import { MetaAdsService, MetaAuthException } from './meta-ads.service';
import { InsightLevel } from '@prisma/client';

describe('MetaAdsService', () => {
  let service: MetaAdsService;

  beforeEach(() => {
    service = new MetaAdsService();
  });

  describe('parseInsightRow', () => {
    it('deve extrair métricas de spend, conversas iniciadas e compras pixel corretamente', () => {
      const rawRow = {
        campaign_id: 'CMP123',
        campaign_name: 'Campanha Graomestre Leads',
        spend: '150.50',
        reach: '12000',
        impressions: '18000',
        clicks: '450',
        inline_link_clicks: '300',
        cpc: '0.33',
        date_start: '2026-07-26',
        actions: [
          {
            action_type: 'onsite_conversion.messaging_conversation_started_7d',
            value: '42',
          },
          {
            action_type: 'omni_purchase',
            value: '5',
          },
          {
            action_type: 'post_engagement',
            value: '120',
          },
        ],
        action_values: [
          {
            action_type: 'omni_purchase',
            value: '2490.00',
          },
        ],
      };

      const result = service.parseInsightRow(rawRow, InsightLevel.CAMPAIGN);

      expect(result.campaignId).toBe('CMP123');
      expect(result.spendCents).toBe(BigInt(15050));
      expect(result.messagingConversationsStarted).toBe(42);
      expect(result.costPerMessagingConversationCents).toBe(BigInt(Math.round(15050 / 42)));
      expect(result.purchases).toBe(5);
      expect(result.purchaseValueCents).toBe(BigInt(249000));
      expect(result.engagement).toBe(120);
    });

    it('deve lidar com valores de actions ausentes graciosamente', () => {
      const rawRow = {
        campaign_id: 'CMP999',
        campaign_name: 'Campanha Vazia',
        spend: '0',
      };

      const result = service.parseInsightRow(rawRow, InsightLevel.CAMPAIGN);

      expect(result.messagingConversationsStarted).toBe(0);
      expect(result.costPerMessagingConversationCents).toBe(BigInt(0));
      expect(result.purchases).toBe(0);
      expect(result.purchaseValueCents).toBe(BigInt(0));
    });
  });

  describe('fetchDailyInsights', () => {
    it('deve retornar array vazio se META_ACCESS_TOKEN for nulo', async () => {
      delete process.env.META_ACCESS_TOKEN;
      const res = await service.fetchDailyInsights('123456789', '2026-07-23', '2026-07-26');
      expect(res).toEqual([]);
    });

    it('deve lançar MetaAuthException se Graph API retornar erro 190 (Token Expirado)', async () => {
      process.env.META_ACCESS_TOKEN = 'mock_expired_token';

      jest.spyOn(global, 'fetch').mockImplementationOnce(async () => {
        return {
          headers: new Headers(),
          json: async () => ({
            error: {
              code: 190,
              message: 'Error validating access token: Session has expired.',
            },
          }),
        } as unknown as Response;
      });

      await expect(
        service.fetchDailyInsights('123456789', '2026-07-23', '2026-07-26'),
      ).rejects.toThrow(MetaAuthException);
    });
  });
});
