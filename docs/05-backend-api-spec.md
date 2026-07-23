# 05 — Backend / API Spec

> Referenciado por: [implementation_plan.md](../implementation_plan.md) · Implementado nas Fases 0–5 do [plano de desenvolvimento](./08-plano-de-desenvolvimento-harness.md).

## Stack

- **NestJS + TypeScript**
- **PostgreSQL** (ORM a decidir na Fase 1 — ver [01](./01-domain-model.md))
- **Redis + BullMQ** (filas)
- **JWT** para autenticação do(s) usuário(s) da agência

## Módulos propostos

| Módulo | Responsabilidade |
|---|---|
| `AuthModule` | Login da agência (JWT), criação automática do admin inicial (ver seção Deploy) |
| `ClientsModule` | CRUD de `clients` + job `drive_folder_sync` (varre `FOLDER_ID` no Drive e faz upsert de clientes) |
| `IngestionModule` | Controllers públicos `POST /webhooks/evolution` e `POST /webhooks/spreadsheet-status` — recebem o que o n8n encaminhar (ver [03](./03-integracao-whatsapp-evolution.md#papel-do-n8n-decisão-confirmada--documentar-não-bloquear)); só validam segredo e enfileiram, nunca processam |
| `WorkersModule` | Processors BullMQ: `whatsapp-inbound`, `meta-insights-sync`, `spreadsheet-status-inbound`, `evolution-lid-resolve` |
| `MetaAdsModule` | Cliente da Graph Marketing API, parsing de insights (ver [02](./02-integracao-meta-ads.md)) |
| `GoogleModule` | Acesso ao Drive (listagem de pastas/clientes) |
| `LeadsModule` | CRUD de leads, transição de status, export CSV |
| `InsightsModule` | Endpoints de agregação para as views do dashboard, incluindo o cruzamento Meta × banco por lead |
| `CommonModule` | Normalização de telefone, utilitário de moeda, `TenantGuard` |

## Guards

- `AuthGuard` (JWT) — obrigatório em tudo exceto `/webhooks/*` e `/health`.
- `TenantGuard` — exige `clientId` em query/param em todo endpoint de negócio (leads, insights). Ver regra de isolamento em [01](./01-domain-model.md).
- Validação de segredo dedicado nos dois endpoints de webhook (não JWT) — autentica o n8n como origem confiável.

## Endpoints (rascunho — refinar durante a Fase 5)

```
POST   /webhooks/evolution                          Ingestão de mensagens (via n8n)
POST   /webhooks/spreadsheet-status                  Ingestão de atualização de status (via n8n/Apps Script)

GET    /clients                                      Menu lateral de clientes
GET    /clients/:id

GET    /leads?clientId=&status=&from=&to=&search=    Data-grid do CRM
PATCH  /leads/:id/status                              { status, conversionValue?, note? }
GET    /leads/:id/history
GET    /leads/export.csv?clientId=&...

GET    /insights/overview?clientId=&from=&to=&compareFrom=&compareTo=   View "Geral" (KPIs, funil, canais, dispositivos, heatmap)
GET    /insights/campaigns?clientId=&from=&to=&level=campaign|adset|ad  View "Campaign" (tabelas densas + drill-down)
GET    /insights/creatives/:adId/video-retention                        Curva de retenção por vídeo
GET    /insights/utm-ranking?clientId=&from=&to=                        View "Leads"
```

> O drill-down (clicar numa campanha filtra conjuntos/criativos — ver [06](./06-frontend-spec.md)) é resolvido no frontend reconsultando `/insights/campaigns` com `parentId` — não precisa de endpoint dedicado.

## Filas BullMQ

| Fila | Disparo | Processor |
|---|---|---|
| `whatsapp-inbound` | Webhook `/webhooks/evolution` | Normaliza telefone/`@lid`, extrai referral, upsert lead — ver [03](./03-integracao-whatsapp-evolution.md) |
| `meta-insights-sync` | Repeatable, por `client_id` (hourly) | Sincroniza `ad_insights_daily` — ver [02](./02-integracao-meta-ads.md) |
| `spreadsheet-status-inbound` | Webhook `/webhooks/spreadsheet-status` | Aplica transição de status a partir do evento da planilha — ver [04](./04-ciclo-de-vida-lead.md) |
| `evolution-lid-resolve` | Retry/backoff (quando a cascata inline falha) | Resolve `@lid → telefone real` via API do Evolution |
| `drive-folder-sync` | Repeatable (ex.: a cada 5–10 min) | Sincroniza `clients` a partir das subpastas de `FOLDER_ID` |

## Variáveis de ambiente relevantes ao backend

Ver seção "Variáveis de Ambiente" do [implementation_plan.md](../implementation_plan.md) — todo novo campo de configuração introduzido por este spec (`EVOLUTION_WEBHOOK_SECRET`, `SPREADSHEET_WEBHOOK_SECRET`, `FOLDER_ID`) deve ser adicionado lá e ao `.env.example` antes de ser usado em código.
