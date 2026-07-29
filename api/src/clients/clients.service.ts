import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { GoogleDriveService } from '../google/google-drive.service';
import { SyncJobType, SyncStatus } from '@prisma/client';

@Injectable()
export class ClientsService {
  private readonly logger = new Logger(ClientsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly driveService: GoogleDriveService,
  ) {}

  async findAll() {
    return this.prisma.client.findMany({
      where: { active: true },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string) {
    const client = await this.prisma.client.findUnique({
      where: { id },
    });

    if (!client) {
      throw new NotFoundException(`Cliente com ID '${id}' não encontrado.`);
    }

    return client;
  }

  /**
   * Job / Method `drive_folder_sync`
   * Scans subfolders of FOLDER_ID in Google Drive and upserts records into `clients`.
   */
  async syncClientsFromDrive() {
    const startedAt = new Date();
    this.logger.log('[drive_folder_sync] Starting client sync from Google Drive...');

    const syncRun = await this.prisma.syncRun.create({
      data: {
        jobType: SyncJobType.DRIVE_FOLDER_SYNC,
        status: SyncStatus.RUNNING,
        startedAt,
      },
    });

    try {
      const folders = await this.driveService.listClientFolders();
      let processedCount = 0;

      for (const folder of folders) {
        await this.prisma.client.upsert({
          where: { driveFolderId: folder.id },
          update: {
            name: folder.name,
          },
          create: {
            name: folder.name,
            driveFolderId: folder.id,
            integrationSlug: folder.integrationSlug,
          },
        });
        processedCount++;
      }

      await this.prisma.syncRun.update({
        where: { id: syncRun.id },
        data: {
          status: SyncStatus.SUCCESS,
          finishedAt: new Date(),
          itemsProcessed: processedCount,
        },
      });

      this.logger.log(
        `[drive_folder_sync] Client sync completed. Processed ${processedCount} clients.`,
      );

      return {
        status: 'success',
        processedCount,
      };
    } catch (error) {
      this.logger.error(`[drive_folder_sync Error] ${error.message}`);

      await this.prisma.syncRun.update({
        where: { id: syncRun.id },
        data: {
          status: SyncStatus.ERROR,
          finishedAt: new Date(),
          errorMessage: error.message,
        },
      });

      throw error;
    }
  }
}
