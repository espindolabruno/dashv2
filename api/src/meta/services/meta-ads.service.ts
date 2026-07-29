import { Injectable, Logger } from '@nestjs/common';
import { InsightLevel } from '@prisma/client';

export interface MetaDailyInsightRow {
  date: Date;
  level: InsightLevel;
  campaignId: string;
  campaignName: string;
  adsetId?: string | null;
  adsetName?: string | null;
  adId?: string | null;
  adName?: string | null;
  status: string;
  spendCents: bigint;
  reach: number;
  impressions: number;
  frequency?: number | null;
  clicksAll: number;
  linkClicks: number;
  ctr?: number | null;
  cpcCents: bigint;
  costPerLinkClickCents: bigint;
  engagement?: number | null;
  budgetCents?: bigint | null;
  startDate?: Date | null;
  messagingConversationsStarted: number;
  costPerMessagingConversationCents: bigint;
  purchases?: number | null;
  purchaseValueCents?: bigint | null;
  videoPlays3s?: number | null;
  videoPlays15s?: number | null;
  raw: any;
}

export class MetaAuthException extends Error {
  constructor(
    message: string,
    public readonly code?: number,
  ) {
    super(message);
    this.name = 'MetaAuthException';
  }
}

@Injectable()
export class MetaAdsService {
  private readonly logger = new Logger(MetaAdsService.name);

  /**
   * Extrai valor de um action_type específico de uma lista de ações da Graph API.
   */
  extractActionValue(actions: any[], targetTypes: string[]): number {
    if (!Array.isArray(actions)) return 0;
    const match = actions.find((a) => targetTypes.includes(a.action_type));
    return match ? Number(match.value) || 0 : 0;
  }

  /**
   * Converte float em reais para centavos BigInt.
   */
  toCents(val: number | string | undefined | null): bigint {
    if (val === undefined || val === null || val === '') return BigInt(0);
    const num = Number(val);
    if (isNaN(num)) return BigInt(0);
    return BigInt(Math.round(num * 100));
  }

  /**
   * Transforma payload bruto da Graph API em registros estruturados de MetaDailyInsightRow.
   */
  parseInsightRow(rawRow: any, level: InsightLevel): MetaDailyInsightRow {
    const actions = rawRow.actions || [];
    const actionValues = rawRow.action_values || [];

    // Conversas Iniciadas (onsite_conversion.messaging_conversation_started_7d etc)
    const messagingConversationsStarted = this.extractActionValue(actions, [
      'onsite_conversion.messaging_conversation_started_7d',
      'messaging_conversation_started_7d',
      'onsite_conversion.messaging_user_depth_2_7d',
    ]);

    // Compras Pixel (omni_purchase / purchase)
    const purchases = this.extractActionValue(actions, [
      'omni_purchase',
      'purchase',
      'onsite_conversion.purchase',
    ]);

    const purchaseValueNum = this.extractActionValue(actionValues, [
      'omni_purchase',
      'purchase',
      'onsite_conversion.purchase',
    ]);
    const purchaseValueCents = this.toCents(purchaseValueNum);

    // Engajamento
    const engagement = this.extractActionValue(actions, [
      'post_engagement',
      'page_engagement',
      'engagement',
    ]);

    // Vídeo
    const videoPlays3s = this.extractActionValue(actions, ['video_play_actions', 'video_play']);
    const videoPlays15s = this.extractActionValue(actions, [
      'video_p25_watched_actions',
      'video_p15_watched_actions',
    ]);

    const spendCents = this.toCents(rawRow.spend);
    const costPerMessagingConversationCents =
      messagingConversationsStarted > 0
        ? BigInt(Math.round(Number(spendCents) / messagingConversationsStarted))
        : BigInt(0);

    const dateStr = rawRow.date_start || rawRow.date_stop || new Date().toISOString().split('T')[0];
    const date = new Date(`${dateStr}T00:00:00.000Z`);

    const budgetVal = rawRow.daily_budget || rawRow.lifetime_budget;

    return {
      date,
      level,
      campaignId: rawRow.campaign_id || 'unknown_campaign',
      campaignName: rawRow.campaign_name || 'Campanha Sem Nome',
      adsetId: level === InsightLevel.CAMPAIGN ? null : rawRow.adset_id || null,
      adsetName: level === InsightLevel.CAMPAIGN ? null : rawRow.adset_name || null,
      adId: level === InsightLevel.AD ? rawRow.ad_id || null : null,
      adName: level === InsightLevel.AD ? rawRow.ad_name || null : null,
      status: rawRow.status || 'ACTIVE',
      spendCents,
      reach: Number(rawRow.reach) || 0,
      impressions: Number(rawRow.impressions) || 0,
      frequency: rawRow.frequency ? Number(rawRow.frequency) : null,
      clicksAll: Number(rawRow.clicks) || 0,
      linkClicks: Number(rawRow.inline_link_clicks) || Number(rawRow.clicks) || 0,
      ctr: rawRow.ctr ? Number(rawRow.ctr) : null,
      cpcCents: this.toCents(rawRow.cpc),
      costPerLinkClickCents: this.toCents(rawRow.cost_per_inline_link_click || rawRow.cpc),
      engagement,
      budgetCents: budgetVal ? this.toCents(budgetVal) : null,
      startDate: rawRow.start_time ? new Date(rawRow.start_time) : null,
      messagingConversationsStarted,
      costPerMessagingConversationCents,
      purchases,
      purchaseValueCents,
      videoPlays3s,
      videoPlays15s,
      raw: rawRow,
    };
  }

