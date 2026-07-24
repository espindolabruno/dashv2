# Operação do Antigravity — Runbook

> Referência prática de como operar o Antigravity neste projeto: execução de fases, pausa/retomada, e troca de conta em caso de limite de uso. Não é uma spec de produto (isso vive em `/docs`) — é um guia para quem está do lado humano do teclado.

---

## 1. Execução das fases — `/fase <numero>` não encadeia sozinho

O workflow [`.agents/workflows/fase.md`](./workflows/fase.md) executa **uma fase por vez**, de propósito, com gates de pausa (`@architect` pausa pra aprovação, `@qa-devops` bloqueia sem evidência real de Definition of Done — ver [`.specify/memory/constitution.md`](../.specify/memory/constitution.md) Artigos 4/5).

**Importante:** esses gates são instrução em markdown pro modelo seguir, não uma trava técnica dura. Em modo **Autopilot**, com um prompt tipo "implementa as fases 0 a 10", o agente pode tentar simplesmente continuar sem parar nos gates.

Como garantir o comportamento pretendido:
- Rodar `/fase 0`, esperar terminar, revisar o Walkthrough, `git commit`, só então `/fase 1`.
- Preferir **Agent-assisted** ou **Review-driven** a Autopilot puro, principalmente nos pontos que acionam `@architect`.
- Nunca dar um prompt "faz tudo" — cada fase é uma invocação separada, uma de cada vez.

---

## 2. Pausar e retomar depois (sair do PC)

O Antigravity persiste sessão/conversa e estado de trabalho server-side, com histórico retomável (`/resume` no CLI; no app, reabrir o workspace mostra as conversas anteriores).

Regras práticas:
- **Pra parar:** botão Stop / `Cmd·Ctrl+.`, nunca force-kill. Ele espera a tool call em andamento terminar antes de parar — nenhum arquivo fica truncado no meio da escrita.
- **Depois de parar:** `git status` pra ver o que ficou sem commit. Descartar qualquer coisa pela metade que não corresponda a um passo realmente concluído.
- **Ponto seguro pra pausar de propósito:** logo depois que `@qa-devops` fecha uma fase com o DoD satisfeito e o commit feito (Artigo 5 — cada fase é um commit isolado). Pausar no meio de uma fase é mais arriscado, porque tem estado não commitado.
- **Por que isso é seguro aqui:** a fonte de verdade está em `/docs`, `constitution.md` e nos commits — não na memória da conversa. Mesmo perdendo a sessão, uma conversa nova consegue retomar do zero lendo o estado real do repo (é o ponto central de Spec-Driven Development: a conversa é descartável, os arquivos não são).

---

## 3. Trocar de conta ao bater limite diário/semanal

**Risco documentado:** existe um bug relatado no Antigravity CLI (issue #163) em que trocar de modelo/conta **no meio de uma tarefa em andamento** faz a nova sessão perder todo o contexto — instrução original, comandos já rodados, progresso da tarefa. Especialmente perigoso se havia uma operação destrutiva em andamento (rebase, delete, etc.).

Procedimento seguro:

1. **Nunca trocar de conta no meio de um `/fase`.** Só trocar na fronteira entre fases, depois do `@qa-devops` fechar e o commit estar feito.
2. Se o limite bater no meio de uma fase sem aviso:
   - Stop (não Ctrl+C bruto)
   - `git status` / `git diff` pra ver exatamente o que mudou
   - Commit explícito como WIP (`git commit -am "WIP fase N: <o que já foi feito>"`, sem fingir que a fase terminou)
   - Só então trocar de conta
3. **Troca de conta:** usar o seletor de conta nativo do Antigravity (sign out / sign in com a segunda conta Google) — caminho suportado oficialmente. Evitar plugins de terceiros de pool de múltiplas contas (ex. `opencode-antigravity-auth`): manipulam token de auth do Google fora do fluxo oficial pra esticar quota, o que é zona cinzenta de ToS e risco de conta suspensa sem necessidade.
4. Como o estado real do projeto vive em git/`/docs`/`.agents`, e não na conta — a conta é só "quem paga pelos tokens" — reabrir o mesmo workspace com a segunda conta continua exatamente de onde os arquivos pararam. O que se perde é só a memória da conversa, recomposta rodando o mesmo `/fase N` de novo (é idempotente, lê sempre do estado atual do repo).
5. **Atenção ao ciclo de quota:** desde março/2026 o plano Pro passou de refresh de 5h pra **refresh semanal**, e bater o teto semanal pode travar por até 168h. A segunda conta não é só "espera 5 horas" — pode ser a única saída pra continuar naquela semana.

---

## Fontes

- [Google Antigravity Usage Limits & Rate Limits 2026](https://antigravity.im/limits)
- [Google Antigravity's rate limits are changing amid 'incredible' demand — Android Central](https://www.androidcentral.com/apps-software/ai/google-antigravitys-rate-limits-are-changing-amid-incredible-demand)
- [Google AI Pro – Antigravity quota shows multi-day lockouts instead of 5-hour reset — Google AI Developers Forum](https://discuss.ai.google.dev/t/google-ai-pro-antigravity-quota-shows-multi-day-lockouts-instead-of-5-hour-reset/130202)
- [Google Antigravity Blog: Changes to Antigravity Plans](https://antigravity.google/blog/changes-to-antigravity-plans)
- [Sessions & conversation history, Antigravity CLI — neurals](https://neurals.ca/tech/gemini/antigravity/conversation-history/)
- [Google Antigravity Docs — Managing Conversations](https://antigravity.google/docs/cli/conversations)
- [Stopping an Antigravity Agent Mid-Run — Antigravity Lab](https://antigravitylab.net/en/articles/agents/antigravity-agent-mid-run-interrupt-recovery)
- [Session loses conversation context after quota exhaustion and switching to another model — GitHub Issue #163](https://github.com/google-antigravity/antigravity-cli/issues/163)
- [Feature Request: Multi-Account Support — Google AI Developers Forum](https://discuss.ai.google.dev/t/feature-request-multi-account-support-work-personal/127162)

*Nota: limites de uso e comportamento de sessão do Antigravity mudam com frequência (o próprio histórico acima mostra várias mudanças de política em poucos meses). Revalidar antes de confiar cegamente se já fizer tempo desde 2026-07-23.*
