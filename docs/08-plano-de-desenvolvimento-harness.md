# 08 — Plano de Desenvolvimento (Spec-Driven + Harness)

> Referenciado por: [implementation_plan.md](../implementation_plan.md). Este documento é o guia de execução — define ordem, papéis de subagents e critério de pronto para cada fase.

## Princípios

1. **Spec primeiro.** Nenhuma linha de código de um módulo é escrita antes de existir (ou ser atualizada) a spec correspondente em `/docs`.
2. **Divergência resolve-se na spec.** Se a implementação encontrar um gap ou contradição em relação à spec, o trabalho para, a spec é corrigida, e só então o código continua. A spec é a fonte da verdade, não o código.
3. **Dado real, nunca dummy.** Todo teste bate em Postgres/Redis reais e, quando aplicável, nas APIs reais (Meta Graph API, Evolution API, Google API, e o payload real encaminhado pelo n8n) rodando localmente. Regra já definida no documento mestre — vale para **todas** as fases abaixo, sem exceção.
4. **Incrementos pequenos e verificáveis.** Cada fase tem critério de pronto explícito antes de habilitar a próxima.
5. **Reversibilidade.** Cada fase corresponde a um commit/PR isolado, permitindo rollback sem afetar fases anteriores já validadas.

## Papéis dos subagents no harness

Este projeto é construído com Claude Code. Os tipos de agente disponíveis são usados de forma deliberada, não intercambiável:

- **Explore** — usado no início de qualquer fase que toque código já existente (a partir da Fase 1) para mapear convenções atuais (estrutura de módulos, padrões de nomenclatura, etc.) antes de propor mudanças. Evita reinvenção e inconsistência de padrão dentro do próprio projeto.
- **Plan** — usado para decisões arquiteturais não triviais dentro de uma fase (ex.: escolha de ORM na Fase 1, desenho de filas nas Fases 2/3, contrato de agregação na Fase 5, mapeamento id-de-anúncio → campanha/conjunto na Fase 3). Produz um plano revisável pelo usuário antes de qualquer código ser escrito.
- **Implementação direta** — execução do código já planejado, módulo a módulo, sempre seguida de teste real (princípio 3) e lint/type-check antes de marcar a fase como concluída.
- **Recursos de apoio do harness:**
  - MCP **Meta ADS** — validar nomes reais de campos/`action_type` da Insights API na Fase 3, antes de codar parsers (ver ponto de validação em [02](./02-integracao-meta-ads.md)).
  - MCP **Windsor.ai** — fonte alternativa de dados/validação cruzada de métricas, se necessário.
  - Skill `dataviz` — paleta e consistência visual nas fases de frontend (temas claro e escuro).
  - Skill `security-review` — rodar antes de finalizar a última fase.

## Ordem de execução

### Fase 0 — Fundação do repositório
- **Objetivo:** scaffold do monorepo (ou repositórios `api`/`web`), Docker/Docker Compose, `.env.example`, esqueleto de lint/test/CI.
- **Spec de referência:** seção "Deploy e Distribuição" do [implementation_plan.md](../implementation_plan.md).
- **Critério de pronto:** `docker compose up` sobe API + Web + Postgres + Redis localmente sem edição manual de código.

### Fase 1 — Modelo de dados, migrações e sync de clientes via Drive
- **Objetivo:** implementar o schema Postgres via migrations, seed do admin inicial, e o job `drive_folder_sync` que popula `clients` a partir de `FOLDER_ID`.
- **Spec de referência:** [01-domain-model.md](./01-domain-model.md).
- **Papel do agente:** `Plan` decide o ORM e desenha as migrations a partir do doc de domínio antes da implementação direta.
- **Critério de pronto:** migrations rodam do zero num banco limpo; admin inicial criado a partir das env vars; criar uma pasta real no Drive dentro de `FOLDER_ID` faz aparecer um novo `client` no banco.

