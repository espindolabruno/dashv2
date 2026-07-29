import { Injectable } from '@nestjs/common';
import { LeadStatus } from '@prisma/client';

@Injectable()
export class StatusMapperService {
  /**
   * Mapeia rótulos em português do evento de planilha para o enum canônico LeadStatus (Spec 04).
   */
  mapSpreadsheetStatus(evento: string | null | undefined): LeadStatus | null {
    if (!evento) return null;

    const normalized = evento
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    switch (normalized) {
      case 'lead':
        return LeadStatus.LEAD;
      case 'cliente em potencial':
      case 'potencial':
        return LeadStatus.CLIENTE_EM_POTENCIAL;
      case 'em negociacao':
      case 'negociacao':
        return LeadStatus.EM_NEGOCIACAO;
      case 'proposta enviada':
      case 'proposta':
        return LeadStatus.PROPOSTA_ENVIADA;
      case 'convertido':
      case 'venda':
      case 'ganho':
        return LeadStatus.CONVERTIDO;
      case 'perdido':
      case 'perda':
        return LeadStatus.PERDIDO;
      case 'nao respondeu':
      case 'sem resposta':
        return LeadStatus.NAO_RESPONDEU;
      case 'em analise':
      case 'analise':
        return LeadStatus.EM_ANALISE;
      default:
        return null;
    }
  }
}
