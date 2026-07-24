import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { HealthModule } from './health/health.module';
import { DatabaseModule } from './database/database.module';
import { CommonModule } from './common/common.module';
import { AuthModule } from './auth/auth.module';
import { GoogleModule } from './google/google.module';
import { ClientsModule } from './clients/clients.module';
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
