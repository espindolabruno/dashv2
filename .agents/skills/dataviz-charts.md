---
name: dataviz-charts
description: Procedimento e regras não-negociáveis para qualquer gráfico do dashboard (ApexCharts, tema claro/escuro) — forma do gráfico, cor por função, contraste/acessibilidade, marks, interatividade. Usar antes de implementar qualquer componente de visualização nas Fases 5-8.
---

# Dataviz Charts

Adaptado do método de visualização de dados usado no planejamento deste projeto. Cor vem **por último** — a maioria dos gráficos ruins escolhe cor primeiro.

## Procedimento, nesta ordem

1. **Escolher a forma pelo trabalho do dado**, não por preferência estética: magnitude, identidade, polaridade, número único (KPI card), variação no tempo. Às vezes a resposta certa é um stat tile, não um gráfico. Ver `06-frontend-spec.md` para o mapeamento de cada view do dashboard.
2. **Atribuir cor pela função:** categórica (identidade — Meta/Google/Instagram, campanhas), sequencial (magnitude — mapa de calor dia×hora), divergente (polaridade — variação de CPL), status (estado — lead qualificado/perdido). Ordem fixa de matiz categórica, nunca ciclada arbitrariamente entre re-renders.
3. **Validar contraste e distinguibilidade antes de shippar.** Este projeto não tem o validador automatizado (`validate_palette.js`) disponível no ambiente Antigravity — a verificação é manual: checar contraste WCAG AA texto/fundo em ambos os temas, e confirmar que pares de cor adjacentes na paleta categórica são distinguíveis para daltonismo (ferramenta online de simulação, ou construir a paleta a partir de uma ferramenta de geração colorblind-safe já validada, em vez de escolher hex à mão).
4. **Marks e espaçamento:** traços finos, pontas de dado arredondadas ancoradas na baseline, linhas de 2px, marcadores ≥8px, gap de superfície entre segmentos empilhados e barras adjacentes, rótulos diretos seletivos (nunca um número em cada ponto).
5. **Interatividade por padrão:** crosshair+tooltip em linha/área, tooltip por marca em barra/ponto/célula — o dashboard é descrito como "todo interativo" (clicar numa campanha filtra conjuntos/criativos), então a camada de hover não é opcional. Alvo de clique maior que a marca visual.
6. **Passe final de acessibilidade:** legenda sempre presente para ≥2 séries (nenhuma para série única — o título já nomeia), tabela alternativa disponível para dados densos, tema escuro validado como seu próprio conjunto de passos a partir das mesmas rampas — não um filtro automático invertendo o tema claro.
7. **Renderizar e olhar de fato no navegador** antes de marcar como pronto — o passo 3 valida cor, não colisão de rótulo, geometria ou overflow em tela widescreen real.

## Não-negociáveis (aplicam-se em qualquer paleta escolhida)

- **Nunca eixo duplo** (dois eixos Y numa mesma área de plotagem). Duas métricas de escala diferente → dois gráficos, small multiples, ou indexação a uma base comum. Isso vale especialmente para "Variação de CPL vs Investimento" e "Compras vs Investimento" — não resolver com dual-axis.
- **Cor segue a entidade, nunca o rank.** Um filtro que muda a contagem de séries (ex.: filtrar por campanha) não pode repintar as séries sobreviventes.
- **Sequencial = um matiz, claro→escuro. Divergente = dois matizes + neutro no meio.** Nunca arco-íris; nunca um matiz colorido no ponto central de uma escala divergente.
- **Texto usa tokens de texto, nunca a cor da série.** Valores e rótulos ficam em tinta primária/secundária/muted; a marca colorida ao lado carrega a identidade.
- **Cores de status são reservadas** (bom/atenção/grave/crítico — ex.: badges de status do lead) e nunca reaproveitadas como "série 4" de um gráfico; sempre acompanhadas de ícone + rótulo, nunca só cor.

## Aplicação específica deste dashboard

- Toggle dia/noite (tema claro/escuro) é requisito de produto, não incremental — qualquer paleta definida na Fase 5 precisa dos dois conjuntos desde o início, não um "depois adicionamos dark mode".
- Comparador drag & drop de 3 slots (A/B/C): cada slot precisa de uma cor de identidade estável mesmo quando o conteúdo do slot muda (arrastar entre slots não deve trocar a cor associada à posição).
- Funil (Meta Ads → Conversas → Leads → Leads Qualificados → Compras) é sequencial por natureza — não usar paleta categórica nele.
