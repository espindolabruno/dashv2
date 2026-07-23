# 01 — Modelo de Dados (Domínio)

> Referenciado por: [implementation_plan.md](../implementation_plan.md) · Consumido nas Fases 1, 2, 3, 4 do [plano de desenvolvimento](./08-plano-de-desenvolvimento-harness.md).

## Escopo de isolamento

Cada agência parceira roda seu **próprio deploy isolado** (banco, Redis, credenciais — ver [07-implantacao-multi-agencia.md](./07-implantacao-multi-agencia.md)). Dentro de um único deploy, uma agência pode ter **múltiplos clientes** (ex.: "Graomestre", uma pasta do Google Drive). O isolamento entre clientes de uma mesma agência é feito por `client_id` — não é multi-tenant entre agências, é multi-cliente dentro de uma agência.

**Regra não negociável:** toda query de leitura/escrita de dado de negócio (leads, insights, mensagens) deve ser filtrada por `client_id`. Implementar via Guard/Interceptor no NestJS que exige `clientId` em todo endpoint de negócio (exceto `GET /clients` e `/health`).

---

## Entidades

### `users`
Usuários da agência que acessam o dashboard (login único ou múltiplos operadores).

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid pk | |
| email | text unique | |
| password_hash | text | |
| name | text | |
| role | enum(admin, operator) | default `admin` |
| last_login_at | timestamptz nullable | |
| created_at / updated_at | timestamptz | |

### `clients`
Cada cliente da agência (uma linha do menu lateral, alimentado automaticamente pelas pastas do Google Drive dentro de `FOLDER_ID`).

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid pk | = "tenant_id" conceitual dentro do deploy |
| name | text | nome da pasta no Drive |
| drive_folder_id | text | id da pasta filha dentro de `FOLDER_ID`, usado para detectar novas pastas |
| meta_ad_account_id | text | |
| meta_pixel_id | text nullable | |
| google_ads_customer_id | text nullable | |
| integration_slug | text unique | identificador curto do cliente usado para rotear webhooks (WhatsApp `instance` e caminho do webhook de planilha no n8n — ex.: `"graomestre"`). Ver [03](./03-integracao-whatsapp-evolution.md) e [04](./04-ciclo-de-vida-lead.md). |
| status_update_mode | enum(dashboard, spreadsheet) | default `dashboard` — ver [04](./04-ciclo-de-vida-lead.md) |
| spreadsheet_id | text nullable | referência informativa da planilha (a atualização em si chega via webhook, não por polling — ver [04](./04-ciclo-de-vida-lead.md)) |
| timezone | text | default `America/Sao_Paulo` |
| active | boolean | default `true` |
| created_at / updated_at | timestamptz | |

> A sincronização automática de `clients` a partir do Drive é um job (`sync_runs.job_type = drive_folder_sync`) que varre subpastas de `FOLDER_ID` periodicamente e faz upsert por `drive_folder_id`. Google Drive não oferece webhook simples e duradouro para isso; polling é a abordagem mais simples e confiável — cron sugerido: a cada 5–10 min.

> ⚠️ **Ponto de validação:** o mecanismo de acesso ao Drive (conta de serviço do Google vs. OAuth2 de usuário da agência) precisa ser confirmado — a arquitetura atual menciona um único login OAuth2 da agência para o **Meta**, mas não deixa explícito se o Drive usa o mesmo OAuth (Google) ou uma conta de serviço dedicada. Uma conta de serviço simplifica a replicação para novas agências (sem tela de consentimento por agência). Ver [07](./07-implantacao-multi-agencia.md).

### `leads`
Um lead = um telefone único por cliente.

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid pk | |
| client_id | uuid fk → clients | |
| phone_e164 | text nullable | normalizado (`+55...`). Nullable enquanto pendente de resolução de `@lid` — ver [03](./03-integracao-whatsapp-evolution.md) |
| wa_lid | text nullable | valor bruto do `@lid` quando o telefone real ainda não foi resolvido |
| name | text nullable | vem de `pushName`; pode ficar vazio em alguns casos, editável manualmente |
| status | enum | `em_analise` (default), `lead`, `cliente_em_potencial`, `em_negociacao`, `proposta_enviada`, `convertido`, `perdido`, `nao_respondeu` — ver [04](./04-ciclo-de-vida-lead.md) |
| status_updated_at | timestamptz | |
| status_source | enum(system, dashboard, spreadsheet) nullable | |
| status_updated_by_user_id | uuid fk → users, nullable | |
| conversion_value_cents | bigint nullable | obrigatório (>0) quando `status = convertido` |
| conversion_currency | text | default `BRL` |
| lost_reason | text nullable | |
| first_contact_at | timestamptz | |
| last_contact_at | timestamptz | |
| ctwa_clid | text nullable | click id do Meta — confirmado disponível tanto no webhook do WhatsApp (`contextInfo.externalAdReply.ctwaClid`) quanto no webhook de atualização da planilha |
| source_campaign_id | text nullable | id da campanha, quando disponível (payload do WhatsApp traz `sourceId`, que é o id do anúncio, não da campanha — mapear com cuidado) |
| source_campaign_name | text nullable | nome da campanha em texto livre — é o único dado de campanha que o webhook de planilha traz (sem id); usado para exibição e como fallback de correlação com `ad_insights_daily.campaign_name` |
| source_adset_id / source_ad_id | text nullable | |
| source_headline / source_url / source_app | text nullable | vindos de `externalAdReply` (`title`, `sourceUrl`, `sourceApp`) |
| raw_referral | jsonb nullable | payload bruto do referral, para auditoria/depuração |
| created_at / updated_at | timestamptz | |

