---
name: fase
description: Orquestra a execução de uma fase do plano de desenvolvimento (0–10) descrito em docs/08-plano-de-desenvolvimento-harness.md, encadeando as personas corretas com os gates de aprovação da constituição. Comando — /fase <numero>.
---

# /fase <numero>

Orquestrador único para as 11 fases do projeto — não duplica o conteúdo de cada fase, sempre lê a definição atual em `docs/08-plano-de-desenvolvimento-harness.md` para não divergir da spec conforme ela evolui (Artigo 2 da constituição).

## Passos

1. **Ler a fase.** Abrir `docs/08-plano-de-desenvolvimento-harness.md` e extrair, para a fase `<numero>`: objetivo, spec(s) de referência, papel do agente indicado (se houver) e critério de pronto. Se a fase não existir no documento, parar e reportar — não inventar objetivo.

2. **Checar bloqueios.** Verificar na seção "Pontos de validação em aberto" do mesmo documento se algum item bloqueante ainda não foi resolvido para esta fase (ex.: payload real do n8n bloqueia a Fase 2). Se houver bloqueio não resolvido, parar e pedir confirmação ao usuário antes de prosseguir — não assumir a resposta mais provável.

3. **Decisão arquitetural?** Se a fase envolve escolha estrutural não trivial (ORM, desenho de fila, contrato de agregação, estrutura de módulo novo), acionar `@architect` em **Planning Mode**. Pausar e aguardar aprovação explícita do usuário sobre o Implementation Plan antes de qualquer código.

4. **Código já existente?** Se a fase toca módulo criado em fase anterior (Fase 1 em diante), acionar a skill `repo-research` antes de editar.

5. **Rotear para a(s) persona(s) de implementação**, conforme o domínio da fase:
   - Backend/schema/filas → `@backend-engineer`
   - Integração Meta Ads → `@integrations-specialist` + skill `meta-ads-integration`
   - Integração WhatsApp/Evolution → `@integrations-specialist` + skill `evolution-webhook-parsing`
   - Frontend/views → `@frontend-engineer` + skill `dataviz-charts` antes de qualquer decisão de cor
   - Empacotamento/deploy (Fase 9) → `@qa-devops`

   Fases sem dependência entre si podem rodar em paralelo (até o limite de 5 agentes simultâneos do Antigravity) — mas nunca abrir a próxima fase numérica antes do critério de pronto da atual estar satisfeito (Artigo 4).

6. **Fechar a fase.** Acionar `@qa-devops` para validar, com evidência real (não afirmação): o critério de pronto específico da fase (passo 1) **e** o checklist de Quality Gates da constituição. Para fases que tocam segredo/autenticação/dado de cliente, rodar a skill `security-review` completa.

7. **Walkthrough.** Gerar o artifact de resumo: o que foi feito, o que ficou pendente ou marcado ⚠️, qual doc de `/docs` foi atualizado (se algum), e qual é a próxima fase elegível. Se algo na spec precisou ser corrigido durante a implementação, isso aparece aqui explicitamente (Artigo 2) — não como nota de rodapé.

## Regra dura

Nenhum passo deste workflow pula a etapa de spec (Artigo 1). Se, ao ler a fase no passo 1, a spec referenciada não existir ou estiver desatualizada em relação ao que está sendo pedido, o workflow para no passo 1 — a primeira ação correta é sinalizar isso, nunca improvisar a implementação a partir da lacuna.
