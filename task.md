# Connect Agro V2 — Task Checklist

## Fase 0 — Fundação do Repositório (Concluída ✅)
- [x] Scaffold monorepo (`api/` + `web/`)
- [x] Docker Compose + `.env.example`
- [x] Execução e validação de `docker compose up --build`

---

## Fase 1 — Modelo de dados, migrações e sync de clientes via Drive (Concluída ✅)
- [x] `@architect` plano arquitetural aprovado
- [x] Instalação e configuração do Prisma ORM (v5.22.0) em `api/`
- [x] Criação do `prisma/schema.prisma` com as 8 entidades do modelo de domínio
- [x] Execução da migration inicial no PostgreSQL (`20260724035628_init`)
- [x] Implementação de `PrismaService` e `DatabaseModule`
- [x] Implementação do `InitialAdminSeedService` (criação automática do admin via env vars)
- [x] Implementação de `AuthModule` e `POST /auth/login`
- [x] Implementação de `TenantGuard` (Artigo 6 — isolamento por `client_id`)
- [x] Implementação do `GoogleDriveService` e `ClientsService.syncClientsFromDrive()`
- [x] Implementação do `ClientsController` (`GET /clients`)
- [x] Teste e validação do critério de pronto da Fase 1 (migration + seed admin + login JWT + drive sync)
- [x] Commit isolado `feat: fase-1 - modelo de dados Prisma, migrations PostgreSQL, seed do admin inicial e sync de clientes via Drive` (commit `573d5c8`)