**Unique:** `(client_id, phone_e164)` — quando `phone_e164` não é nulo.

### `lead_status_history`
Auditoria de toda mudança de status (essencial para reportar quem/quando/quanto).

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid pk | |
| lead_id | uuid fk → leads | |
| from_status | enum nullable | |
| to_status | enum | |
| source | enum(system, dashboard, spreadsheet) | |
| changed_by_user_id | uuid fk → users, nullable | |
| value_cents | bigint nullable | preenchido quando `to_status = convertido` |
| external_event_id | text nullable, unique | id de idempotência vindo do evento de origem (ex.: `event_id` do webhook de planilha, formato `{telefone}_{timestamp}`) — evita processar o mesmo evento duas vezes em reentrega |
| note | text nullable | |
| created_at | timestamptz | |

### `lead_messages`
Log mínimo de auditoria (não é uma inbox completa — só o necessário para depurar atribuição).

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid pk | |
| lead_id | uuid fk → leads | |
| wa_message_id | text | |
| direction | enum(in, out) | |
| has_referral | boolean | |
| raw_payload | jsonb | payload bruto recebido (do n8n, enquanto ele for o intermediário — ver [03](./03-integracao-whatsapp-evolution.md)) |
| received_at | timestamptz | |

### `ad_insights_daily`
Cache local dos dados do Meta Ads Manager, sincronizado periodicamente.

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid pk | |
| client_id | uuid fk → clients | |
| date | date | |
| level | enum(campaign, adset, ad) | |
| campaign_id / campaign_name | text | |
| adset_id / adset_name | text nullable | |
| ad_id / ad_name | text nullable | |
| status | text | status da campanha/conjunto/anúncio no Meta (ativo, pausado, etc.) |
| spend_cents | bigint | |
| reach | int | |
| impressions | int | |
| frequency | numeric nullable | |
| clicks_all | int | |
| link_clicks | int | |
| ctr | numeric nullable | |
| cpc_cents | bigint | |
| cost_per_link_click_cents | bigint | |
| engagement | int nullable | `post_engagement` — nome exato de `action_type` a validar (ver [02](./02-integracao-meta-ads.md)) |
| budget_cents | bigint nullable | orçamento diário ou vitalício da campanha/conjunto |
| start_date | date nullable | |
| messaging_conversations_started | int | "Conversas Iniciadas" (métrica do Meta) |
| cost_per_messaging_conversation_cents | bigint | |
| purchases | int nullable | |
| purchase_value_cents | bigint nullable | |
| video_plays_3s / video_plays_15s | int nullable | base para Hook/Hold Rate |
| raw | jsonb | payload bruto da Insights API, para auditoria |
| synced_at | timestamptz | |

**Unique:** `(client_id, level, campaign_id, adset_id, ad_id, date)`.

> As colunas "Leads", "Leads Qualificados" e "Compras" exibidas nas tabelas de Campanha/Conjunto/Criativo (ver [06](./06-frontend-spec.md)) **não** vêm desta tabela — são calculadas em tempo de consulta a partir de `leads` filtrados por `source_campaign_id/source_adset_id/source_ad_id` e `status`, via `InsightsModule` (ver [05](./05-backend-api-spec.md)). `ad_insights_daily` guarda apenas o que vem do Meta.

### `sync_runs`
Observabilidade dos jobs assíncronos e recebimentos de webhook.

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid pk | |
| client_id | uuid fk nullable | null = job global |
| job_type | enum(meta_insights_sync, drive_folder_sync, evolution_lid_resolve, webhook_ingest_error) | |
| status | enum(success, error, running) | |
| started_at / finished_at | timestamptz | |
| error_message | text nullable | |
| items_processed | int nullable | |

### `oauth_credentials`
Credenciais OAuth da agência (login único, ver seção Deploy do documento mestre).

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid pk | |
| provider | enum(google, meta) | |
| account_label | text | |
| access_token_encrypted | text | |
| refresh_token_encrypted | text nullable | |
| expires_at | timestamptz nullable | |
| scopes | text | |
| created_at / updated_at | timestamptz | |

---

## Relacionamentos

```
clients 1──N leads
leads   1──N lead_status_history
leads   1──N lead_messages
clients 1──N ad_insights_daily
clients 1──N sync_runs
```

## Decisão de ORM

Em aberto — decidir na Fase 1 (TypeORM vs Prisma) via agente `Plan`, documentar aqui a escolha e o motivo assim que definida.
