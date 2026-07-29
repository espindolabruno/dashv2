# 03 — Integração WhatsApp (Evolution API)

> Referenciado por: [implementation_plan.md](../implementation_plan.md) · Implementado na Fase 2 do [plano de desenvolvimento](./08-plano-de-desenvolvimento-harness.md).

## Objetivo

Ingerir mensagens do WhatsApp via Evolution API (self-hosted, baseada em Baileys) de forma resiliente, e capturar a atribuição de anúncio (referral) quando existir, para viabilizar a atribuição por lead descrita em [02](./02-integracao-meta-ads.md).

## Papel do n8n (decisão confirmada — documentar, não bloquear)

Hoje o webhook da Evolution API **não chega direto** no backend novo: ele passa por uma instância n8n existente (`n8n.connectagromkt.com.br`) antes de qualquer processamento. **Decisão do usuário: o n8n permanece como intermediário por enquanto.** Isso significa:

- O endpoint `POST /webhooks/evolution` do novo backend recebe o que o n8n encaminhar. **Confirmado** (ver payload "Ceres Equipamentos" abaixo): o n8n repassa o **envelope bruto do Axios** (`headers`/`params`/`query`/`body`/`webhookUrl`/`executionMode`), sem reformatação de nodes — o `body` é o payload original da Evolution API. O parser deve consumir `req.body.body` (o envelope inteiro é o corpo do POST que o n8n envia).
- Tratar isso como **candidato a simplificação futura**: eliminar o n8n desse fluxo específico (apontar a Evolution API direto para o novo backend) é uma otimização válida para revisitar depois que o sistema novo estiver estável — não fazer agora.

## Exemplos de payload de referência

Dois disparos reais (IDs/bytes sensíveis removidos) estão documentados na íntegra na seção "Exemplos de Payload" do [implementation_plan.md](../implementation_plan.md#exemplos-de-payload-referência):

### Exemplo 1 — Graomestre (Click-to-WhatsApp via Instagram Reels)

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

### Exemplo 2 — Ceres Equipamentos (envelope completo confirmado)

Este exemplo traz o envelope inteiro (inclusive campos fora de `body.data` que o primeiro exemplo omitiu por brevidade), confirmando definitivamente o formato entregue em `POST /webhooks/evolution`:

- `sender` (nível do payload, fora de `data`): número **da instância/negócio** (`"554998170864@s.whatsapp.net"`) — **não é o telefone do lead**, não confundir com `data.key.remoteJid`.
- `apikey` (nível do payload): a própria API key da Evolution API, repassada pelo n8n dentro do corpo. **Não deve ser usada para autenticar a origem da requisição** — é uma chave da Evolution, não o segredo do backend. A validação de origem continua via `EVOLUTION_WEBHOOK_SECRET` (header/segredo dedicado do endpoint).
- `data.source`: `"android"` — dispositivo do lead (`dispositivo_conversao`).
- `data.messageType`: `"conversation"`.
- `data.messageTimestamp`: epoch em segundos do envio da mensagem — distinto de `date_time` (ISO, horário de recebimento pelo n8n).
- `data.contextInfo.externalAdReply.sourceApp`: `"facebook"` neste exemplo (era `"instagram"` no exemplo 1) — confirma que o valor varia por plataforma de origem do clique; tratar como enum aberto, não fixo.
- `instance`: `"Ceres equipamentos"` — **contém espaço**. O matching contra `clients.integration_slug` precisa de normalização (trim / lowercase / slugify), não pode ser comparação exata ingênua.

**Mapeamento completo dos campos usados no CRM** (o que vem direto do webhook vs. o que é derivado via Meta Ads API) está na tabela em [implementation_plan.md § Exemplos de Payload](../implementation_plan.md#exemplos-de-payload-referência), logo após o exemplo Ceres.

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

1. Bug `@lid` pode se manifestar em outras contas/versões mesmo não tendo aparecido nos exemplos de referência — manter a cascata de resolução como defesa, não pular etapas.
2. `ctwa_clid`/atribuição pode não vir em 100% das mensagens (ex.: contato orgânico, sem origem de anúncio) — tratar como opcional, não obrigatório no schema.
3. `instance` pode variar em espaçamento/capitalização entre disparos (ex.: `"Ceres equipamentos"`) — normalizar antes de comparar com `clients.integration_slug`, sob risco de o lead não ser vinculado a nenhum cliente.
4. O `apikey` que vem embutido no corpo do payload é da Evolution API, não um segredo do backend — nunca usar esse valor para decidir se a requisição é confiável; a autenticação do endpoint depende exclusivamente de `EVOLUTION_WEBHOOK_SECRET`.
