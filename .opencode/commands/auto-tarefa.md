---
description: "Modo autônomo: executa uma sub-tarefa -mobile inteira — plano, código, testes, revisão, wrap-up e commit local. Uso: /auto-tarefa F0-T04-mobile"
agent: autonomo
---

Sub-tarefa: **$ARGUMENTS** (tarefa = ID sem `-mobile`; fase = prefixo `F<n>`).

Branch atual:
!`git branch --show-current`

Siga a seção **"Modo autônomo"** do `AGENTS.md`. Não pergunte nada a ninguém. Etapas:

0. A branch precisa ser `feature/$ARGUMENTS` (modo script) ou `fase/<fase>` (modo Desktop; aí pule a etapa 4, que o orquestrador faz); a spec `../organiza-ai-web/docs/specs/<tarefa>-*.md` precisa estar
   "Aprovada" e a parte `-api` concluída no roadmap web. Se algo faltar, grave o bloqueio e pare.
1. **Plano.** Siga os passos 2 a 4 de `.opencode/commands/feature.md`; grave o plano em `.auto/plano.md`. Não espere aprovação.
2. **Implementação** em passos, com testes (Jest) após cada passo, usando o contrato da seção 8 da spec.
3. **Testes:** critérios de aceite da parte mobile, estados de carregamento/erro (Problem Details: `message`, `code`, `errors`), formatação pt-BR dos valores vindos da API.
4. **Revisão.** Chame o `reviewer`; se a tarefa for de risco, também o `security-auditor`. Corrija achados bloqueantes/altos (no máximo 2 rodadas). Veredito final em `.auto/revisao.md`.
5. **Gate:** `npm run verify`, até 3 rodadas de correção.
6. **Wrap-up:** passos 2 a 4 de `.opencode/commands/wrap-up.md` neste repositório (o roadmap web é atualizado depois pelo script).
7. **Commit** local (Conventional Commits pt-BR, `Refs <tarefa>`), conferindo `git status`. **Não faça push.**
8. Grave `.auto/pr.md` (modelo `.github/pull_request_template.md`, se existir) e `.auto/resultado.json` =
   `{"status":"concluida","subtarefa":"$ARGUMENTS","titulo":"feat(financas): ...","risco":true}`.

**Bloqueio:** pare, não faça commit e grave `.auto/resultado.json` =
`{"status":"bloqueio","subtarefa":"$ARGUMENTS","motivo":"...","o_que_falta":"...","opcoes":["..."]}`.
