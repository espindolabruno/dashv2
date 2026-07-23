---
name: repo-research
description: Mapeia convenções já existentes no repositório (estrutura de módulos, padrões de nomenclatura, decisões arquiteturais já tomadas) antes de propor ou implementar qualquer mudança em código já existente. Usar sempre que a tarefa toca código de uma fase anterior já implementada — nunca na Fase 0 (repositório ainda vazio).
---

# Repo Research

Equivalente ao papel "Explore" do harness original deste projeto: antes de qualquer plano ou implementação que toque código já existente, mapear o que já existe evita reinvenção e inconsistência de padrão dentro do próprio repositório.

## Quando acionar

A partir da Fase 1 (inclusive), sempre que a tarefa:
- adicionar um módulo NestJS num domínio que já tem módulos irmãos implementados;
- adicionar um worker BullMQ quando outro worker já existe;
- adicionar um componente/view de frontend quando o design system (Fase 5) já foi estabelecido;
- tocar em qualquer arquivo que não foi criado pela própria tarefa atual.

Não acionar na Fase 0 — não há convenção prévia a mapear em repositório vazio.

## Procedimento

1. **Estrutura.** Listar a árvore de diretórios do domínio afetado (`apps/api/src/<dominio>`, `apps/web/src/<view>`, etc.) — não assumir a partir da spec, ler o que existe de fato.
2. **Convenção de nomenclatura.** Comparar nomes de arquivo, classe, variável de ambiente e endpoint já usados em módulos irmãos recém-implementados. Seguir o padrão vigente, não introduzir um novo.
3. **Decisões já tomadas.** Verificar se a decisão que a tarefa atual precisaria tomar (ORM, biblioteca de validação, padrão de DTO, estrutura de pasta de teste) já foi decidida em outro módulo — reusar, não redecidir.
4. **Reportar antes de agir.** Resumir o que foi encontrado (convenções, decisões, armadilhas conhecidas) antes de `@architect` planejar ou qualquer persona de implementação escrever código. Se a tarefa contradiz uma convenção já estabelecida, sinalizar isso explicitamente — não seguir em frente silenciosamente.

## Não fazer

- Não usar esta skill para auditar qualidade ou segurança (isso é `security-review`).
- Não reescrever convenções existentes "porque tem jeito melhor" sem antes propor a mudança e pausar para aprovação — mudar um padrão já estabelecido é uma decisão de `@architect`, não uma correção incidental durante implementação.
