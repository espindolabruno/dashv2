# 06 — Frontend Spec

> Referenciado por: [implementation_plan.md](../implementation_plan.md) · Implementado nas Fases 6–9 do [plano de desenvolvimento](./08-plano-de-desenvolvimento-harness.md).

## Stack

React + Vite + TypeScript, ApexCharts, **Desktop Only / Widescreen** — sem breakpoints mobile, sem menu hambúrguer. Breakpoint mínimo recomendado: `1440px`. Design: clean e moderno, com **tema claro e escuro** (toggle dia/noite) — não exclusivamente dark.

> Ao implementar qualquer gráfico ou elemento visual (cards de KPI, heatmap, cores de série), seguir a skill `dataviz` já disponível no harness para paleta e consistência visual (em ambos os temas) antes de escrever CSS/config de cor à mão.

## Componentes compartilhados

- **Sidebar de Clientes** — menu lateral expansível/recolhível, populado por `GET /clients` (mantido em sincronia com o Drive via job `drive_folder_sync`, ver [05](./05-backend-api-spec.md)).
- **DateRangeComparator** — seletor de datas avançado com comparação de período (PoP). Filtro padrão: **últimos 7 dias**. Deve ser dinâmico: clicar num ponto específico do gráfico/data filtra os dados daquele dia.
- **KpiCard** — card amplo de indicador.
- **ExportCsvButton** — exportação rápida de tabelas densas.

## Interatividade global (requisito transversal)

Todo o dashboard é interativo: gráficos e tabelas se comunicam entre si. Exemplo mínimo obrigatório: clicar numa campanha na view Campaign filtra automaticamente as tabelas de Conjuntos e Criativos daquela campanha (drill-down). Implementar via estado compartilhado de filtro (`campaignId`/`adsetId` selecionados) consumido pelos componentes da mesma view.

## Views (ordem de implementação recomendada — ver [08](./08-plano-de-desenvolvimento-harness.md))

### A. Cabeçalho e Controles
- Sidebar de clientes (ver acima).
- Seletor de datas avançado com PoP, padrão "últimos 7 dias", clicável/dinâmico.

### B. Visão Geral (`Geral`)
- Cards de KPI: Conversas Iniciadas (Meta), Conversas Recebidas (Evolution/webhook), Compras (Meta/Pixel), Investimento Total com CPL médio.
  - **Nota:** exibir também a "Taxa de Efetivação" proposta em [02](./02-integracao-meta-ads.md) (Conversas Recebidas / Conversas Iniciadas).
- Gráfico de evolução diária de leads (linha/área), eixo temporal detalhado.
- Funil: **Meta Ads → Conversas → Leads → Leads Qualificados → Compras** (Leads Qualificados = métrica derivada, ver [04](./04-ciclo-de-vida-lead.md)).
- Participação de canais (Instagram/Facebook/Google).
- Dispositivos (Desktop vs Mobile) e sistemas (Android, iOS, Web).
- Mapa de calor dia × hora.
- Gráficos complementares: Variação de CPL vs. Investimento, Compras vs. Investimento, Compras vs. Leads.

### C. Análise de Campanhas e Criativos (`Campaign`)
- Gráfico de Top Campanhas por volume.
- **Tabela de Campanhas** — colunas: Campanha, Status, Investimento, Conversas, Leads, Leads Qualificados, Compras, CPL, CPC, CTR, Engajamento, Alcance, Impressões, Frequência, Orçamento, Data de Início. Clicar no nome abre modal com detalhe da campanha.
- **Tabela de Conjuntos** — mesmas colunas, escopo de conjunto. Clicar no nome abre modal com detalhe do conjunto.
- **Tabela de Criativos** — mesmas colunas, escopo de criativo. Clicar no nome abre modal com detalhe do criativo.
  - "Leads", "Leads Qualificados" e "Compras" nestas tabelas vêm do cruzamento com `leads` (atribuição por `source_campaign_id`/`source_adset_id`/`source_ad_id`), não são métricas nativas do Meta — ver [02](./02-integracao-meta-ads.md).
- Comparador Drag & Drop em 3 slots (A, B, C), **arrastáveis entre si**: Cliques, Spend, Conversas, CPL lado a lado.
- Análise de vídeo por criativo: Hook Rate (3s), Hold Rate (15s), curva de retenção — fórmulas propostas em [02](./02-integracao-meta-ads.md).

### D. Análise de Leads e CRM (`Leads`)
- Ranking de UTMs (Criativo, Copy, Conjunto).
- **Tabela CRM densa** (data-grid profissional): comparação Meta × Webhook na mesma linha (depende da atribuição por lead — ver [02](./02-integracao-meta-ads.md) e [03](./03-integracao-whatsapp-evolution.md)).
- Ação inline de troca de status (quando `client.status_update_mode = dashboard`) + campo de valor ao marcar "Convertido" — ver [04](./04-ciclo-de-vida-lead.md).
- Quando `client.status_update_mode = spreadsheet`: tabela em modo somente-leitura para status (indicar visualmente a origem `spreadsheet`).
- Exportação CSV rápida.

## Estado de leitura por cliente

O `status_update_mode` do cliente selecionado determina se a coluna de status da tabela CRM é editável ou somente leitura — buscar via `GET /clients/:id` junto com o restante da tela.
