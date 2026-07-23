# Constituição — Connect Agro V2

**Versão:** 1.0.0
**Ratificada em:** 2026-07-23
**Última emenda:** 2026-07-23

> Fonte: consolidada a partir de [`implementation_plan.md`](../../implementation_plan.md) e [`docs/08-plano-de-desenvolvimento-harness.md`](../../docs/08-plano-de-desenvolvimento-harness.md). Em caso de conflito, este documento prevalece sobre qualquer plano, skill ou instrução de persona — nenhum agente pode contornar um artigo abaixo sem primeiro emendar esta constituição.

## Como usar este documento

Todo agente (persona) do Antigravity que trabalhar neste repositório — independente de estar em Fast Mode ou Planning Mode — deve carregar esta constituição como contexto sempre ativo. As fases de `/speckit.plan` e `/speckit.analyze` devem validar suas saídas contra estes artigos e marcar qualquer violação como **CRITICAL**.

---

## Artigo 1 — Spec primeiro

Nenhuma linha de código de um módulo é escrita antes de existir (ou ser atualizada) a spec correspondente em `/docs`. Uma tarefa sem spec de referência não é implementável — o primeiro passo é escrever ou apontar a spec, não o código.

**Por quê:** o projeto é uma reescrita completa do zero; sem esse trava, agentes autônomos tendem a improvisar contrato de dado e API, gerando divergência silenciosa entre módulos implementados por agentes/sessões diferentes.

## Artigo 2 — Divergência resolve-se na spec, não no código

Se a implementação encontrar um gap ou contradição em relação à spec, o trabalho **para**. A spec é corrigida primeiro (com o usuário, se a mudança afetar decisão de produto) — só então o código continua. A spec é a fonte da verdade, nunca o código já escrito.

## Artigo 3 — Dado real, nunca dummy

Todo teste roda contra Postgres/Redis reais localmente e, quando aplicável, contra as APIs reais (Meta Graph API, Evolution API, Google API) — incluindo o payload real que o n8n efetivamente encaminha (ver payloads de referência no `implementation_plan.md`). **Proibido** inserir dado dummy/fictício manualmente em teste como substituto de integração real.

**Como aplicar:** um agente que não conseguir acessar o serviço real (credencial ausente, ambiente não subido) deve parar e reportar o bloqueio — nunca substituir por mock silencioso e marcar a tarefa como concluída.

## Artigo 4 — Incrementos pequenos e verificáveis

Cada fase (0 a 10, ver [`08-plano-de-desenvolvimento-harness.md`](../../docs/08-plano-de-desenvolvimento-harness.md)) tem critério de pronto explícito. Uma fase não habilita a próxima até seu critério ser satisfeito e verificado — não apenas "implementado".

## Artigo 5 — Reversibilidade

Cada fase corresponde a um commit/PR isolado, permitindo rollback sem afetar fases anteriores já validadas. Nenhum agente deve misturar mudanças de mais de uma fase no mesmo commit/branch.

## Artigo 6 — Isolamento multi-cliente é não negociável

Toda query de leitura/escrita de dado de negócio (leads, insights, mensagens) **deve** ser filtrada por `client_id`, aplicado via Guard/Interceptor no NestJS em todo endpoint de negócio (exceções explícitas: `GET /clients`, `/health`). Isso não é uma feature — é invariante de segurança entre clientes da mesma agência.

**Nota de escopo:** isolamento é *dentro* de uma agência (multi-cliente). *Entre* agências parceiras não há multi-tenancy compartilhada — cada agência roda deploy próprio (banco, Redis, credenciais isolados), a partir deste repositório usado como template. Ver [`07-implantacao-multi-agencia.md`](../../docs/07-implantacao-multi-agencia.md).

## Artigo 7 — Webhook nunca processa síncrono

Todo endpoint de webhook (`/webhooks/evolution`, `/webhooks/spreadsheet-status`) enfileira a carga instantaneamente em Redis/BullMQ e responde HTTP 200 imediatamente. Workers processam de forma assíncrona. Processamento síncrono no controller é proibido — é o mecanismo de resiliência do sistema contra picos e falhas de dependência downstream.

## Artigo 8 — Zero Configuration no código

Toda informação sensível ou específica de ambiente é configurada exclusivamente via variável de ambiente — nunca hardcoded. Toda nova variável introduzida durante o desenvolvimento **deve** ser adicionada ao `.env.example` (comentada) no mesmo commit que a introduz. Nenhuma variável necessária pode ficar ausente desse arquivo.

## Artigo 9 — Stack fixa

Frontend **React + Vite**; Backend **NestJS + TypeScript**; banco **PostgreSQL**; filas **Redis + BullMQ**. Trocar qualquer peça dessa stack exige emenda explícita a esta constituição (bump de versão MAJOR), não uma decisão implícita durante implementação.

## Artigo 10 — Desktop only

Interface 100% otimizada para desktop/widescreen — sem breakpoints ou suporte mobile. Nenhuma decisão de UI deve sacrificar densidade de dados em nome de responsividade mobile.

## Artigo 11 — Telefone E.164 como identificador de matching

O telefone do lead, normalizado em E.164, é o identificador principal de matching entre webhook e banco. Qualquer nova fonte de dado de lead deve normalizar para esse formato antes de persistir ou comparar.

---

## Quality Gates (Definition of Done — toda fase)

Nenhuma fase é marcada concluída sem:

- [ ] Código segue a spec correspondente (ou a spec foi atualizada antes do código — Artigo 1/2)
- [ ] Testado contra serviços reais locais, sem dados fictícios (Artigo 3)
- [ ] Lint + type-check limpos
- [ ] Nenhum segredo hardcoded — tudo via variável de ambiente (Artigo 8)
- [ ] Filtro por `client_id` aplicado em toda query de dado de negócio (Artigo 6)
- [ ] Documentação (`/docs`) atualizada se o comportamento mudou

## Pontos de validação em aberto

Este projeto tem assunções registradas mas não confirmadas (payload exato do n8n, rótulos de status da planilha, mecanismo de acesso ao Drive, entre outras). Elas **não** são artigos desta constituição — são bloqueios ou riscos documentados em [`08-plano-de-desenvolvimento-harness.md § Pontos de validação em aberto`](../../docs/08-plano-de-desenvolvimento-harness.md#pontos-de-validação-em-aberto-consolidado). Um agente não deve tratá-las como decisão final sem confirmação explícita do usuário.

## Governança

Emendas a esta constituição seguem semver:

- **MAJOR:** remoção ou redefinição de um artigo existente (ex.: trocar peça da stack, mudar modelo de isolamento).
- **MINOR:** novo artigo ou seção adicionada.
- **PATCH:** clarificação de redação sem mudança de regra.

Toda emenda atualiza a data de "Última emenda" e deve ser justificada em uma linha logo abaixo do artigo alterado. Um agente não emenda esta constituição por conta própria — propõe a mudança e pausa para aprovação do usuário.
