---
name: meta-ads-integration
description: Validação de campos e action_types reais da Meta Insights API antes de codar parsers, e regras de sincronização (job BullMQ, janela rolante, upsert, rate limit). Usar em qualquer tarefa que toque ad_insights_daily, sync de Meta Ads, CPL/CPMC, Hook/Hold Rate ou atribuição de lead por campanha/conjunto/anúncio.
---

# Meta Ads Integration

Fonte de verdade: [`docs/02-integracao-meta-ads.md`](../../docs/02-integracao-meta-ads.md). Esta skill existe porque os nomes de campo da Graph API mudam entre versões — codar contra um nome assumido em vez de validado é a causa mais provável de parser quebrado em produção.

## Regra de ouro

**Antes de codar qualquer parser de campo do Insights API, validar o nome real via MCP Meta ADS** (Graph API Explorer como alternativa manual). Nunca assumir os nomes deste documento ou de documentação genérica da Meta como definitivos — eles têm data de validade.

Campos a validar antes de implementar:
- `action_type` de "conversa iniciada" (assumido como `onsite_conversion.messaging_conversation_started_7d` — **não confirmado**)
- `action_type` de engajamento (`post_engagement`) e de compra (`omni_purchase` ou equivalente)
- Campos de vídeo para Hook/Hold Rate: `video_play_actions`, `video_pXX_watched_actions` — a API pode expor isso via `video_play_curve_actions` dependendo da versão

## Duas distinções conceituais que nunca podem ser fundidas no código

1. **Conversas Iniciadas** (Meta, `actions`) ≠ **Conversas Recebidas/Leads** (banco, via webhook Evolution). CPL é calculado sobre leads reais do banco, não sobre a métrica bruta do Meta. CPMC (`spend / messaging_conversations_started`) é uma métrica nativa separada — não confundir com CPL.
2. **Compras (Pixel/Meta)** ≠ **Convertido (CRM)** (`leads.status = convertido`, sempre com `conversion_value_cents`). São exibidas lado a lado no dashboard, nunca somadas ou substituídas uma pela outra — a divergência entre elas é informação útil para o gestor, não ruído a esconder.

Fórmulas propostas (validar com o usuário antes de tratar como definitivas): `Hook Rate = video_plays_3s / impressions`, `Hold Rate = video_plays_15s / video_plays_3s`.

## Atribuição de lead → campanha/conjunto/anúncio

`sourceId` do `externalAdReply` (capturado no webhook Evolution, ver skill `evolution-webhook-parsing`) é o id do **anúncio**, não da campanha ou do conjunto. Resolver `source_campaign_id`/`source_adset_id` exige cruzar com a hierarquia já sincronizada em `ad_insights_daily`, ou consultar a Graph API pelo ad id diretamente — confirmar a estratégia escolhida com `@architect` antes de implementar (ponto de validação em aberto).

## Estratégia de sincronização

- Job **BullMQ repeatable**, um por `client_id`, cron a cada **1 hora**.
- Janela rolante dos **últimos 3 dias** (não só "hoje") — captura ajustes de atribuição tardia do Meta.
- `UPSERT` em `ad_insights_daily` com `ON CONFLICT (client_id, level, campaign_id, adset_id, ad_id, date)`.
- Registrar cada execução em `sync_runs` (sucesso/erro/itens processados).
- Ler `X-Business-Use-Case-Usage` da resposta e aplicar backoff antes de bater rate limit — não esperar o erro 429 para reagir.
- Erro 190 (token expirado): marcar estado em `sync_runs`/`oauth_credentials` como visível — não implementar notificação automática (fora de escopo v1).

## Ferramentas disponíveis

MCP **Meta ADS** para validação de campo e consulta direta à conta real. MCP **Windsor.ai** como fonte alternativa/validação cruzada de métrica, se o MCP Meta ADS não resolver a dúvida.
