import { StatusMapperService } from './status-mapper.service';
import { LeadStatus } from '@prisma/client';

describe('StatusMapperService', () => {
  let service: StatusMapperService;

  beforeEach(() => {
    service = new StatusMapperService();
  });

  it('deve mapear rótulos em português insensível a maiúsculas/acentos', () => {
    expect(service.mapSpreadsheetStatus('Lead')).toBe(LeadStatus.LEAD);
    expect(service.mapSpreadsheetStatus('Cliente em Potencial')).toBe(
      LeadStatus.CLIENTE_EM_POTENCIAL,
    );
    expect(service.mapSpreadsheetStatus('Em Negociação')).toBe(LeadStatus.EM_NEGOCIACAO);
    expect(service.mapSpreadsheetStatus('Proposta Enviada')).toBe(LeadStatus.PROPOSTA_ENVIADA);
    expect(service.mapSpreadsheetStatus('Convertido')).toBe(LeadStatus.CONVERTIDO);
    expect(service.mapSpreadsheetStatus('Venda')).toBe(LeadStatus.CONVERTIDO);
    expect(service.mapSpreadsheetStatus('Perdido')).toBe(LeadStatus.PERDIDO);
    expect(service.mapSpreadsheetStatus('Não Respondeu')).toBe(LeadStatus.NAO_RESPONDEU);
  });

  it('deve retornar null para valores não mapeados ou vazios', () => {
    expect(service.mapSpreadsheetStatus(null)).toBeNull();
    expect(service.mapSpreadsheetStatus('')).toBeNull();
    expect(service.mapSpreadsheetStatus('Inexistente')).toBeNull();
  });
});
