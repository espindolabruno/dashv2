import { Test, TestingModule } from '@nestjs/testing';
import { WhatsAppInboundProcessor } from './whatsapp-inbound.processor';
import { PrismaService } from '../../database/prisma.service';
import { PhoneNormalizerService } from '../services/phone-normalizer.service';
import { Job } from 'bullmq';
import { LeadStatus } from '@prisma/client';

describe('WhatsAppInboundProcessor', () => {
  let processor: WhatsAppInboundProcessor;
  let prisma: jest.Mocked<any>;

  beforeEach(async () => {
    prisma = {
      client: {
        findMany: jest.fn(),
      },
      lead: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
      },
      leadMessage: {
        create: jest.fn(),
      },
      syncRun: {
        create: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WhatsAppInboundProcessor,
        PhoneNormalizerService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    processor = module.get<WhatsAppInboundProcessor>(WhatsAppInboundProcessor);
  });

  it('deve processar webhook real da Evolution API e criar novo lead com atribuição ctwa_clid em status EM_ANALISE', async () => {
    prisma.client.findMany.mockResolvedValue([
      { id: 'client-uuid-1', name: 'Graomestre', integrationSlug: 'graomestre', active: true },
    ]);
    prisma.lead.findUnique.mockResolvedValue(null);
    prisma.lead.create.mockResolvedValue({
      id: 'lead-uuid-1',
      clientId: 'client-uuid-1',
      phoneE164: '+558197081639',
      status: LeadStatus.EM_ANALISE,
    });

    const mockPayload = {
      data: {
        key: {
          remoteJid: '558197081639@s.whatsapp.net',
          id: 'MSG12345',
        },
        pushName: 'IRMÃO NALDO! DEUS É FIEL',
        instance: 'Graomestre',
        contextInfo: {
          conversionSource: 'FB_Ads',
          entryPointConversionSource: 'ctwa_ad',
          entryPointConversionApp: 'instagram',
          externalAdReply: {
            ctwaClid: 'CTWA_CLID_TEST_123',
            sourceId: '52529499895939',
            title: 'Anúncio de Teste',
            sourceUrl: 'https://fb.me/ad',
            sourceApp: 'instagram',
          },
        },
      },
    };

    const mockJob = {
      id: 'job-1',
      data: mockPayload,
    } as unknown as Job;

    const result = await processor.process(mockJob);

    expect(result).toEqual({ success: true, leadId: 'lead-uuid-1' });
    expect(prisma.lead.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          clientId: 'client-uuid-1',
          phoneE164: '+558197081639',
          status: LeadStatus.EM_ANALISE,
          ctwaClid: 'CTWA_CLID_TEST_123',
          sourceAdId: '52529499895939',
        }),
      }),
    );
    expect(prisma.leadMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          leadId: 'lead-uuid-1',
          waMessageId: 'MSG12345',
          hasReferral: true,
        }),
      }),
    );
  });
});