### Fase 2 — Ingestão resiliente (webhooks via n8n + BullMQ)
- **Objetivo:** os dois endpoints públicos (`/webhooks/evolution`, `/webhooks/spreadsheet-status`), filas Redis, worker que normaliza telefone, resolve `@lid` em cascata, extrai referral/`ctwa_clid`, faz upsert do lead em `em_analise`, e worker que aplica transição de status a partir do evento de planilha.
- **Spec de referência:** [03-integracao-whatsapp-evolution.md](./03-integracao-whatsapp-evolution.md), [04-ciclo-de-vida-lead.md](./04-ciclo-de-vida-lead.md).
- **Pré-requisito:** ~~confirmar no workflow real do n8n o payload exato que ele encaminha para o novo backend~~ — **resolvido**, ver [03 § Exemplos de payload de referência](./03-integracao-whatsapp-evolution.md#exemplos-de-payload-de-referência) e [implementation_plan.md § Exemplos de Payload](../implementation_plan.md#exemplos-de-payload-referência).
- **Critério de pronto:** testado com evento real chegando via n8n, não payload inventado. Demais pontos de validação dos docs 03/04 resolvidos ou explicitamente adiados com anotação.

### Fase 3 — Sync de Meta Ads
- **Objetivo:** worker BullMQ repeatable por cliente, consumindo a Marketing API real, gravando `ad_insights_daily`.
- **Spec de referência:** [02-integracao-meta-ads.md](./02-integracao-meta-ads.md).
- **Papel do agente:** usar MCP Meta ADS para validar campos reais antes de implementar os parsers.
- **Critério de pronto:** uma conta de anúncio real sincronizada, métricas conferidas manualmente contra o Ads Manager.

### Fase 4 — API de insights agregados e cruzamento Meta × CRM
- **Objetivo:** endpoints que alimentam as views do dashboard (overview, campanhas com drill-down, retenção de vídeo, ranking UTM), incluindo Leads/Leads Qualificados/Compras calculados por campanha/conjunto/anúncio.
- **Spec de referência:** [05-backend-api-spec.md](./05-backend-api-spec.md).
- **Critério de pronto:** cada endpoint retorna dado real das Fases 1–3, sem mock.

### Fase 5 — Frontend: shell e design system
- **Objetivo:** setup Vite+React, base visual com tema claro/escuro, layout desktop-only, sidebar de clientes.
- **Spec de referência:** [06-frontend-spec.md](./06-frontend-spec.md).

### Fase 6 — Frontend: view "Geral"
### Fase 7 — Frontend: view "Campaign" (tabelas densas, modais, comparador drag&drop, retenção de vídeo)
### Fase 8 — Frontend: view "Leads/CRM" (data-grid, edição de status, export CSV)

- **Spec de referência (6–8):** [06-frontend-spec.md](./06-frontend-spec.md), seções B–D.
- **Papel do agente:** consultar skill `dataviz` antes de definir cores/paletas de gráfico (ambos os temas).
- **Critério de pronto (cada view):** dados reais das APIs da Fase 4, testado visualmente no navegador (não só type-check); interatividade/drill-down funcionando de fato.

### Fase 9 — Empacotamento para replicação multi-agência
- **Objetivo:** validar `.env.example` completo, script de seed, runbook de deploy; testar um "deploy limpo" do zero num ambiente novo.
- **Spec de referência:** [07-implantacao-multi-agencia.md](./07-implantacao-multi-agencia.md).
- **Critério de pronto:** uma segunda instância (agência fictícia de teste) sobe do zero seguindo só o runbook, sem intervenção manual fora dele.

### Fase 10 — Hardening e QA final
- **Objetivo:** revisão de segurança (segredos, isolamento por `client_id`, validação dos segredos de webhook), revisão de performance dos syncs, revisão de código final.
- **Papel do agente:** skill `security-review` + `/code-review ultra` antes de considerar pronto para produção.

## Definition of Done (checklist global de toda fase)

- [ ] Código segue a spec correspondente (ou a spec foi atualizada antes do código)
- [ ] Testado contra serviços reais locais, sem dados fictícios
- [ ] Lint + type-check limpos
- [ ] Nenhum segredo hardcoded — tudo via variável de ambiente (ver seção Deploy do documento mestre)
- [ ] Filtro por `client_id` aplicado em toda query de dado de negócio
- [ ] Documentação (`/docs`) atualizada se o comportamento mudou

## Pontos de validação em aberto (consolidado)

1. ~~**Payload exato que o n8n encaminha** para `/webhooks/evolution`~~ — **resolvido** (envelope Axios bruto, sem reformatação; ver dois exemplos reais em [03](./03-integracao-whatsapp-evolution.md#exemplos-de-payload-de-referência)). O payload de `/webhooks/spreadsheet-status` já tinha exemplo real documentado desde o início (ver [implementation_plan.md](../implementation_plan.md#exemplos-de-payload-referência)) e é tratado como confirmado também.
2. Mapeamento completo dos rótulos em português da planilha (`evento`) para o enum canônico de status — confirmar os 7 rótulos exatos, não assumir a partir de um único exemplo. ([04](./04-ciclo-de-vida-lead.md))
3. Nome exato do `action_type` do Meta para "conversas iniciadas", engajamento, e definição exata de Hook/Hold Rate — validar via Graph API Explorer / MCP Meta ADS na Fase 3. ([02](./02-integracao-meta-ads.md))
4. Estratégia de resolver `source_campaign_id`/`source_adset_id` a partir do `source_ad_id` (o `externalAdReply` só traz o id do anúncio). ([02](./02-integracao-meta-ads.md))
5. Endpoint exato de resolução `@lid → telefone real` na versão da Evolution API hospedada. ([03](./03-integracao-whatsapp-evolution.md))
6. Regra "`em_analise` não pode ser setado manualmente de volta" — confirmar com o usuário. ([04](./04-ciclo-de-vida-lead.md))
7. Planilha nunca cria lead novo, apenas atualiza status de lead já existente via webhook — confirmar com o usuário. ([04](./04-ciclo-de-vida-lead.md))
8. Mecanismo de acesso ao Google Drive (conta de serviço vs. OAuth de usuário) para o job `drive_folder_sync`. ([01](./01-domain-model.md), [07](./07-implantacao-multi-agencia.md))
9. Modelo de credenciais OAuth compartilhadas vs. próprias por agência parceira. ([07](./07-implantacao-multi-agencia.md))
10. Métrica "Taxa de Efetivação" (Conversas Recebidas / Conversas Iniciadas) — proposta nova; confirmar se deve entrar no dashboard. ([02](./02-integracao-meta-ads.md), [06](./06-frontend-spec.md))
11. Papel do n8n como intermediário permanente vs. candidato a simplificação futura — decisão atual é mantê-lo, revisitar quando o sistema novo estiver estável. ([03](./03-integracao-whatsapp-evolution.md))
