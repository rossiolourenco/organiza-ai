# Progresso — Organiza Aí Mobile

_Última atualização: 2026-11-29_

> Modelo: `dev-standards/00-bootstrap/progress-template.md`. Lido no início de toda sessão e atualizado no fim
> (`/wrap-up`). Backlog: `../organiza-ai-web/docs/financas/ROADMAP-4.0.md`.

## Estado atual
- Fase/marco: versão 3.3.1-rc.2 (publicação pendente). Módulo Finanças: **F0-T04-mobile concluída**; **F0-T08-mobile
  implementada e com a rodada 1 de revisão/auditoria corrigida** (formatação/leitura de dinheiro em centavos, data sem
  fuso, Problem Details, os campos `CampoDinheiro`/`CampoData` e o parser compartilhado `problem-details.ts`) —
  pendente do gate e do commit (ver "Em andamento").
- Funcionando: módulo Tarefas completo; dev-standards v2.0.0 como submódulo, com gate e CI atualizados; seletor de
  módulo lê `GET /api/modulos` uma vez por sessão (falha fechada) e lembra o último módulo por aparelho.
- Incompleto: primeira execução do CI com o checkout do submódulo privado; build assinado/publicação; telas
  financeiras reais (Fase 1).

## Em andamento
- [ ] F0-T08-mobile: código, testes e docs prontos — `src/domain/financas/` (`dinheiro`, `data`, `problema-api`),
  `src/features/financas/` (`CampoDinheiro`, `CampoData`), `src/services/problem-details.ts` e `src/services/api.ts`
  (`ApiError.code/campos` + `message` só em 4xx). **Gate (`npm run verify`) e commit não executados** neste executor
  (shell negado); `.auto/resultado.json` = `concluida` com nota "gate pelo orquestrador".

## Próximas tarefas
1. Rodar o gate da F0-T08-mobile (`npm run typecheck`, `lint`, `test -- --silent`, `npm run verify` full) e commitar
   (Conventional Commits, `Refs F0-T08`); depois revisão (`reviewer` + `security-auditor`) pelo orquestrador.
2. Concluir a revisão da F0-T04-mobile (branch `fase/F0`), abrir PR e acompanhar a primeira execução do `CI Mobile`
   (secret `DEV_STANDS_TOKEN` já criado).
3. Publicar o 3.3.1 nas lojas (pré-requisito).
4. Upgrade do Expo SDK (P0 do 3.4, advisories) — **pendência fora do escopo da F0-T04**, registrada abaixo.
5. F0-T09 e telas financeiras reais (Fase 1), consumindo `formatarCentavos`/`lerCentavos`/`traduzirErroApi` e os campos.

## Decisões recentes
| Data | Decisão | Registro |
|---|---|---|
| 2026-11-29 | F0-T08 mobile: domínio em `src/domain/financas/`; campos controlados; sem `aria-invalid` no RN (alerta + borda); colar×digitar reconstruído no `onChangeText`; `ApiError.code/campos` em 4xx; gate/commit pendentes (shell negado) | `docs/auto/DECISOES-F0.md` (D42–D49) |
| 2026-11-29 | F0-T08 mobile (rodada 1): seleção/digitação (`onSelectionChange`), ref `valorEmitido` no `CampoData`, `message` só em 4xx, parser em `src/services/problem-details.ts`, moeda sem allowlist, `decimal-pad`, chave de campo sanitizada | `docs/auto/DECISOES-F0.md` (D50–D58) |
| 2026-11-29 | F0-T08 mobile (gate): classificação por edição de 1 caractere no `CampoDinheiro` + `lerCentavos` com o texto completo da colagem (colagem inválida/símbolo de outra moeda não alteram o valor) | `docs/auto/DECISOES-F0.md` (D59) |
| 2026-11-29 | F0-T04 mobile: seletor no cabeçalho via `Segmented`/`headerExtra`; guard em `/financas` redireciona para `/home`; serviço `financas.ts` com `modulos()` (timeout 5 s); preferência `organiza-modulo-ativo` | `docs/auto/DECISOES-F0.md` (D21–D29) |
| 2026-11-29 | F0-T04 mobile (rodada 1 de revisão): leitura única por valores estáveis, corrida preferência×escolha, selecionado pela rota, acessibilidade do seletor, 401→`expire`, guard neutro | `docs/auto/DECISOES-F0.md` (D30–D39) |
| 2026-11-28 | F0-T01 mobile: gate confere a tag do submódulo, `opencode.jsonc` substitui `opencode.json` e o CI faz checkout recursivo (validado localmente) | ADR-0002 (mobile) |
| 2026-11-24 | Finanças na stack existente, monólito modular, lançamento 4.0 com feature flag | ADR-0002 (web) |
| 2026-11-24 | Nomes em português | ADR-0004 (web) |
| 2026-11-24 | Espaço financeiro (`espaco_id`) | ADR-0005 (web) |
| 2026-11-24 | Isolamento código + RLS | ADR-0006 (web) |
| 2026-11-24 | Problem Details compatível em toda a API | ADR-0007 (web) |
| 2026-11-24 | dev-standards v2.0.0 como submódulo | ADR-0010 (web), ADR-0002 (mobile) |
| 2026-11-24 | Seletor de módulo Tarefas \| Finanças | ADR-0011 (web), ADR-0003 (mobile) |
| 2026-11-20 | Edição de lançamentos com auditoria; `HALF_UP`; sobra na 1ª parcela; RN-030 próxima fatura | ADR-0008, ADR-0009 (web) |

