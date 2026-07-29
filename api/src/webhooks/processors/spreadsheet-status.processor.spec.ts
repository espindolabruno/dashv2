import { Test, TestingModule } from '@nestjs/testing';
import { SpreadsheetStatusProcessor } from './spreadsheet-status.processor';
import { PrismaService } from '../../database/prisma.service';
import { PhoneNormalizerService } from '../services/phone-normalizer.service';
import { StatusMapperService } from '../services/status-mapper.service';
import { Job } from 'bullmq';
import { LeadStatus, StatusSource } from '@prisma/client';

describe('SpreadsheetStatusProcessor', () => {
  let processor: SpreadsheetStatusProcessor;
  let prisma: jest.Mocked<any>;

  beforeEach(async () => {
    prisma = {
      client: {
        findMany: jest.fn(),
      },
      leadStatusHistory: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      lead: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      syncRun: {
        create: jest.fn(),
      },
      $transaction: jest.fn((callback) => callback(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SpreadsheetStatusProcessor,
        PhoneNormalizerService,
        StatusMapperService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    processor = module.get<SpreadsheetStatusProcessor>(SpreadsheetStatusProcessor);
  });

  it('deve atualizar status de lead existente a partir do webhook de planilha', async () => {
    prisma.client.findMany.mockResolvedValue([
      { id: 'client-uuid-1', name: 'Graomestre', integrationSlug: 'graomestre', active: true },
    ]);
    prisma.leadStatusHistory.findUnique.mockResolvedValue(null);
    prisma.lead.findUnique.mockResolvedValue({
      id: 'lead-uuid-1',
      clientId: 'client-uuid-1',
      phoneE164: '+5511953422698',
      status: LeadStatus.EM_ANALISE,
      ctwaClid: null,
    });

    const mockJob = {
      id: 'job-2',
      data: {
        slug: 'graomestre',
        body: {
          evento: 'Lead',
          event_id: '5511953422698_1711478400000',
          telefone: '5511953422698',
          campanha: 'BE - [LEADS] [WHATSAPP]',
        },
      },
    } as unknown as Job;

    const result = await processor.process(mockJob);

    expect(result).toEqual({
      success: true,
      leadId: 'lead-uuid-1',
      toStatus: LeadStatus.LEAD,
    });
    expect(prisma.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'lead-uuid-1' },
        data: expect.objectContaining({
          status: LeadStatus.LEAD,
          statusSource: StatusSource.SPREADSHEET,
        }),
      }),
    );
    expect(prisma.leadStatusHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          leadId: 'lead-uuid-1',
          toStatus: LeadStatus.LEAD,
          externalEventId: '5511953422698_1711478400000',
        }),
      }),
    );
  });

  it('deve logar divergência e não criar lead se telefone não existir na planilha', async () => {
    prisma.client.findMany.mockResolvedValue([
      { id: 'client-uuid-1', name: 'Graomestre', integrationSlug: 'graomestre', active: true },
    ]);
    prisma.leadStatusHistory.findUnique.mockResolvedValue(null);
    prisma.lead.findUnique.mockResolvedValue(null); // Lead não existe

    const mockJob = {
      id: 'job-3',
      data: {
        slug: 'graomestre',
        body: {
          evento: 'Lead',
          event_id: '5511999999999_1711478400000',
          telefone: '5511999999999',
        },
      },
    } as unknown as Job;

    const result = await processor.process(mockJob);

    expect(result).toEqual({ skipped: true, reason: 'lead_not_found' });
    expect(prisma.syncRun.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          clientId: 'client-uuid-1',
          errorMessage: expect.stringContaining('não cadastrado'),
        }),
      }),
    );
  });
});
