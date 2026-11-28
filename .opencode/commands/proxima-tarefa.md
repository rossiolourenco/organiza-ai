---
description: Indica a próxima (sub)tarefa do roadmap 4.0 e o próximo comando
agent: plan
---

Leia `docs/PROGRESS.md` deste repositório e `../organiza-ai-web/docs/financas/ROADMAP-4.0.md`.

1. Se o PROGRESS indicar tarefa em andamento ou próximo passo, ela tem prioridade.
2. Senão, ache a primeira tarefa ⬜ cujas dependências estão ✅ e que tem trabalho **neste repositório** (coluna Mobile). Lembre a ordem: `-api` antes de `-web` e `-mobile`.
3. Verifique a spec em `../organiza-ai-web/docs/specs/<ID>-*.md` e o status dela.
4. Responda: tarefa e sub-tarefa recomendadas e por quê; sem spec aprovada → peça para escrevê-la no organiza-ai-web (`/spec <ID>` lá); spec aprovada → `git switch -c feature/<ID>-<parte>` e `/feature <ID>-<parte>`. Se a sub-tarefa `-api` ainda não estiver ✅, diga que o mobile deve esperar.

Contexto do git:
!`git status --short && git log --oneline -5`
