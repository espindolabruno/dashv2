import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { WebhooksController } from './webhooks.controller';
import { PhoneNormalizerService } from './services/phone-normalizer.service';
import { StatusMapperService } from './services/status-mapper.service';
import {
  WhatsAppInboundProcessor,
  QUEUE_WHATSAPP_INBOUND,
} from './processors/whatsapp-inbound.processor';
import {
  SpreadsheetStatusProcessor,
  QUEUE_SPREADSHEET_STATUS,
} from './processors/spreadsheet-status.processor';
import { WebhookSecretGuard } from './guards/webhook-secret.guard';

@Module({
  imports: [
    BullModule.registerQueue({ name: QUEUE_WHATSAPP_INBOUND }, { name: QUEUE_SPREADSHEET_STATUS }),
  ],
  controllers: [WebhooksController],
  providers: [
    PhoneNormalizerService,
    StatusMapperService,
    WhatsAppInboundProcessor,
    SpreadsheetStatusProcessor,
    WebhookSecretGuard,
  ],
  exports: [PhoneNormalizerService, StatusMapperService],
})
export class WebhooksModule {}
