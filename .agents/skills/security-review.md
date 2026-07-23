---
name: security-review
description: Checklist de revisão de segurança específico deste projeto — isolamento client_id, segredos de webhook, variáveis de ambiente, credenciais OAuth. Rodar antes de fechar qualquer fase que toque autenticação, segredo ou dado de cliente, e obrigatoriamente completa na Fase 10.
---

# Security Review

Checklist obrigatório, não sugestão. Rodar como último passo de `@qa-devops` antes de fechar qualquer fase que toque autenticação, segredo, webhook ou dado de cliente — e integralmente na Fase 10.

## 1. Isolamento por `client_id`

- [ ] Todo endpoint de negócio (exceto `GET /clients` e `/health`) tem o filtro `client_id` aplicado via Guard/Interceptor — não via `WHERE` manual espalhado em cada query (Artigo 6 da constituição).
- [ ] Teste manual: chamar um endpoint autenticado tentando acessar dado de um `client_id` diferente do escopo — deve falhar, não retornar vazio silenciosamente (vazio pode mascarar um filtro ausente).

## 2. Segredos de webhook

- [ ] `POST /webhooks/evolution` valida `EVOLUTION_WEBHOOK_SECRET` antes de enfileirar.
- [ ] `POST /webhooks/spreadsheet-status` valida `SPREADSHEET_WEBHOOK_SECRET` antes de enfileirar.
- [ ] Nenhum dos dois endpoints processa ou grava nada antes dessa validação.

## 3. Variáveis de ambiente

- [ ] `grep` no código-fonte (não só nos arquivos alterados na fase) por padrões de segredo hardcoded (chave de API, senha, token) — nenhum resultado fora de `.env.example`/exemplo comentado.
- [ ] `.env.example` contém **todas** as variáveis necessárias para rodar a aplicação, comentadas, sincronizado com o que o código de fato lê.

## 4. Credenciais OAuth (`oauth_credentials`)

- [ ] Token de acesso/refresh nunca aparece em log, resposta de API ou mensagem de erro exposta ao frontend.
- [ ] Erro 190 (token expirado, Meta) marca estado visível em `sync_runs`/`oauth_credentials` sem vazar o token em texto claro no registro do erro.

## 5. Rate limit / resiliência

- [ ] Sync de Meta Ads respeita `X-Business-Use-Case-Usage` com backoff antes do limite, evitando lockout da conta da agência.
- [ ] Webhooks nunca processam síncrono no controller (Artigo 7) — checar que nenhuma chamada bloqueante (DB, API externa) foi introduzida no handler do endpoint.

## 6. Dependências

- [ ] Rodar auditoria de dependências (`npm audit` ou equivalente do gerenciador de pacotes usado) nos dois workspaces (`api`, `web`) antes de fechar a Fase 10.

## Ao final

Se qualquer item falhar, a fase **não** é marcada como concluída — `@qa-devops` reporta o item falho com evidência concreta (comando rodado, output) e bloqueia até a correção. Na Fase 10, o resultado consolidado desta checklist vira parte do Implementation Plan de hardening final revisável pelo usuário.
