import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../database/prisma.service';
import { PhoneNormalizerService } from '../services/phone-normalizer.service';
import { StatusMapperService } from '../services/status-mapper.service';
import { StatusSource, SyncJobType, SyncStatus } from '@prisma/client';

export const QUEUE_SPREADSHEET_STATUS = 'spreadsheet-status';

@Processor(QUEUE_SPREADSHEET_STATUS)
@Injectable()
export class SpreadsheetStatusProcessor extends WorkerHost {
  private readonly logger = new Logger(SpreadsheetStatusProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly phoneNormalizer: PhoneNormalizerService,
    private readonly statusMapper: StatusMapperService,
  ) {
    super();
  }

  async process(job: Job<any>): Promise<any> {
    const { slug, body } = job.data || {};
    this.logger.log(`Processando status de planilha para cliente slug "${slug}", job ${job?.id}`);

    if (!slug || !body) {
      this.logger.warn(`Job de planilha sem slug ou body.`);
      return { skipped: true, reason: 'invalid_job_data' };
    }

    // Identifica o cliente por integrationSlug (Artigo 6)
    const normalizedSlug = slug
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
      return clientSlug === normalizedSlug || c.integrationSlug.trim() === slug.trim();
    });

    if (!client) {
      this.logger.warn(`Cliente não encontrado para o slug de planilha: "${slug}"`);
      await this.prisma.syncRun.create({
        data: {
          jobType: SyncJobType.WEBHOOK_INGEST_ERROR,
          status: SyncStatus.ERROR,
          errorMessage: `Cliente não encontrado para webhook de planilha: ${slug}`,
        },
      });
      return { skipped: true, reason: 'client_not_found' };
    }

    // Normalização do Telefone
    const rawPhone = body.telefone || body.phone || body.phone_e164;
    const phoneE164 = this.phoneNormalizer.normalizeE164(rawPhone);

    if (!phoneE164) {
      this.logger.warn(`Telefone inválido recebido na planilha: "${rawPhone}"`);
      return { skipped: true, reason: 'invalid_phone' };
    }

    // Idempotência por externalEventId
    const externalEventId = body.event_id || `${phoneE164}_${body.timestamp || Date.now()}`;

    const existingHistory = await this.prisma.leadStatusHistory.findUnique({
      where: { externalEventId },
    });

    if (existingHistory) {
      this.logger.log(`Evento de planilha ${externalEventId} já processado anterior. Ignorando.`);
      return { skipped: true, reason: 'idempotent_duplicate' };
    }

    // Mapeamento de Status
    const toStatus = this.statusMapper.mapSpreadsheetStatus(body.evento || body.status);
    if (!toStatus) {
      this.logger.warn(`Status da planilha não reconhecido: "${body.evento || body.status}"`);
      return { skipped: true, reason: 'unknown_status' };
    }

    // Busca o lead (Artigo 6 - por clientId e phoneE164)
    const lead = await this.prisma.lead.findUnique({
      where: {
        clientId_phoneE164: {
          clientId: client.id,
          phoneE164,
        },
      },
    });

    // Spec 04: Planilha NÃO CRIA lead novo se o telefone não existe no banco
    if (!lead) {
      this.logger.warn(
        `Lead com telefone ${phoneE164} não encontrado no cliente ${client.name}. Log de divergência criado.`,
      );
      await this.prisma.syncRun.create({
        data: {
          clientId: client.id,
          jobType: SyncJobType.WEBHOOK_INGEST_ERROR,
          status: SyncStatus.ERROR,
          errorMessage: `Evento de planilha ${externalEventId} recebido para telefone não cadastrado: ${phoneE164}`,
        },
      });
      return { skipped: true, reason: 'lead_not_found' };
    }

    // Tratamento de valor financeiro se status = CONVERTIDO
    let valueCents: bigint | null = null;
    if (body.valor !== undefined && body.valor !== null && body.valor !== '') {
      const parsedVal = Number(body.valor);
      if (!isNaN(parsedVal)) {
        valueCents = BigInt(Math.round(parsedVal > 1000000 ? parsedVal : parsedVal * 100));
      }
    }

    // Atualização em transação (Lead + LeadStatusHistory)
    const ctwaClid = body.ctwa_clid || body.ctwaClid;
    const campanha = body.campanha || body.campaign_name;

    await this.prisma.$transaction(async (tx) => {
      await tx.lead.update({
        where: { id: lead.id },
        data: {
          status: toStatus,
          statusSource: StatusSource.SPREADSHEET,
          statusUpdatedAt: new Date(),
          conversionValueCents: valueCents ?? lead.conversionValueCents,
          ctwaClid: lead.ctwaClid || ctwaClid || undefined,
          sourceCampaignName: lead.sourceCampaignName || campanha || undefined,
        },
      });

      await tx.leadStatusHistory.create({
        data: {
          leadId: lead.id,
          fromStatus: lead.status,
          toStatus,
          source: StatusSource.SPREADSHEET,
          valueCents,
          externalEventId,
          note: campanha
            ? `Planilha - Campanha: ${campanha}`
            : 'Atualizado via webhook de planilha',
        },
      });
    });

    this.logger.log(
      `Lead ${lead.id} teve status atualizado de ${lead.status} -> ${toStatus} via planilha.`,
    );

    return { success: true, leadId: lead.id, toStatus };
  }
}
