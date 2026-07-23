# Connect Agro V2 — Blueprint Oficial (Documento Mestre)

Guia mestre para construção do sistema do zero usando **Spec-Driven Development**. Ferramenta exclusiva para gestão interna de agências (single-user por agência, multi-cliente dentro da agência), substituindo o controle manual de leads via planilha por ingestão automática via webhook + CRM próprio, com a planilha ainda disponível como opção de atualização de status para clientes que preferem esse fluxo.

## Como usar este documento

1. Este arquivo é o **índice e a visão de produto**. As especificações detalhadas de cada área vivem em `/docs` e são a fonte da verdade para implementação.
2. **Nenhum código é escrito sem spec correspondente.** Se a implementação revelar um gap ou contradição em relação a uma spec, a spec é corrigida primeiro — só então o código continua. Ver [08-plano-de-desenvolvimento-harness.md](./docs/08-plano-de-desenvolvimento-harness.md) para o detalhamento desse processo, a ordem de execução por fases e o papel de cada tipo de subagente do harness.
3. Itens marcados com ⚠️ ao longo dos documentos são **pontos de validação em aberto** — assunções registradas para revisão, não decisões finais. Consolidados em [08 § Pontos de validação](./docs/08-plano-de-desenvolvimento-harness.md#pontos-de-validação-em-aberto-consolidado).
4. Os payloads reais de referência usados para desenhar os contratos de webhook estão na seção [Exemplos de Payload](#exemplos-de-payload-referência) deste arquivo — é a fonte de verdade sobre formato de dado, não os docs que os interpretam.

---

## 1. Arquitetura e Infraestrutura

- **Single-User (Agência):** apenas o gestor da agência usa o sistema.
- **Menu lateral de clientes:** sidebar expansível/recolhível, com a lista de clientes puxada de uma tabela no banco (`clients`). Essa tabela é atualizada automaticamente sempre que uma nova pasta é criada no Google Drive dentro do caminho especificado pela variável de ambiente `FOLDER_ID` (job `drive_folder_sync` — ver [01-domain-model.md](./docs/01-domain-model.md) e [05-backend-api-spec.md](./docs/05-backend-api-spec.md)).
- **Multi-cliente dentro da agência:** uma agência atende vários clientes (ex.: "Graomestre"). Cada cliente é isolado por `client_id`/`tenant_id` (Row-Level Security) na tabela `clients`, que guarda credenciais e IDs únicos (Ad Account ID, Pixel ID, Google Ads ID, etc.) — ver [01-domain-model.md](./docs/01-domain-model.md).
- **Replicação para agências parceiras:** cada agência parceira roda seu **próprio deploy isolado** (banco, Redis, credenciais próprias) a partir deste repositório usado como template — não é multi-tenant compartilhado entre agências. Ver [07-implantacao-multi-agencia.md](./docs/07-implantacao-multi-agencia.md).
- **Desktop Only (Widescreen):** sem suporte mobile. Interface 100% otimizada para desktop/widescreen, maximizando densidade de dados, múltiplos painéis lado a lado e tabelas extensas na mesma visualização.
- **Stack base:** React + Vite (Frontend) · NestJS + TypeScript (Backend) · PostgreSQL (banco) · Redis/BullMQ (filas).
- **Ecossistema Meta (modelo agência):** um único login OAuth2 (da agência) autoriza o acesso geral a todos os clientes/contas de anúncio Meta; o backend filtra as requisições com base no cliente selecionado.

Detalhamento completo do schema de dados: [01-domain-model.md](./docs/01-domain-model.md).

---

## 2. Ingestão de Dados e Webhooks (pontos críticos)

- **Substituição de planilhas como fonte de leads novos:** o sistema não lê mais leads do Excel. O NestJS recebe eventos de mensagem do WhatsApp via **Evolution API**, e os armazena no PostgreSQL. A planilha continua existindo, mas passa a servir apenas para **atualização de status** de leads já existentes, para os clientes que preferem esse fluxo (ver seção 3).
- **n8n como intermediário atual (documentado, não bloqueante):** hoje, tanto o webhook de mensagem do WhatsApp quanto o webhook de atualização de planilha passam por uma instância n8n existente (`n8n.connectagromkt.com.br`) antes de chegar ao backend novo. **Decisão:** o n8n permanece nesse caminho por enquanto. É candidato a simplificação futura (apontar as origens direto para o novo backend), não uma ação da v1. Ver [03-integracao-whatsapp-evolution.md](./docs/03-integracao-whatsapp-evolution.md).
- **Resiliência extrema:** o endpoint de webhook joga a carga instantaneamente numa fila **Redis/BullMQ** e responde HTTP 200. Workers processam o dado e salvam no PostgreSQL. Nunca processar de forma síncrona no controller.
- **Testes locais (regra do harness):** **proibido o uso de dados dummy/fictícios inseridos manualmente nos testes.** Todos os testes são executados consumindo a API local (`localhost`), batendo nos bancos reais e nas APIs reais — incluindo o payload real que o n8n efetivamente encaminha.
- **Matching de leads:** o telefone do lead (normalizado em E.164) é o identificador principal de matching entre webhook e banco. **Atenção:** mensagens originadas de anúncio podem sofrer de um bug conhecido do Evolution API/Baileys em que `remoteJid` chega ofuscado como `@lid` em vez do número real; a mitigação é uma cascata (usar `remoteJidAlt` primeiro, depois resolver via API do Evolution, depois fallback manual). Detalhamento completo: [03-integracao-whatsapp-evolution.md](./docs/03-integracao-whatsapp-evolution.md).
- **Dados brutos vindos do gerenciador de anúncios (Meta):** cliques no WhatsApp ("Conversas Iniciadas"), CPC, CPL, valor investido, alcance, entre outros. **Importante:** "Conversas Iniciadas" (métrica do Meta) e "Conversas Recebidas" (webhook, leads reais no banco) medem coisas diferentes — nem todo clique vira mensagem de fato. O CPL exibido no dashboard é calculado com base em leads reais do banco, não na métrica bruta do Meta. Detalhamento completo: [02-integracao-meta-ads.md](./docs/02-integracao-meta-ads.md).
- **Atribuição por lead:** a tabela CRM e as tabelas de Campanha/Conjunto/Criativo comparam dados Meta × Webhook na mesma linha, o que exige vincular cada lead à campanha/conjunto/anúncio de origem via referral/`ctwa_clid` capturado no webhook — **confirmado disponível** nos payloads reais de referência (ver abaixo). Detalhamento: [02](./docs/02-integracao-meta-ads.md) e [03](./docs/03-integracao-whatsapp-evolution.md).

---

## 3. Ciclo de Vida do Lead (Status)

Todo lead nasce com status **`em_análise`** (automático, via webhook) — o estado que hoje aparece quando o cliente não atualiza a planilha. A partir daí, a classificação é sempre **manual**: `lead`, `cliente em potencial`, `em negociação`, `proposta enviada`, `convertido` (sempre com valor financeiro obrigatório), `perdido`, `não respondeu`.

**Leads Qualificados** (etapa do funil da view Geral) não é um status novo — é calculado como a contagem de leads com status além de `lead` (`cliente em potencial`, `em negociação`, `proposta enviada` ou `convertido`).

A atualização manual de status acontece em um dos dois modos, **configurável por cliente**:

- **Dashboard próprio** — para clientes com mais facilidade digital, edição inline no CRM.
- **Planilha** — mantida para o cliente que prefere esse fluxo mais simples (ex.: cliente do segmento agro), chegando ao backend via webhook (Google Apps Script → n8n → backend), não por polling.

Cada cliente usa um modo por vez, evitando conflito sobre qual fonte é a verdade. Máquina de estados completa, mapeamento dos campos reais do webhook de planilha e regras de transição: [04-ciclo-de-vida-lead.md](./docs/04-ciclo-de-vida-lead.md).

---

## 4. Especificação do Dashboard (Widescreen Experience)

Design clean e moderno, com **tema claro e escuro** (toggle dia/noite), usando ApexCharts esticados e detalhados para telas grandes. Todo o dashboard é **interativo**: gráficos e tabelas se comunicam (ex.: clicar numa campanha filtra automaticamente os dados de conjuntos e criativos daquela campanha). Filtro de data padrão: **últimos 7 dias**, dinâmico — clicar numa data específica mostra os dados daquele dia. Especificação completa de componentes e ordem de implementação por view: [06-frontend-spec.md](./docs/06-frontend-spec.md).

### A. Cabeçalho e Controles

Menu lateral de clientes (sidebar via Drive) · Seletor de datas avançado com comparação de período (PoP).

### B. Visão Geral (`Geral`)

- Cards de KPI: Conversas Iniciadas (API Meta), Conversas Recebidas (API Evolution), Compras (API Meta/Pixel), Investimento Total (API Meta) com CPL médio.
- Evolução diária de leads (linha/área), eixo temporal detalhado.
- Participação de canais (Instagram/Facebook/Google), dispositivos (Desktop vs Mobile), sistemas (Android, iOS, Web).
- Funil de leads: **Meta Ads → Conversas → Leads → Leads Qualificados → Compras**.
- Mapa de calor dia × hora.
- Variação de CPL vs Investimento, Compras vs Investimento, Compras vs Leads.

### C. Análise de Campanhas e Criativos ("gerenciador de anúncios") (`Campaign`)

- Top Campanhas por volume.
- Tabela de **Campanhas**: Campanha, Status, Investimento, Conversas, Leads, Leads Qualificados, Compras, CPL, CPC, CTR, Engajamento, Alcance, Impressões, Frequência, Orçamento, Data de Início. Clicar no nome abre modal com o detalhe da campanha.
- Tabela de **Conjuntos**: mesmas colunas, escopo de conjunto, com modal de detalhe.
- Tabela de **Criativos**: mesmas colunas, escopo de criativo, com modal de detalhe.
- Comparador Drag & Drop widescreen em 3 slots (A, B, C) — Cliques, Spend, Conversas e CPL lado a lado — **os slots são arrastáveis entre si**.
- Análise de vídeo avançada por criativo: Hook Rate (3s), Hold Rate (15s) e curva de retenção ultra-detalhada.

### D. Análise de Leads e CRM (`Leads`)

- Ranking de UTMs: Criativo, Copy e Conjunto (visualização simultânea ou troca rápida).
- Tabela CRM hiper-densa (data-grid profissional), comparando dados Meta com dados do banco (webhooks) na mesma linha, com exportação rápida em CSV.

---

## 5. Backend / API

Módulos NestJS, endpoints, filas BullMQ e variáveis de ambiente específicas do backend: [05-backend-api-spec.md](./docs/05-backend-api-spec.md).

---

## 6. Plano de Desenvolvimento (Spec-Driven + Harness)

Ordem de execução por fases (0 a 10), papel de cada tipo de subagente do harness (Explore / Plan / implementação direta), critério de pronto por fase e checklist global de Definition of Done: **[08-plano-de-desenvolvimento-harness.md](./docs/08-plano-de-desenvolvimento-harness.md)**.

---

## Exemplos de Payload (Referência)

Fonte de verdade para o formato de dado real que chega ao sistema, hoje via n8n. Usados em [03-integracao-whatsapp-evolution.md](./docs/03-integracao-whatsapp-evolution.md) e [04-ciclo-de-vida-lead.md](./docs/04-ciclo-de-vida-lead.md).

### Webhook Evolution API (lead de tráfego pago Meta Ads)

```json
[
  {
    "headers": {
      "host": "n8n.connectagromkt.com.br",
      "user-agent": "axios/1.13.2",
      "content-type": "application/json"
    },
    "params": {},
    "query": {},
    "body": {
      "event": "messages.upsert",
      "instance": "Graomestre",
      "data": {
        "key": {
          "remoteJid": "558197081639@s.whatsapp.net",
          "remoteJidAlt": "558197081639@s.whatsapp.net",
          "fromMe": false,
          "id": "AC8666DD3F170E2FD4B47BDF1BAA977E",
          "participant": "",
          "addressingMode": "lid"
        },
        "pushName": "IRMÃO NALDO! DEUS É FIEL",
        "status": "DELIVERY_ACK",
        "message": {
          "messageContextInfo": {
            "threadId": [],
            "deviceListMetadata": {
              "senderKeyIndexes": [],
              "recipientKeyIndexes": [],
              "receiverAccountType": 1,
              "recipientKeyHash": "<BYTE_ARRAY_REMOVIDO>",
              "recipientTimestamp": { "low": 1783083905, "high": 0, "unsigned": true }
            },
            "deviceListMetadataVersion": 2,
            "messageSecret": "<BYTE_ARRAY_REMOVIDO>"
          },
          "conversation": "Olá! Tenho interesse em negociar minha safra de feijão com vocês"
        },
        "contextInfo": {
          "mentionedJid": [],
          "groupMentions": [],
          "statusAttributions": [],
          "conversionSource": "FB_Ads",
          "conversionData": "<ARRAY_COM_CENTENAS_DE_BYTES_REMOVIDO>",
          "conversionDelaySeconds": 2,
          "externalAdReply": {
            "title": "Faça sua cotação agora",
            "body": "Garantimos fornecimento contínuo sem ruptura de estoque...",
            "mediaType": 2,
            "thumbnailUrl": "https://...",
            "mediaUrl": "https://www.facebook.com/reel/1217707093774435/",
            "thumbnail": "<JPEG_EM_BYTE_ARRAY_REMOVIDO (~1500 bytes)>",
            "sourceType": "ad",
            "sourceId": "52529499895939",
            "sourceUrl": "https://www.instagram.com/p/DXJ8dXEjAHm/",
            "containsAutoReply": false,
            "renderLargerThumbnail": true,
            "showAdAttribution": true,
            "ctwaClid": "...",
            "clickToWhatsappCall": true,
            "adContextPreviewDismissed": false,
            "sourceApp": "instagram",
            "automatedGreetingMessageShown": true,
            "greetingMessageBody": "Oi! Como podemos ajudar?",
            "disableNudge": false,
            "originalImageUrl": "https://...",
            "wtwaAdFormat": false
          },
          "entryPointConversionSource": "ctwa_ad",
          "entryPointConversionApp": "instagram",
          "entryPointConversionDelaySeconds": 1,
          "trustBannerAction": 4294967295,
          "ctwaSignals": "all,all",
          "ctwaPayload": "<ARRAY_DE_BYTES_REMOVIDO (payload do Click-to-WhatsApp)>"
          /* ...demais campos continuam normalmente... */
        }
      }
    }
  }
]
```

### Webhook de atualização de status via planilha (Google Sheets → Apps Script → n8n)

```json
[
  {
    "headers": {
      "host": "n8n.connectagromkt.com.br",
      "user-agent": "Mozilla/5.0 (compatible; Google-Apps-Script; beanserver; +https://script.google.com; id: UAEmdDd8_4bN1kAkh-hjhJWG23zufTw2E3A)",
      "content-length": "358",
      "accept-encoding": "gzip, deflate, br",
      "content-type": "application/json",
      "x-forwarded-for": "34.116.28.128",
      "x-forwarded-host": "n8n.connectagromkt.com.br",
      "x-forwarded-port": "443",
      "x-forwarded-proto": "https",
      "x-forwarded-server": "65bcfb0e1744",
      "x-real-ip": "34.116.28.128"
    },
    "params": {},
    "query": {},
    "body": {
      "evento": "Lead",
      "event_id": "5511953422698_1784095047926",
      "timestamp": "2026-07-15T05:57:27.926Z",
      "telefone": 5511953422698,
      "valor": null,
      "ctwa_clid": "AfgrUDPW5KaFt3Ps9yT3B2lC_P7CFz_hO6v0lyeZA0_Brx1xrhXZrQ4q9QUMZUp7426DJ8UyQ5qmH6nsouHhmSyqZLYVBxcq8WaDgo7q7bbFfzHii6zOceDRN_wn6sMgMz420JQ",
      "campanha": "BE - [LEADS] [WHATSAPP] [COMERCIALIZACAO] VENDAS B2B- MAR26"
    },
    "webhookUrl": "https://n8n.connectagromkt.com.br/webhook/graomestre_get_event",
    "executionMode": "production"
  }
]
```

---

# Deploy e Distribuição

A arquitetura do projeto deve permitir **implantação simples, rápida e reproduzível**, priorizando ambientes autogerenciados. Runbook completo de replicação para agências parceiras: [07-implantacao-multi-agencia.md](./docs/07-implantacao-multi-agencia.md).

## Objetivos

- Deploy em poucos minutos.
- Zero dependência de configurações manuais no código.
- Configuração totalmente baseada em variáveis de ambiente.
- Compatibilidade total com EasyPanel + GitHub.

## Plataforma de Deploy

O projeto deve ser compatível nativamente com:

- EasyPanel
- Docker
- Docker Compose
- GitHub (repositório principal, usado como template por agência — ver [07](./docs/07-implantacao-multi-agencia.md))

Fluxo padrão de deploy, sem necessidade de alterações no código-fonte:

```
GitHub → EasyPanel → Build → Deploy
```

## Variáveis de Ambiente

Toda configuração sensível ou específica de ambiente **deve obrigatoriamente** ser feita via variáveis de ambiente, nunca com valores fixos no código.

### Banco

- `DATABASE_URL`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `POSTGRES_DB`

### Redis

- `REDIS_HOST`
- `REDIS_PORT`
- `REDIS_PASSWORD`

### JWT

- `JWT_SECRET`

### Aplicação

- `APP_URL`
- `FRONTEND_URL`
- `BACKEND_URL`
- `NODE_ENV`
- `PORT`

### Google

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`
- `FOLDER_ID` — pasta raiz no Drive cujas subpastas viram `clients` (ver [01](./docs/01-domain-model.md))

### Meta

- `META_APP_ID`
- `META_APP_SECRET`
- `META_ACCESS_TOKEN`

### Evolution API

- `EVOLUTION_API_URL`
- `EVOLUTION_API_KEY`
- `EVOLUTION_WEBHOOK_SECRET` — segredo para validar `POST /webhooks/evolution` (ver [05](./docs/05-backend-api-spec.md))
- `SPREADSHEET_WEBHOOK_SECRET` — segredo para validar `POST /webhooks/spreadsheet-status` (ver [05](./docs/05-backend-api-spec.md))

### IA

- `ANTHROPIC_API_KEY`

### GitHub

- `GITHUB_TOKEN` (quando necessário)

### Outras integrações

Toda nova integração adicionada durante o desenvolvimento deve ter sua própria variável de ambiente claramente documentada aqui.

## Arquivo `.env.example`

O projeto deve conter obrigatoriamente um arquivo `.env.example` com **todas** as variáveis necessárias para execução da aplicação, devidamente comentadas. Nenhuma variável necessária pode ficar ausente desse arquivo.

```env
DATABASE_URL=
POSTGRES_USER=
POSTGRES_PASSWORD=
POSTGRES_DB=

REDIS_HOST=
REDIS_PORT=
REDIS_PASSWORD=

JWT_SECRET=

APP_URL=
FRONTEND_URL=
BACKEND_URL=
NODE_ENV=
PORT=

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=
FOLDER_ID=

META_APP_ID=
META_APP_SECRET=
META_ACCESS_TOKEN=

EVOLUTION_API_URL=
EVOLUTION_API_KEY=
EVOLUTION_WEBHOOK_SECRET=
SPREADSHEET_WEBHOOK_SECRET=

ANTHROPIC_API_KEY=

INITIAL_ADMIN_EMAIL=
INITIAL_ADMIN_PASSWORD=
INITIAL_ADMIN_NAME=
```

## Configuração Inicial

Na primeira execução do sistema deve existir um mecanismo simples de configuração inicial, via variáveis de ambiente ou processo automatizado de seed:

- Usuário administrador inicial
- Senha inicial
- Nome da agência
- URL pública da aplicação (quando necessário)

```env
INITIAL_ADMIN_EMAIL=admin@empresa.com
INITIAL_ADMIN_PASSWORD=SenhaSegura123
INITIAL_ADMIN_NAME=Administrador
```

Caso o usuário administrador ainda não exista, o sistema deve criá-lo automaticamente durante a inicialização.

## Documentação

Todo o projeto deve possuir documentação clara para instalação, contendo no mínimo:

- Pré-requisitos
- Instalação
- Configuração das variáveis de ambiente
- Primeiro deploy
- Atualizações
- Backup
- Restauração
- Estrutura das pastas
- Como adicionar novos módulos
- Como configurar novas integrações

## Filosofia

A aplicação segue o princípio de **Zero Configuration no código**: toda informação específica do ambiente é configurada exclusivamente via variáveis de ambiente, tornando o projeto portátil, reproduzível e facilmente implantável em qualquer servidor compatível com Docker, especialmente o EasyPanel.

---

## Índice de Documentação Detalhada

| Doc | Conteúdo |
|---|---|
| [01-domain-model.md](./docs/01-domain-model.md) | Schema de dados completo (entidades, relacionamentos, isolamento por `client_id`) |
| [02-integracao-meta-ads.md](./docs/02-integracao-meta-ads.md) | Campos da Insights API, distinção Conversas Iniciadas × Recebidas, CPL/CPMC, atribuição por lead, sync |
| [03-integracao-whatsapp-evolution.md](./docs/03-integracao-whatsapp-evolution.md) | Fluxo do webhook, papel do n8n, bug `@lid`, captura de referral/`ctwa_clid` |
| [04-ciclo-de-vida-lead.md](./docs/04-ciclo-de-vida-lead.md) | Máquina de estados do lead, "Leads Qualificados", modo dual dashboard/planilha |
| [05-backend-api-spec.md](./docs/05-backend-api-spec.md) | Módulos NestJS, endpoints, filas BullMQ |
| [06-frontend-spec.md](./docs/06-frontend-spec.md) | Views, componentes, design system, interatividade |
| [07-implantacao-multi-agencia.md](./docs/07-implantacao-multi-agencia.md) | Runbook de replicação para agências parceiras |
| [08-plano-de-desenvolvimento-harness.md](./docs/08-plano-de-desenvolvimento-harness.md) | Ordem de fases, papel dos subagents, Definition of Done, pontos de validação consolidados |

## Próximos Passos

> [!IMPORTANT]
> Revise os 8 documentos em `/docs`, em especial os itens ⚠️ marcados como "ponto de validação" — o mais urgente é confirmar, no workflow real do n8n, o payload exato que ele encaminha para o novo backend (bloqueia o início da Fase 2). Os demais pontos (mapeamento de rótulos de status da planilha, nomes de campos da Insights API, mecanismo de acesso ao Drive) podem ser resolvidos durante as fases correspondentes. Lista completa: [08 § Pontos de validação](./docs/08-plano-de-desenvolvimento-harness.md#pontos-de-validação-em-aberto-consolidado).
>
> Depois disso, a Fase 0 (fundação do repositório) pode começar seguindo [08-plano-de-desenvolvimento-harness.md](./docs/08-plano-de-desenvolvimento-harness.md).
