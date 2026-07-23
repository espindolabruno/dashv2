# 03 — Integração WhatsApp (Evolution API)

> Referenciado por: [implementation_plan.md](../implementation_plan.md) · Implementado na Fase 2 do [plano de desenvolvimento](./08-plano-de-desenvolvimento-harness.md).

## Objetivo

Ingerir mensagens do WhatsApp via Evolution API (self-hosted, baseada em Baileys) de forma resiliente, e capturar a atribuição de anúncio (referral) quando existir, para viabilizar a atribuição por lead descrita em [02](./02-integracao-meta-ads.md).

## Papel do n8n (decisão confirmada — documentar, não bloquear)

Hoje o webhook da Evolution API **não chega direto** no backend novo: ele passa por uma instância n8n existente (`n8n.connectagromkt.com.br`) antes de qualquer processamento. **Decisão do usuário: o n8n permanece como intermediário por enquanto.** Isso significa:

- O endpoint `POST /webhooks/evolution` do novo backend recebe o que o n8n encaminhar — **não necessariamente** o payload bruto da Evolution API. O formato exato que o n8n repassa (mesmo formato bruto, ou reformatado por nodes do workflow) precisa ser confirmado inspecionando o workflow real do n8n antes de finalizar o parser.
- Tratar isso como **candidato a simplificação futura**: eliminar o n8n desse fluxo específico (apontar a Evolution API direto para o novo backend) é uma otimização válida para revisitar depois que o sistema novo estiver estável — não fazer agora.

> ⚠️ **Ponto de validação (bloqueante para a Fase 2):** confirmar no workflow real do n8n qual é o payload exato entregue ao novo backend.

## Exemplo de payload de referência

O exemplo abaixo (disparo real, IDs/bytes sensíveis removidos) está documentado na íntegra na seção "Exemplos de Payload" do [implementation_plan.md](../implementation_plan.md#exemplos-de-payload-referência) — é o formato observado chegando na instância n8n a partir da Evolution API, para uma mensagem originada de um anúncio (Click-to-WhatsApp via Instagram Reels).

Campos relevantes confirmados nesse payload real:

- `data.key.remoteJid`: `"558197081639@s.whatsapp.net"` — formato de telefone **normal**, não `@lid`, neste exemplo.
- `data.key.addressingMode`: `"lid"` — sinaliza que o WhatsApp está operando em modo de endereçamento por LID para essa conversa, **mesmo que `remoteJid` já venha no formato de telefone**. Não confundir com o bug de `remoteJid` vindo como `xxxxx@lid` (ver abaixo).
- `data.key.remoteJidAlt`: presente e igual ao `remoteJid` neste exemplo — **usar como fallback barato**.
- `data.pushName`: presente (`"IRMÃO NALDO! DEUS É FIEL"`) — neste exemplo o bug de `pushName` nulo relatado na issue [#2267](https://github.com/EvolutionAPI/evolution-api/issues/2267) **não se reproduziu**. Tratar como risco possível, não certo.
- `data.contextInfo.conversionSource`: `"FB_Ads"`
- `data.contextInfo.entryPointConversionSource`: `"ctwa_ad"`
- `data.contextInfo.entryPointConversionApp`: `"instagram"`
- `data.contextInfo.externalAdReply.ctwaClid`: **presente** — confirma que o `ctwa_clid` é capturável diretamente do webhook (resolve o ponto de validação levantado em [02](./02-integracao-meta-ads.md); ainda assim, tratar como "quando disponível", não garantido em 100% dos casos).
- `data.contextInfo.externalAdReply.sourceId`: id do anúncio (`"52529499895939"`) → `leads.source_ad_id`.
- `data.contextInfo.externalAdReply.sourceUrl` / `sourceApp` / `title`: → `leads.source_url` / `source_app` / `source_headline`.
- `data.instance`: `"Graomestre"` → resolve `client_id` via `clients.integration_slug` (ver [01](./01-domain-model.md)).

## Fluxo

1. n8n encaminha o evento para `POST /webhooks/evolution`.
2. O controller valida um segredo dedicado (header, ex. `EVOLUTION_WEBHOOK_SECRET` — usado para autenticar o n8n como origem confiável), **enfileira o payload bruto no BullMQ** (fila `whatsapp-inbound`) e responde `200` imediatamente. Processamento síncrono no controller é proibido — regra de resiliência já definida no documento mestre.
3. Worker `whatsapp-inbound.processor` executa:

   **a. Identificação do cliente:** `data.instance` → `clients.integration_slug` → `client_id`.

   **b. Resolução do telefone (estratégia em cascata, do mais barato ao mais custoso):**
   1. Se `remoteJid` termina em `@s.whatsapp.net`: extrai o telefone diretamente, normaliza para E.164.
   2. Se `remoteJid` termina em `@lid`: usar `remoteJidAlt` quando presente e já estiver no formato `@s.whatsapp.net` (fallback barato, sem chamada extra de API).
   3. Se `remoteJidAlt` também não resolver: chamar o endpoint de resolução de contato da própria Evolution API para obter o número real antes de gravar.
   4. Se tudo falhar: grava o lead mesmo assim com `wa_lid` preenchido e `phone_e164 = null`, registra warning em `sync_runs` (`job_type = evolution_lid_resolve`), e permite edição manual posterior no CRM (fallback não bloqueante).

   > ⚠️ **Ponto de validação:** o endpoint exato de resolução de `@lid → telefone real` na versão da Evolution API hospedada deve ser confirmado antes de implementar o passo 3.

   **c. Captura de atribuição (referral):** extrai de `contextInfo.externalAdReply` os campos disponíveis (`title`, `sourceUrl`, `sourceApp`, `sourceId`, `ctwaClid`) — ver mapeamento de campos acima.

   **d. Upsert do lead** por `(client_id, phone_e164)`:
   - Se não existe: cria com `status = em_analise`, `first_contact_at = now()`.
   - Se existe: atualiza `last_contact_at`; se ainda não tinha atribuição de anúncio, mescla os dados de referral desta mensagem.

   **e. Auditoria:** grava em `lead_messages` (payload bruto + `has_referral`) e em `lead_status_history` quando o status muda (ex.: criação inicial em `em_analise`).

## Regra de teste (harness)

Testar este fluxo disparando **webhooks reais** (via n8n, ou diretamente com o payload de referência documentado no mestre) — nunca com payloads inventados à mão sem correspondência ao formato real. Se o formato real divergir do que está descrito neste arquivo, **parar, atualizar este documento primeiro**, e só então continuar a implementação (regra de spec-driven development do [plano de desenvolvimento](./08-plano-de-desenvolvimento-harness.md)).

## Resumo dos riscos conhecidos

1. Payload exato encaminhado pelo n8n ainda não confirmado (ver acima).
2. Bug `@lid` pode se manifestar em outras contas/versões mesmo não tendo aparecido no exemplo de referência — manter a cascata de resolução como defesa, não pular etapas.
3. `ctwa_clid`/atribuição pode não vir em 100% das mensagens (ex.: contato orgânico, sem origem de anúncio) — tratar como opcional, não obrigatório no schema.
