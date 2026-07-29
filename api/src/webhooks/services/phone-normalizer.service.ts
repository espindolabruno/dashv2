import { Injectable } from '@nestjs/common';

@Injectable()
export class PhoneNormalizerService {
  /**
   * Normaliza uma string de telefone para a notação E.164 (+55...).
   */
  normalizeE164(phone: string | null | undefined): string | null {
    if (!phone) return null;

    let digits = phone.replace(/\D/g, '');
    if (!digits) return null;

    // Se o número brasileiro não tiver DDI (55), adiciona 55 se tiver DDD de 2 dígitos + número (10 u 11 dígitos)
    if ((digits.length === 10 || digits.length === 11) && !digits.startsWith('55')) {
      digits = `55${digits}`;
    }

    if (digits.length < 11 || digits.length > 15) {
      return null;
    }

    return `+${digits}`;
  }

  /**
   * Cascata de resolução de telefone a partir de remoteJid / remoteJidAlt (Spec 03):
   * 1. Se remoteJid for @s.whatsapp.net -> extrai telefone e normaliza E.164.
   * 2. Se remoteJid for @lid -> tenta remoteJidAlt se for @s.whatsapp.net.
   * 3. Caso contrário -> retorna phoneE164 null e preserva waLid.
   */
  resolvePhoneFromKey(key: { remoteJid?: string | null; remoteJidAlt?: string | null }): {
    phoneE164: string | null;
    waLid: string | null;
  } {
    const remoteJid = key?.remoteJid || null;
    const remoteJidAlt = key?.remoteJidAlt || null;

    if (remoteJid && remoteJid.endsWith('@s.whatsapp.net')) {
      const phoneStr = remoteJid.split('@')[0];
      const normalized = this.normalizeE164(phoneStr);
      return { phoneE164: normalized, waLid: null };
    }

    if (remoteJid && remoteJid.endsWith('@lid')) {
      if (remoteJidAlt && remoteJidAlt.endsWith('@s.whatsapp.net')) {
        const phoneStr = remoteJidAlt.split('@')[0];
        const normalized = this.normalizeE164(phoneStr);
        return { phoneE164: normalized, waLid: remoteJid };
      }
      return { phoneE164: null, waLid: remoteJid };
    }

    // Fallback genérico para formatos sem sufixo explícito
    if (remoteJid) {
      const normalized = this.normalizeE164(remoteJid);
      return { phoneE164: normalized, waLid: normalized ? null : remoteJid };
    }

    return { phoneE164: null, waLid: null };
  }
}
