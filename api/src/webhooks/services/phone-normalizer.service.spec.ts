import { PhoneNormalizerService } from './phone-normalizer.service';

describe('PhoneNormalizerService', () => {
  let service: PhoneNormalizerService;

  beforeEach(() => {
    service = new PhoneNormalizerService();
  });

  describe('normalizeE164', () => {
    it('deve normalizar telefones brasileiros com DDD sem DDI', () => {
      expect(service.normalizeE164('8197081639')).toBe('+558197081639');
      expect(service.normalizeE164('(81) 97081-639')).toBe('+558197081639');
    });

    it('deve preservar telefones completos com DDI 55', () => {
      expect(service.normalizeE164('558197081639')).toBe('+558197081639');
      expect(service.normalizeE164('+55 81 97081-639')).toBe('+558197081639');
    });

    it('deve retornar null para números inválidos', () => {
      expect(service.normalizeE164(null)).toBeNull();
      expect(service.normalizeE164('123')).toBeNull();
    });
  });

  describe('resolvePhoneFromKey', () => {
    it('deve extrair e normalizar telefone quando remoteJid termina com @s.whatsapp.net', () => {
      const res = service.resolvePhoneFromKey({
        remoteJid: '558197081639@s.whatsapp.net',
      });
      expect(res.phoneE164).toBe('+558197081639');
      expect(res.waLid).toBeNull();
    });

    it('deve usar remoteJidAlt como fallback se remoteJid for @lid', () => {
      const res = service.resolvePhoneFromKey({
        remoteJid: '123456789@lid',
        remoteJidAlt: '558197081639@s.whatsapp.net',
      });
      expect(res.phoneE164).toBe('+558197081639');
      expect(res.waLid).toBe('123456789@lid');
    });

    it('deve retornar phoneE164 null e waLid preenchido se nem remoteJid nem remoteJidAlt puderem ser resolvidos', () => {
      const res = service.resolvePhoneFromKey({
        remoteJid: '123456789@lid',
        remoteJidAlt: null,
      });
      expect(res.phoneE164).toBeNull();
      expect(res.waLid).toBe('123456789@lid');
    });
  });
});
