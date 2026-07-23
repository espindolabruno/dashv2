# Connect Agro V2

Sistema de CRM e analytics para agências de marketing agro. Substitui controle manual de leads via planilha por ingestão automática via webhook (Evolution API/WhatsApp) + análise de Meta Ads, com dashboard widescreen.

> **Stack:** NestJS · React + Vite · PostgreSQL · Redis/BullMQ · Docker

---

## Pré-requisitos

| Ferramenta | Versão mínima |
|---|---|
| Docker | 24+ |
| Docker Compose | v2+ (plugin nativo) |
| Node.js | 20 LTS (apenas para desenvolvimento local sem Docker) |
| npm | 10+ |

---

## Instalação

```bash
# 1. Clone o repositório (ou use como template — ver docs/07-implantacao-multi-agencia.md)
git clone <url-do-repo> minha-agencia
cd minha-agencia

# 2. Configure as variáveis de ambiente
cp .env.example .env
# Edite .env com os valores reais do seu ambiente
```

---

## Configuração das Variáveis de Ambiente

Abra o arquivo `.env` e preencha **todas** as variáveis. As mínimas para subir localmente são:

```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=suasenha
POSTGRES_DB=connectagro
DATABASE_URL=postgresql://postgres:suasenha@postgres:5432/connectagro

REDIS_HOST=redis
REDIS_PORT=6379

JWT_SECRET=<gerado com: openssl rand -hex 64>

NODE_ENV=development
PORT=3000
APP_URL=http://localhost:3000
FRONTEND_URL=http://localhost:5173
BACKEND_URL=http://localhost:3000

INITIAL_ADMIN_EMAIL=admin@agencia.com
INITIAL_ADMIN_PASSWORD=SenhaSegura123
INITIAL_ADMIN_NAME=Administrador
```

Variáveis de integração (Meta Ads, Evolution API, Google Drive) são necessárias para as funcionalidades correspondentes — não para subir o ambiente base.

---

## Primeiro Deploy (Desenvolvimento Local)

```bash
# Sobe todos os serviços com hot-reload (usa docker-compose.override.yml automaticamente)
docker compose up --build

# Verificar saúde da API
curl http://localhost:3000/health
# → {"status":"ok"}

# Frontend disponível em: http://localhost:5173
```

---

## Deploy em Produção (EasyPanel / VPS)

```bash
# Sobe apenas com o compose principal (sem override de dev)
docker compose -f docker-compose.yml up --build -d

# Frontend servido pelo nginx na porta 80
# API disponível na porta 3000 (ou PORT configurado no .env)
```

Ver runbook completo de replicação para novas agências: [`docs/07-implantacao-multi-agencia.md`](./docs/07-implantacao-multi-agencia.md).

---

## Atualizações

```bash
git pull origin main
docker compose up --build -d
```

Migrations de banco são executadas automaticamente na inicialização da API (a partir da Fase 1).

---

## Backup

```bash
# Dump do banco
docker compose exec postgres pg_dump -U $POSTGRES_USER $POSTGRES_DB > backup_$(date +%Y%m%d).sql

# Backup do volume Redis (opcional — filas são efêmeras)
docker run --rm -v connectagro_redis_data:/data -v $(pwd):/backup alpine \
  tar czf /backup/redis_backup_$(date +%Y%m%d).tar.gz /data
```

---

## Restauração

```bash
# Restaurar banco
docker compose exec -T postgres psql -U $POSTGRES_USER $POSTGRES_DB < backup_YYYYMMDD.sql
```

---

## Estrutura das Pastas

```
.
├── api/               # Backend NestJS (TypeScript)
│   └── src/
│       ├── health/    # Health check endpoint
│       └── main.ts
├── web/               # Frontend React + Vite
│   └── src/
├── docs/              # Especificações técnicas (fonte da verdade)
├── .env.example       # Template de variáveis de ambiente
├── docker-compose.yml # Orquestração de serviços
└── README.md
```

---

## Como Adicionar Novos Módulos (Backend)

1. Criar pasta `api/src/<nome-do-modulo>/`
2. Gerar com CLI: `cd api && npx nest generate module <nome>`
3. Registrar no `AppModule`
4. **Toda query de dado de negócio deve filtrar por `client_id`** — ver constituição Artigo 6

---

## Como Configurar Novas Integrações

1. Adicionar variáveis de ambiente ao `.env.example` (comentadas)
2. Criar módulo NestJS correspondente em `api/src/`
3. Documentar a integração em `docs/` antes de codar (Artigo 1 da constituição)

---

## Documentação Técnica

| Doc | Conteúdo |
|---|---|
| [01-domain-model.md](./docs/01-domain-model.md) | Schema de dados completo |
| [02-integracao-meta-ads.md](./docs/02-integracao-meta-ads.md) | Integração Meta Ads |
| [03-integracao-whatsapp-evolution.md](./docs/03-integracao-whatsapp-evolution.md) | Webhook WhatsApp |
| [04-ciclo-de-vida-lead.md](./docs/04-ciclo-de-vida-lead.md) | Máquina de estados do lead |
| [05-backend-api-spec.md](./docs/05-backend-api-spec.md) | Endpoints e filas |
| [06-frontend-spec.md](./docs/06-frontend-spec.md) | Views e design system |
| [07-implantacao-multi-agencia.md](./docs/07-implantacao-multi-agencia.md) | Runbook multi-agência |
| [08-plano-de-desenvolvimento-harness.md](./docs/08-plano-de-desenvolvimento-harness.md) | Plano de fases |
