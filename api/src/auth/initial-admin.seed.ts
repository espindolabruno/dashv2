import { Injectable, OnApplicationBootstrap, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import * as bcrypt from 'bcrypt';
import { UserRole } from '@prisma/client';

@Injectable()
export class InitialAdminSeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(InitialAdminSeedService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap() {
    try {
      const adminCount = await this.prisma.user.count({
        where: { role: UserRole.ADMIN },
      });

      if (adminCount === 0) {
        const email = process.env.INITIAL_ADMIN_EMAIL ?? 'admin@agencia.com';
        const password = process.env.INITIAL_ADMIN_PASSWORD ?? 'SenhaSegura123';
        const name = process.env.INITIAL_ADMIN_NAME ?? 'Administrador';

        const passwordHash = await bcrypt.hash(password, 10);

        const admin = await this.prisma.user.upsert({
          where: { email },
          update: {},
          create: {
            email,
            passwordHash,
            name,
            role: UserRole.ADMIN,
          },
        });

        this.logger.log(`[Seed] Initial Admin user created: ${admin.email}`);
      } else {
        this.logger.log(`[Seed] Admin user already exists. Skipping initial admin seed.`);
      }
    } catch (error) {
      this.logger.error(`[Seed Error] Failed to run initial admin seed: ${error.message}`);
    }
  }
}
