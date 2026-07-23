---
name: evolution-webhook-parsing
description: Regras de parsing do webhook Evolution API/WhatsApp encaminhado pelo n8n — cascata de resolução de telefone (@lid), captura de atribuição de anúncio (referral/ctwa_clid), upsert de lead. Usar em qualquer tarefa que toque /webhooks/evolution, whatsapp-inbound.processor, ou resolução de client via instance.
---

# Evolution Webhook Parsing

Fonte de verdade: [`docs/03-integracao-whatsapp-evolution.md`](../../docs/03-integracao-whatsapp-evolution.md).

## Bloqueio antes de começar

⚠️ **Ponto de validação bloqueante para a Fase 2:** confirmar no workflow real do n8n (`n8n.connectagromkt.com.br`) qual é o payload exato entregue a `POST /webhooks/evolution` — pode ser o payload bruto da Evolution API ou reformatado por nodes do n8n. Não implementar o parser final contra o payload de referência do `implementation_plan.md` sem essa confirmação — o exemplo é uma referência, não uma garantia.

## Fluxo obrigatório

1. Controller valida o segredo dedicado (`EVOLUTION_WEBHOOK_SECRET`), **enfileira o payload bruto** na fila `whatsapp-inbound` e responde `200` imediatamente. Processamento síncrono no controller é proibido (Artigo 7 da constituição) — sem exceção, mesmo para "só validar rapidinho".
2. Worker `whatsapp-inbound.processor` executa, nesta ordem:

### a. Identificação do cliente
`data.instance` → `clients.integration_slug` → `client_id`.

### b. Resolução de telefone — cascata obrigatória, do mais barato ao mais custoso

1. `remoteJid` termina em `@s.whatsapp.net` → extrai telefone direto, normaliza E.164.
2. `remoteJid` termina em `@lid` → usa `remoteJidAlt` se já estiver em `@s.whatsapp.net` (fallback barato, sem chamada extra).
3. `remoteJidAlt` também não resolve → chama endpoint de resolução de contato da Evolution API (⚠️ endpoint exato ainda não confirmado na versão hospedada — validar antes de implementar este estágio).
4. Tudo falha → grava o lead com `wa_lid` preenchido e `phone_e164 = null`, warning em `sync_runs` (`job_type = evolution_lid_resolve`), edição manual posterior no CRM.

**Nunca pular um estágio da cascata para simplificar** — o bug `@lid` é conhecido mas intermitente; a cascata é a defesa, não uma formalidade.

### c. Captura de atribuição (referral)
Extrai de `contextInfo.externalAdReply`: `title`, `sourceUrl`, `sourceApp`, `sourceId` (id do anúncio → `leads.source_ad_id`), `ctwaClid`. Tratar como **opcional** — mensagem orgânica sem origem de anúncio não tem esses campos, e isso não é um erro.

### d. Upsert do lead
Chave: `(client_id, phone_e164)`.
- Não existe → cria com `status = em_analise`, `first_contact_at = now()`.
- Existe → atualiza `last_contact_at`; se ainda não tinha atribuição de anúncio, mescla os dados de referral desta mensagem (não sobrescreve atribuição já existente).

### e. Auditoria
Grava em `lead_messages` (payload bruto + `has_referral`) e em `lead_status_history` quando o status muda.

## Regra de teste

Testar disparando **webhooks reais** (via n8n ou com o payload de referência documentado) — nunca com payload inventado à mão sem correspondência ao formato real (Artigo 3 da constituição). Se o formato real divergir do documentado aqui, **parar e atualizar `docs/03-integracao-whatsapp-evolution.md` primeiro** — só então continuar a implementação (Artigo 2).

## Riscos conhecidos a não ignorar

- Payload exato do n8n ainda não confirmado (ver bloqueio acima).
- Bug `@lid` pode aparecer em contas/versões que não reproduziram no exemplo de referência — manter a cascata completa sempre, não só quando "parecer necessário".
- `ctwa_clid`/atribuição não vem em 100% das mensagens — schema trata como opcional, nunca obrigatório.
