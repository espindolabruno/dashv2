# 07 — Implantação para Agências Parceiras

> Referenciado por: [implementation_plan.md](../implementation_plan.md) · Executado na Fase 9 do [plano de desenvolvimento](./08-plano-de-desenvolvimento-harness.md).

## Modelo escolhido (decisão confirmada)

**Deploy isolado por agência**, a partir do mesmo repositório-template — não é multi-tenant compartilhado entre agências. Cada agência tem seu próprio banco, seu próprio Redis, suas próprias credenciais. O conceito de `tenant_id`/RLS descrito em [01-domain-model.md](./01-domain-model.md) existe **dentro** do deploy de uma agência (para isolar os *clientes* dela), não entre agências.

## Checklist de onboarding de nova agência

1. Usar o repositório como template (GitHub "Use this template" ou fork).
2. Provisionar infraestrutura: novo projeto EasyPanel (ou stack Docker Compose), novo PostgreSQL, novo Redis.
3. Preencher `.env` a partir de `.env.example` (ver seção "Deploy e Distribuição" do [implementation_plan.md](../implementation_plan.md)) com credenciais **próprias** da agência: Meta App/Business Manager, acesso ao Drive, instância Evolution API/número de WhatsApp, e `FOLDER_ID` apontando para a pasta raiz de clientes desta agência no Drive.
4. Definir `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD` / `INITIAL_ADMIN_NAME` — o admin é criado automaticamente no primeiro boot.
5. Rodar migrations + seed inicial.
6. Confirmar que o job `drive_folder_sync` populou os `clients` a partir das subpastas de `FOLDER_ID`; completar manualmente os campos que o Drive não fornece (ad account id, pixel id, `integration_slug`, `status_update_mode` — dashboard ou planilha).
7. Configurar a instância Evolution (por agência ou por cliente, conforme o caso) e, enquanto o n8n permanecer como intermediário (ver [03](./03-integracao-whatsapp-evolution.md#papel-do-n8n-decisão-confirmada--documentar-não-bloquear)), configurar o workflow do n8n desta agência para encaminhar para `<BACKEND_URL>/webhooks/evolution` e `<BACKEND_URL>/webhooks/spreadsheet-status`.
8. Smoke test: disparar uma mensagem real de teste no WhatsApp e confirmar que o lead aparece como `em_analise`; confirmar que o sync do Meta Ads populou `ad_insights_daily`.
9. Entregar acesso ao dashboard.

## Credenciais compartilhadas vs. próprias

- **Acesso ao Google Drive:** se implementado via conta de serviço (ver ponto de validação em [01](./01-domain-model.md)), cada agência usa sua própria conta de serviço ou uma compartilhada com permissão apenas na pasta `FOLDER_ID` daquela agência — mais simples que OAuth de usuário, sem tela de consentimento por agência.
- **Meta App/Business Manager:** cada agência **deve** ter seu próprio, pois o acesso às contas de anúncio é vinculado à conta de negócios Meta de cada agência — não é compartilhável.
- Se uma agência exigir isolamento total (compliance), criar também credenciais Google próprias e dedicadas — tratar como opção, não padrão.
- **n8n:** enquanto permanecer como intermediário ([03](./03-integracao-whatsapp-evolution.md)), cada agência precisa de seu próprio workflow/instância n8n (ou de um workspace isolado dentro de uma instância compartilhada) apontando para o backend correto.

> ⚠️ **Ponto de validação:** confirmar com o usuário o mecanismo definitivo de acesso ao Drive (serviço vs. OAuth) e se o n8n de cada agência é instância própria ou workspace compartilhado, antes de fechar o runbook definitivo.

## Backup / Restauração

Reaproveitar o mecanismo já previsto na seção "Deploy e Distribuição" do documento mestre (dump agendado do Postgres). Documentar comando exato de `pg_dump`/restore quando a Fase 9 for executada.
