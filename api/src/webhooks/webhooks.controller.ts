import { Controller, Post, Body, Param, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Public } from '../common/decorators/public.decorator';
import { WebhookSecretGuard } from './guards/webhook-secret.guard';
import { QUEUE_WHATSAPP_INBOUND } from './processors/whatsapp-inbound.processor';
import { QUEUE_SPREADSHEET_STATUS } from './processors/spreadsheet-status.processor';

@Controller('webhooks')
export class WebhooksController {
  constructor(
    @InjectQueue(QUEUE_WHATSAPP_INBOUND)
    private readonly whatsappQueue: Queue,
    @InjectQueue(QUEUE_SPREADSHEET_STATUS)
    private readonly spreadsheetQueue: Queue,
  ) {}

  /**
   * Endpoint público de ingestão do WhatsApp via Evolution API / n8n.
   * Conforme o Artigo 7 da Constituição: responde HTTP 200 imediatamente
   * e repassa o processamento para a fila BullMQ.
   */
  @Public()
  @UseGuards(WebhookSecretGuard)
  @Post('evolution')
  @HttpCode(HttpStatus.OK)
  async handleEvolutionWebhook(@Body() payload: any) {
    await this.whatsappQueue.add('process-evolution-webhook', payload, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
      removeOnComplete: true,
    });

    return {
      status: 'queued',
      message: 'Webhook WhatsApp recebido e enfileirado com sucesso',
    };
  }

  /**
   * Endpoint público de ingestão de eventos de planilha via n8n / Apps Script.
   * Identifica o cliente pelo parâmetro :slug da URL.
   * Responde HTTP 200 imediatamente (Artigo 7).
   */
  @Public()
  @UseGuards(WebhookSecretGuard)
  @Post('spreadsheet-status/:slug')
  @HttpCode(HttpStatus.OK)
  async handleSpreadsheetWebhook(@Param('slug') slug: string, @Body() payload: any) {
    await this.spreadsheetQueue.add(
      'process-spreadsheet-webhook',
      { slug, body: payload },
      {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: true,
      },
    );

    return {
      status: 'queued',
      message: 'Webhook de planilha recebido e enfileirado com sucesso',
    };
  }
}
