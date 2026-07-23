# 04 — Ciclo de Vida do Lead (Status)

> Referenciado por: [implementation_plan.md](../implementation_plan.md) · Implementado na Fase 4 do [plano de desenvolvimento](./08-plano-de-desenvolvimento-harness.md).

## Status (enum canônico)

| Status | Origem | Requisito | Observação |
|---|---|---|---|
| `em_analise` | Sistema (automático) | — | Estado inicial de **todo** lead criado por webhook. Sinaliza que ninguém classificou ainda (situação hoje comum quando o cliente não atualiza a planilha). |
| `lead` | Manual | — | Cliente confirmou que é um lead válido. |
| `cliente_em_potencial` | Manual | — | |
| `em_negociacao` | Manual | — | |
| `proposta_enviada` | Manual | — | |
| `convertido` | Manual | **`conversion_value_cents` obrigatório (> 0)** | Vitória; sempre acompanhado de valor financeiro. |
| `perdido` | Manual | `lost_reason` opcional | |
| `nao_respondeu` | Manual | — | |

## "Leads Qualificados" (decisão confirmada)

Não é um status novo no banco. É uma **métrica derivada** usada no funil ([06](./06-frontend-spec.md), view Geral): contagem de leads cujo status está em `{cliente_em_potencial, em_negociacao, proposta_enviada, convertido}` — ou seja, avançou além da simples confirmação como `lead`.

```
Leads Qualificados = COUNT(leads) WHERE status IN (
  'cliente_em_potencial', 'em_negociacao', 'proposta_enviada', 'convertido'
)
```

Funil completo (view Geral): `Meta Ads → Conversas → Leads → Leads Qualificados → Compras`.

## Máquina de estados

- Transições **livres** entre os 7 status manuais (ex.: um lead marcado `perdido` pode ser reaberto para `em_negociacao`).
- `em_analise` é **somente estado inicial** — uma vez que o lead sai dele (primeira classificação manual ou via planilha), não retorna para `em_analise` automaticamente.

> ⚠️ **Ponto de validação:** confirmar com o usuário se essa regra ("não retorna a `em_analise`") reflete o processo real, ou se deve existir uma ação explícita de "reabrir para análise".

- Validação de API: `PATCH /leads/:id/status` **rejeita** `status = convertido` sem `conversionValue`.

## Modo dual de atualização (decisão confirmada)

Configurável **por cliente**, campo `clients.status_update_mode`:

- **`dashboard`** — o front chama `PATCH /leads/:id/status` diretamente; `status_source = dashboard`, `status_updated_by_user_id` preenchido.
- **`spreadsheet`** — **evento-driven via webhook** (não polling — revisado a partir do payload real observado, ver abaixo), chegando também via n8n (ver [03](./03-integracao-whatsapp-evolution.md#papel-do-n8n-decisão-confirmada--documentar-não-bloquear)) a partir de um Google Apps Script vinculado à planilha, disparado em edição de linha.

**Um cliente usa um modo por vez** (não simultâneo) — decisão do usuário, evita conflito sobre qual fonte é a verdade.

## Payload real do webhook de planilha (via n8n/Apps Script)

Exemplo completo na seção "Exemplos de Payload" do [implementation_plan.md](../implementation_plan.md#exemplos-de-payload-referência). Campos observados dentro de `body`:

| Campo do payload | Mapeamento | Notas |
|---|---|---|
| `evento` | `to_status` | Texto em português (ex.: `"Lead"`) — precisa de mapeamento explícito para o enum canônico. Ver ponto de validação abaixo. |
| `event_id` | `lead_status_history.external_event_id` | Formato `{telefone}_{timestamp}`, usado como chave de idempotência — reentrega do mesmo evento não deve duplicar histórico. |
| `timestamp` | `lead_status_history.created_at` (ou campo próprio) | ISO 8601 |
| `telefone` | matching com `leads.phone_e164` | Vem em dígitos puros, sem `+` (ex.: `5511953422698`) — normalizar para E.164 antes de comparar. |
| `valor` | `conversion_value_cents` | `null` quando não aplicável; obrigatório (>0) quando `evento` mapeia para `convertido`. |
| `ctwa_clid` | `leads.ctwa_clid` (backfill) | Se o lead ainda não tinha atribuição capturada no primeiro contato (ver [03](./03-integracao-whatsapp-evolution.md)), preencher retroativamente a partir deste evento. |
| `campanha` | `leads.source_campaign_name` | Texto livre (ex.: `"BE - [LEADS] [WHATSAPP] [COMERCIALIZACAO] VENDAS B2B- MAR26"`), **sem id** — usar como rótulo de exibição/fallback, não como chave de junção estrita com `ad_insights_daily`. |

> ⚠️ **Ponto de validação (bloqueante para a Fase 4):** mapeamento completo e exato dos rótulos em português usados na planilha (`evento`) para o enum canônico de status — confirmar todos os 7 rótulos manuais exatamente como aparecem na planilha real (maiúsculas/minúsculas, acentuação), não assumir a partir de um único exemplo (`"Lead"`).

### Resolução do cliente

O endpoint identifica o `client_id` a partir do caminho do webhook (no exemplo, `webhook/graomestre_get_event` → slug `graomestre`, mesmo `integration_slug` usado para o WhatsApp — ver [01](./01-domain-model.md)).

### Divergências

Se o evento traz um telefone que não existe no banco (nenhum webhook de WhatsApp criou esse lead ainda): **não cria lead novo automaticamente** — apenas loga em `sync_runs` como divergência. Leads só nascem via webhook do WhatsApp.

> ⚠️ **Ponto de validação:** confirmar essa regra com o usuário — pode haver casos legítimos de lead cadastrado manualmente na planilha sem nunca ter mandado mensagem. Se sim, será necessário permitir criação manual de lead também.
