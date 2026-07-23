# Fase 0 — Fundação do Repositório

## Raiz do monorepo
- [x] `.gitignore`
- [x] `.env.example`
- [x] `docker-compose.yml`
- [x] `docker-compose.override.yml`
- [x] `README.md`

## Backend (`api/`)
- [x] `api/Dockerfile`
- [x] `api/package.json`
- [x] `api/tsconfig.json`
- [x] `api/tsconfig.build.json`
- [x] `api/nest-cli.json`
- [x] `api/.eslintrc.js`
- [x] `api/.prettierrc`
- [x] `api/src/main.ts`
- [x] `api/src/app.module.ts`
- [x] `api/src/health/health.controller.ts`
- [x] `api/src/health/health.module.ts`

## Frontend (`web/`)
- [x] `web/Dockerfile`
- [x] `web/package.json`
- [x] `web/tsconfig.json`
- [x] `web/tsconfig.node.json`
- [x] `web/vite.config.ts`
- [x] `web/.eslintrc.js`
- [x] `web/index.html`
- [x] `web/src/main.tsx`
- [x] `web/src/App.tsx`
- [x] `web/src/App.css`

## Validação final
- [ ] `npm install` em `api/` sem erros
- [ ] `npm install` em `web/` sem erros
- [ ] `docker compose up --build` sobe 4 serviços
- [ ] `GET /health` retorna `{"status":"ok"}`
- [ ] Frontend acessível na porta 5173
- [ ] Commit `feat: fase-0 — scaffold monorepo`
