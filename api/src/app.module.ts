import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { HealthModule } from './health/health.module';
import { DatabaseModule } from './database/database.module';
import { CommonModule } from './common/common.module';
import { AuthModule } from './auth/auth.module';
import { GoogleModule } from './google/google.module';
import { ClientsModule } from './clients/clients.module';
import { QueueModule } from './common/queue/queue.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { MetaModule } from './meta/meta.module';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { TenantGuard } from './common/guards/tenant.guard';

@Module({
  imports: [
    HealthModule,
    DatabaseModule,
    CommonModule,
    AuthModule,
    GoogleModule,
    ClientsModule,
    QueueModule,
    WebhooksModule,
    MetaModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: TenantGuard,
    },
  ],
})
export class AppModule {}
