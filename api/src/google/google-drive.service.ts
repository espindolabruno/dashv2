import { Injectable, Logger } from '@nestjs/common';
import { google, drive_v3 } from 'googleapis';

export interface DriveFolder {
  id: string;
  name: string;
  integrationSlug: string;
}

@Injectable()
export class GoogleDriveService {
  private readonly logger = new Logger(GoogleDriveService.name);
  private driveClient: drive_v3.Drive | null = null;

  constructor() {
    this.initDriveClient();
  }

  private initDriveClient() {
    const serviceAccountJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

    try {
      if (serviceAccountJson) {
        const credentials = JSON.parse(serviceAccountJson);
        const auth = new google.auth.GoogleAuth({
          credentials,
          scopes: ['https://www.googleapis.com/auth/drive.readonly'],
        });
        this.driveClient = google.drive({ version: 'v3', auth });
        this.logger.log('[GoogleDrive] Initialized using Service Account JSON.');
      } else if (clientId && clientSecret) {
        const auth = new google.auth.OAuth2(
          clientId,
          clientSecret,
          process.env.GOOGLE_REDIRECT_URI,
        );
        this.driveClient = google.drive({ version: 'v3', auth });
        this.logger.log('[GoogleDrive] Initialized using OAuth2 credentials.');
      } else {
        this.logger.warn(
          '[GoogleDrive] GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_CLIENT_ID not configured. Drive sync will run in dry/mock mode.',
        );
      }
    } catch (error) {
      this.logger.error(`[GoogleDrive Init Error] ${error.message}`);
    }
  }

  /**
   * List direct subfolders inside the root FOLDER_ID
   */
  async listClientFolders(folderId?: string): Promise<DriveFolder[]> {
    const rootFolderId = folderId ?? process.env.FOLDER_ID;

    if (!rootFolderId) {
      this.logger.warn('[GoogleDrive] FOLDER_ID is not configured in env.');
      return [];
    }

    if (!this.driveClient) {
      this.logger.warn(
        '[GoogleDrive] Drive API client not configured. Returning empty folder list.',
      );
      return [];
    }

    try {
      const response = await this.driveClient.files.list({
        q: `'${rootFolderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
        fields: 'files(id, name)',
        pageSize: 100,
      });

      const files = response.data.files ?? [];

      return files.map((file) => ({
        id: file.id!,
        name: file.name!,
        integrationSlug: this.slugify(file.name!),
      }));
    } catch (error) {
      this.logger.error(`[GoogleDrive List Error] ${error.message}`);
      throw error;
    }
  }

  /**
   * Helper to convert folder name to integration_slug (e.g. "Grão Mestre" -> "graomestre")
   */
  public slugify(text: string): string {
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  }
}
