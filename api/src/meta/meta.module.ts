import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { MetaAdsService } from './services/meta-ads.service';
import { MetaSyncSchedulerService } from './services/meta-sync-scheduler.service';
import {
  MetaInsightsSyncProcessor,
  QUEUE_META_SYNC,
} from './processors/meta-insights-sync.processor';

@Module({
  imports: [BullModule.registerQueue({ name: QUEUE_META_SYNC })],
  providers: [MetaAdsService, MetaInsightsSyncProcessor, MetaSyncSchedulerService],
  exports: [MetaAdsService, MetaSyncSchedulerService],
})
export class MetaModule {}