## Pendências e riscos conhecidos
- Usuário do PostgreSQL de produção sem privilégio de dono/sem BYPASSRLS antes de ligar Finanças (ADR-0006).
- Política de privacidade e termos precisam mencionar dados financeiros antes do 4.0.
- ID do modelo DeepSeek no `opencode.jsonc`.
- O `CI Mobile` com o novo checkout (`submodules: recursive`, `fetch-depth: 0`, token) ainda não foi executado; a validação da F0-T01 foi local.
- Upgrade do Expo SDK (P0 do 3.4, advisories) — **pendência registrada, fora do escopo da F0-T04** (a spec não a lista como dependência; nenhum `npx expo install`/upgrade foi feito nesta tarefa).
- Atualização do `ROADMAP-4.0.md` e do status da spec no `organiza-ai-web` fica a cargo do responsável (repositório não editado nesta tarefa).

## Notas para a próxima sessão
- Ciclo: `/proxima-tarefa` → `/spec` (no web) → `/feature <ID>-<parte>` → `/testar` → `/review` → `/wrap-up`. Ordem das partes: API → Web → Mobile.
- F0-T01-mobile: `npm run verify` full verde em 2026-11-28 (13 suítes, 59 testes; export Web/iOS/Android). Sem commit/push.
- F0-T04-mobile: commit `06f6822` (implementação) e commit de correções da rodada 1; `npm run verify` full verde em
  2026-11-29 (16 suítes, 83 testes — 24 novos em `modulos`, `moduloProvider` e `financas`; `navigation.test.tsx`
  mantido verde com o mock de `/api/modulos` refletindo o contrato normal; export Web/iOS/Android).
- No teste de navegação, o `fetch` mockado devolve `{tarefas:true,financas:false}` para `/api/modulos`; o caso de
  corpo inválido (falha fechada) é coberto em `tests/modulos.test.ts` (`lerModulos`).
- Limitação aceita: dentro de Finanças > Perfil não há seletor/"Voltar" próprios (volta pela aba Resumo) — ver D38.
- Primeira execução do `CI Mobile` pendente; o secret `DEV_STANDARDS_TOKEN` já existe no repositório.
- F0-T08-mobile: entregue em `src/domain/financas/` (`dinheiro`, `data`, `problema-api`), `src/features/financas/`
  (`CampoDinheiro`, `CampoData`) e `src/services/problem-details.ts`; `src/services/api.ts` popula `ApiError.code/campos`
  e usa `message` só em 4xx. Testes novos: `tests/{dinheiro,data,problema-api}.test.ts` +
  `tests/{campo-dinheiro,campo-data}.test.tsx` + casos em `tests/api.test.ts`. Rodada 1 corrigida (D50–D58).
  **Gate e commit não rodados** neste executor (shell negado); `.auto/resultado.json` = `concluida` com nota "gate
  pelo orquestrador" — rodar `npm run verify` e commitar com `Refs F0-T08`. Divergências vs web: D43–D45, D47, D48.
- `normalizeServer` em `src/services/api.ts` é código morto pré-existente (D55) — não mexer nesta tarefa.
- O `../organiza-ai-web` não foi editado nesta tarefa.
