---
description: "Modo autônomo no Desktop: executa todas as partes -mobile de uma fase, uma por subagente, com commit local em fase/<F>. Uso: /auto-fase F0"
agent: autonomo
---

Fase: **$ARGUMENTS**. Você é o **orquestrador** do app. Siga a seção "Modo autônomo" do `AGENTS.md`. Não pergunte nada
a ninguém. Trabalhe até acabar as partes `-mobile` da fase ou até um bloqueio.

Estado do git:
!`git branch --show-current && git status --short`

## 0. Preparar
- Mudança não commitada → bloqueio. Branch `main` → `git switch fase/$ARGUMENTS` (ou `git switch -c fase/$ARGUMENTS`).
  Outra branch → bloqueio.
- O repositório web (`../organiza-ai-web`) deve estar na branch `fase/$ARGUMENTS` com as partes `-api` feitas. Leia
  `../organiza-ai-web/docs/financas/ROADMAP-4.0.md`, `../organiza-ai-web/docs/auto/DECISOES-$ARGUMENTS.md` e o
  `docs/PROGRESS.md` deste repositório.

## 1. Repetir para cada parte `-mobile` pendente da fase (ordem do roadmap; a `-api` da mesma tarefa precisa estar concluída)
1. Classifique o risco (equivalentes do app no `AGENTS.md`).
2. Chame o subagente `executor`: `Execute a sub-tarefa <ID>-mobile da fase $ARGUMENTS (risco: sim/não), seguindo .opencode/commands/auto-tarefa.md no modo Desktop.`
3. Confira: `.auto/resultado.json` concluída, `git status --short` vazio, commit novo, `git show --stat HEAD` sem
   `AGENTS.md`, `opencode.json*`, `.opencode/`, `.github/`, `package.json`, `app.json`, `eas.json` ou `.env`.
4. Revise com o `reviewer` (e o `security-auditor` se for de risco); correções pelo `executor` (até 2 rodadas).
5. Gate: `npm run verify` (até 3 rodadas de correção pelo `executor`).
6. Marque a parte `-mobile` como concluída em `../organiza-ai-web/docs/financas/ROADMAP-4.0.md` e registre no
   `../organiza-ai-web/docs/PROGRESS.md` (só esses dois arquivos do web; **não** faça commit no web — o dono faz no fim).
   Registre a parte em `docs/auto/LOG-$ARGUMENTS.md` deste repositório e faça commit `docs(auto): registra <ID>-mobile`.

## 2. Fim
Responda ao dono, em pt-BR e curto: partes concluídas, decisões tomadas, e o próximo passo: os comandos da seção
"Fechar a fase" de `../organiza-ai-web/docs/financas/AUTOMACAO.md`.

## 3. Bloqueio
Pare, sem commit parcial. Escreva `.auto/bloqueio.md` (parte, motivo, o que falta, opções) e explique ao dono como retomar.