  /**
   * Consome os dados de insights da Meta Graph API para a conta especificada.
   * Se o ambiente possuir META_ACCESS_TOKEN configurado, realiza chamada HTTP real via fetch.
   */
  async fetchDailyInsights(
    adAccountId: string,
    since: string,
    until: string,
    accessToken?: string,
  ): Promise<MetaDailyInsightRow[]> {
    const token = accessToken || process.env.META_ACCESS_TOKEN;
    const cleanAccount = adAccountId.replace(/^act_/, '');

    if (!token) {
      this.logger.warn(`META_ACCESS_TOKEN ausente. Ignorando sincronização com Meta Ads.`);
      return [];
    }

    const levels: { apiLevel: string; enumLevel: InsightLevel }[] = [
      { apiLevel: 'campaign', enumLevel: InsightLevel.CAMPAIGN },
      { apiLevel: 'adset', enumLevel: InsightLevel.ADSET },
      { apiLevel: 'ad', enumLevel: InsightLevel.AD },
    ];

    const results: MetaDailyInsightRow[] = [];

    const fields = [
      'account_id',
      'campaign_id',
      'campaign_name',
      'adset_id',
      'adset_name',
      'ad_id',
      'ad_name',
      'spend',
      'reach',
      'impressions',
      'frequency',
      'clicks',
      'inline_link_clicks',
      'ctr',
      'cpc',
      'cost_per_inline_link_click',
      'actions',
      'action_values',
      'cost_per_action_type',
      'daily_budget',
      'lifetime_budget',
      'start_time',
      'date_start',
      'date_stop',
    ].join(',');

    for (const { apiLevel, enumLevel } of levels) {
      const url = new URL(`https://graph.facebook.com/v20.0/act_${cleanAccount}/insights`);
      url.searchParams.append('access_token', token);
      url.searchParams.append('level', apiLevel);
      url.searchParams.append('time_range', JSON.stringify({ since, until }));
      url.searchParams.append('time_increment', '1');
      url.searchParams.append('fields', fields);
      url.searchParams.append('limit', '500');

      try {
        const response = await fetch(url.toString());

        // Verificação de Rate Limit no header X-Business-Use-Case-Usage
        const usageHeader = response.headers.get('x-business-use-case-usage');
        if (usageHeader) {
          this.logger.debug(`Meta API Rate Limit Header: ${usageHeader}`);
        }

        const data = await response.json();

        if (data.error) {
          const errCode = data.error.code;
          if (errCode === 190 || errCode === 102) {
            throw new MetaAuthException(
              `OAuth Token da Meta expirado ou inválido (Código ${errCode}): ${data.error.message}`,
              errCode,
            );
          }
          this.logger.error(`Erro da Graph API Meta: ${JSON.stringify(data.error)}`);
          continue;
        }

        if (Array.isArray(data.data)) {
          for (const row of data.data) {
            results.push(this.parseInsightRow(row, enumLevel));
          }
        }
      } catch (err) {
        if (err instanceof MetaAuthException) {
          throw err;
        }
        this.logger.error(
          `Falha ao conectar com Graph API Meta para conta act_${cleanAccount}: ${err.message}`,
        );
      }
    }

    return results;
  }
}
