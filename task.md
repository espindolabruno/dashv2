# Connect Agro V2 — Task Checklist

## Fase 0 — Fundação do Repositório (Concluída ✅)
- [x] Scaffold monorepo (`api/` + `web/`)
- [x] Docker Compose + `.env.example`
- [x] Execução e validação de `docker compose up --build`

---

## Fase 1 — Modelo de dados, migrações e sync de clientes via Drive (Em Planejamento ⏳)
- [x] `@architect` plano arquitetural aprovado
- [ ] Instalação e configuração do Prisma ORM em `api/`
- [ ] Criação do `prisma/schema.prisma` com as 8 entidades do modelo de domínio
- [ ] Execução da migration inicial no PostgreSQL (`npx prisma migrate dev`)
- [ ] Implementação de `PrismaService` e `DatabaseModule`
- [ ] Implementação do `InitialAdminSeedService` (criação automática do admin via env vars)
- [ ] Implementação de `AuthModule` e `POST /auth/login`
- [ ] Implementação de `TenantGuard` (Artigo 6 — isolamento por `client_id`)
- [ ] Implementação do `GoogleDriveService` e `ClientsService.syncClientsFromDrive()`
- [ ] Implementação do `ClientsController` (`GET /clients`)
- [ ] Teste e validação do critério de pronto da Fase 1
- [ ] Commit isolado `feat: fase-1 - modelo de dados, migrations e sync de clientes`
