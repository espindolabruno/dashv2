# 02 — Integração Meta Ads (Gerenciador de Anúncios)

> Referenciado por: [implementation_plan.md](../implementation_plan.md) · Implementado na Fase 3 do [plano de desenvolvimento](./08-plano-de-desenvolvimento-harness.md).

## Distinção conceitual crítica

O gerenciador de anúncios (Meta) e o banco de dados (webhooks) medem **coisas diferentes**, e o dashboard deve deixar isso explícito em vez de tratar como sinônimos:

| Métrica | Fonte | O que realmente mede |
|---|---|---|
| **Conversas Iniciadas** | Meta Insights API (`actions`, `action_type = onsite_conversion.messaging_conversation_started_7d` — nome exato a validar, ver nota abaixo) | Cliques que abriram o WhatsApp e que o Meta atribui como conversa iniciada. **Nem todo usuário que abre a conversa envia mensagem.** |
| **Conversas Recebidas / Leads** | Webhook Evolution API (via n8n) → `leads` no banco | Mensagens de fato recebidas e registradas. É o número real de leads. |
| **Leads Qualificados** | Banco (`leads`), calculado | Leads com status além de `lead` — ver [04](./04-ciclo-de-vida-lead.md#leads-qualificados-decisão-confirmada). |
| **Compras** | Meta Pixel (Insights API) **e/ou** banco (`leads.status = convertido`) | Ver nota abaixo — o dashboard usa ambas em contextos diferentes. |

**Métrica derivada recomendada (adição sugerida, não presente no rascunho original — validar com o usuário):**
`Taxa de Efetivação = Conversas Recebidas / Conversas Iniciadas`. Mostra quanto do investimento gera clique-sem-mensagem — dado que hoje fica invisível para o gestor.

Como consequência, o CPL deve ser calculado com o número **real** de leads (banco), não com "Conversas Iniciadas" do Meta:

- `CPMC` (Custo por Conversa Iniciada, métrica nativa do Meta) = `spend / messaging_conversations_started`
- `CPL` (Custo por Lead real) = `spend / leads_registrados_no_banco` — esta é a métrica que o gestor deve confiar para decisão.

## Campos a coletar (Insights API, nível `ad`/`adset`/`campaign`, breakdown diário)

- `spend`, `reach`, `impressions`, `frequency`, `clicks`, `inline_link_clicks`
- `ctr`, `cpc`, `cost_per_inline_link_click`
- `actions` (filtrar `action_type` de conversa de mensagem e de engajamento com a publicação — `post_engagement`) e `cost_per_action_type`
- `actions` com `action_type` de compra (`omni_purchase` ou equivalente), quando o cliente tiver Pixel — usado nas colunas "Compras" do gerenciador de anúncios; **distinto** de `leads.status = convertido` (ver nota abaixo)
- Orçamento (`daily_budget`/`lifetime_budget`) e `created_time`/`start_time` — para as colunas "Orçamento" e "Data de Início" das tabelas de Campanha/Conjunto/Criativo ([06](./06-frontend-spec.md))
- Métricas de vídeo para Hook/Hold Rate: `video_play_actions`, `video_p25/p50/p75/p100_watched_actions` (ou `video_play_curve_actions`, dependendo da versão da API)

> ⚠️ **Ponto de validação:** os nomes exatos de `action_type` e dos campos de vídeo/engajamento variam por versão da Graph API e podem ter sido renomeados. **Antes de codar os parsers na Fase 3**, validar os nomes reais via Graph API Explorer ou pelas ferramentas MCP Meta ADS já disponíveis no harness. Não assumir os nomes deste documento como definitivos.

### Duas noções de "Compras" — não fundir

- **Compras (Pixel/Meta)**: evento de conversão rastreado pelo Pixel do cliente, exibido nas tabelas de Campanha/Conjunto/Criativo como métrica nativa do Meta.
- **Convertido (CRM)**: `leads.status = convertido`, sempre com `conversion_value_cents`, definido manualmente (dashboard ou planilha) — é a fonte de verdade financeira da agência, não depende do Pixel do cliente estar configurado corretamente.

O dashboard exibe as duas lado a lado (ver colunas das tabelas em [06](./06-frontend-spec.md)) exatamente para permitir ao gestor perceber divergência entre o que o Pixel captura e o que o CRM confirma.

## Definições propostas — Hook Rate / Hold Rate

- `Hook Rate` = `video_plays_3s / impressions`
- `Hold Rate` = `video_plays_15s / video_plays_3s`

Proposta a validar com o usuário — pode haver preferência por outra base (ex.: hold rate sobre thruplays). Exibido por vídeo individual (por criativo), com curva de retenção — ver [06](./06-frontend-spec.md).

## Atribuição por lead (decisão confirmada)

A tabela CRM da view "Leads" e as tabelas de Campanha/Conjunto/Criativo precisam comparar Meta × Webhook **na mesma linha**, portanto é necessário atribuir cada lead a uma campanha/conjunto/anúncio específico. Isso é feito capturando o `referral` (`sourceId`, `ctwaClid`) no payload do webhook do WhatsApp — ver [03-integracao-whatsapp-evolution.md](./03-integracao-whatsapp-evolution.md) — e gravando em `leads.source_campaign_id / source_adset_id / source_ad_id / ctwa_clid`.

**Confirmado por payload real:** o `ctwaClid` e o `sourceId` (id do anúncio) chegam no webhook da Evolution API quando a mensagem tem origem em anúncio. O webhook de atualização de planilha também carrega `ctwa_clid` e o **nome** da campanha (sem id) — útil como fallback/backfill, ver [04](./04-ciclo-de-vida-lead.md).

> ⚠️ **Ponto de validação:** `sourceId` do `externalAdReply` é o id do **anúncio** (ad), não da campanha ou do conjunto — a resolução de `source_campaign_id`/`source_adset_id` a partir de `source_ad_id` depende de cruzar com `ad_insights_daily` (que já guarda a hierarquia campanha/conjunto/anúncio) ou consultar a Graph API diretamente pelo ad id. Confirmar estratégia na Fase 3.

## Estratégia de sincronização

- Job **BullMQ repeatable**, um por `client_id`, cron sugerido: **a cada 1 hora**.
- Janela rolante dos **últimos 3 dias** (não só "hoje") para capturar ajustes de atribuição tardia do Meta.
- `UPSERT` em `ad_insights_daily` com `ON CONFLICT` na chave única `(client_id, level, campaign_id, adset_id, ad_id, date)`.
- Registrar cada execução em `sync_runs` (sucesso/erro/itens processados).
- Respeitar rate limit: ler headers `X-Business-Use-Case-Usage` da resposta e aplicar backoff quando próximo do limite.
- Erro de token expirado (código 190): marcar necessidade de reautenticação (fora do escopo v1 implementar notificação automática — apenas deixar o estado visível em `sync_runs`/`oauth_credentials`).

## Autenticação

OAuth2 da agência (Business Manager) — token armazenado em `oauth_credentials` (`provider = meta`). Um único login de agência dá acesso a múltiplas contas de anúncio (uma por `client`), conforme já definido na arquitetura geral.
