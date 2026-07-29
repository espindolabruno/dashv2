import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../database/prisma.service';
import { PhoneNormalizerService } from '../services/phone-normalizer.service';
import {
  LeadStatus,
  MessageDirection,
  StatusSource,
  SyncJobType,
  SyncStatus,
} from '@prisma/client';

export const QUEUE_WHATSAPP_INBOUND = 'whatsapp-inbound';

@Processor(QUEUE_WHATSAPP_INBOUND)
@Injectable()
export class WhatsAppInboundProcessor extends WorkerHost {
  private readonly logger = new Logger(WhatsAppInboundProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly phoneNormalizer: PhoneNormalizerService,
  ) {
    super();
  }

  async process(job: Job<any>): Promise<any> {
    const payload = job.data;
    this.logger.log(`Processando mensagem WhatsApp webhook job ${job.id}`);

    // Extração flexível para suportar o envelope Axios do n8n ou payload direto
    const body = payload?.body || payload;
    const data = body?.data || body;
    const rawInstance = body?.instance || data?.instance || payload?.instance;

    if (!rawInstance) {
      this.logger.warn(`Webhook ignorado: campo instance ausente.`);
      return { skipped: true, reason: 'missing_instance' };
    }

    // Identificação do cliente por integrationSlug (com normalização slugify)
    const normalizedSlug = rawInstance
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]/g, '');

    const clients = await this.prisma.client.findMany({ where: { active: true } });
    const client = clients.find((c) => {
      const clientSlug = c.integrationSlug
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9_-]/g, '');
      return clientSlug === normalizedSlug || c.integrationSlug.trim() === rawInstance.trim();
    });

    if (!client) {
      this.logger.warn(`Cliente não encontrado para a instância: "${rawInstance}"`);
      await this.prisma.syncRun.create({
        data: {
          clientId: clients[0]?.id || undefined,
          jobType: SyncJobType.WEBHOOK_INGEST_ERROR,
          status: SyncStatus.ERROR,
          errorMessage: `Cliente não encontrado para a instância Evolution: ${rawInstance}`,
        },
      });
      return { skipped: true, reason: 'client_not_found' };
    }

    // Resolução de Telefone / LID via PhoneNormalizerService
    const key = data?.key || {};
    const { phoneE164, waLid } = this.phoneNormalizer.resolvePhoneFromKey(key);

    if (!phoneE164 && waLid) {
      this.logger.warn(
        `Lead recebido apenas com waLid (${waLid}) sem telefone E.164. Registrando warning.`,
      );
      await this.prisma.syncRun.create({
        data: {
          clientId: client.id,
          jobType: SyncJobType.EVOLUTION_LID_RESOLVE,
          status: SyncStatus.ERROR,
          errorMessage: `Não foi possível resolver telefone E.164 para o LID ${waLid} na instância ${rawInstance}`,
        },
      });
    }

    if (!phoneE164 && !waLid) {
      this.logger.warn(`Mensagem sem remoteJid nem LID válido. Ignorando.`);
      return { skipped: true, reason: 'invalid_remote_jid' };
    }

    // Extração de Atribuição (Referral)
    const contextInfo = data?.contextInfo || {};
    const externalAdReply = contextInfo?.externalAdReply || {};
    const hasReferral = Boolean(
      contextInfo?.conversionSource ||
      contextInfo?.entryPointConversionSource ||
      externalAdReply?.sourceId ||
      externalAdReply?.ctwaClid,
    );

    const ctwaClid = externalAdReply?.ctwaClid || contextInfo?.ctwaClid || null;
    const sourceAdId = externalAdReply?.sourceId || null;
    const sourceHeadline = externalAdReply?.title || null;
    const sourceUrl = externalAdReply?.sourceUrl || null;
    const sourceApp =
      externalAdReply?.sourceApp ||
      contextInfo?.entryPointConversionApp ||
      contextInfo?.conversionSource ||
      null;
    const pushName = data?.pushName || null;

    // Upsert do Lead (Artigo 6 - isolado por clientId)
    let lead = phoneE164
      ? await this.prisma.lead.findUnique({
          where: {
            clientId_phoneE164: {
              clientId: client.id,
              phoneE164,
            },
          },
        })
      : waLid
        ? await this.prisma.lead.findFirst({
            where: {
              clientId: client.id,
              waLid,
            },
          })
        : null;

    if (lead) {
      // Lead existente: atualiza lastContactAt e completa referral se ainda não existia
      lead = await this.prisma.lead.update({
        where: { id: lead.id },
        data: {
          lastContactAt: new Date(),
          name: lead.name || pushName,
          ctwaClid: lead.ctwaClid || ctwaClid,
          sourceAdId: lead.sourceAdId || sourceAdId,
          sourceHeadline: lead.sourceHeadline || sourceHeadline,
          sourceUrl: lead.sourceUrl || sourceUrl,
          sourceApp: lead.sourceApp || sourceApp,
          rawReferral: (lead.rawReferral as object) || (hasReferral ? contextInfo : undefined),
        },
      });
    } else {
      // Novo Lead: cria no status EM_ANALISE
      lead = await this.prisma.lead.create({
        data: {
          clientId: client.id,
          phoneE164,
          waLid,
          name: pushName,
          status: LeadStatus.EM_ANALISE,
          statusSource: StatusSource.SYSTEM,
          firstContactAt: new Date(),
          lastContactAt: new Date(),
          ctwaClid,
          sourceAdId,
          sourceHeadline,
          sourceUrl,
          sourceApp,
          rawReferral: hasReferral ? contextInfo : undefined,
          statusHistory: {
            create: {
              toStatus: LeadStatus.EM_ANALISE,
              source: StatusSource.SYSTEM,
              note: 'Criado automaticamente via webhook WhatsApp (Evolution API)',
            },
          },
        },
      });
      this.logger.log(`Novo lead ${lead.id} criado para cliente ${client.id}`);
    }

    // Registra mensagem recebida em lead_messages
    const waMessageId = key?.id || (job?.id ? job.id.toString() : Date.now().toString());
    await this.prisma.leadMessage.create({
      data: {
        leadId: lead.id,
        waMessageId,
        direction: MessageDirection.IN,
        hasReferral,
        rawPayload: payload,
        receivedAt: new Date(),
      },
    });

    return { success: true, leadId: lead.id };
  }
}
