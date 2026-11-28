# Progresso — Organiza Aí Mobile

_Última atualização: 2026-11-28_

> Modelo: `dev-standards/00-bootstrap/progress-template.md`. Lido no início de toda sessão e atualizado no fim
> (`/wrap-up`). Backlog: `../organiza-ai-web/docs/financas/ROADMAP-4.0.md`.

## Estado atual
- Fase/marco: versão 3.3.1-rc.2 (publicação pendente). Módulo Finanças especificado (PRD, regras, modelo, ADRs); nenhum código financeiro ainda.
- Funcionando: módulo Tarefas completo; dev-standards v2.0.0 como submódulo, com gate e CI atualizados (F0-T01 mobile validada localmente).
- Incompleto: primeira execução do CI com o checkout do submódulo privado; build assinado/publicação.

## Em andamento
- [ ] Nenhuma — próximo passo concreto: revisar o diff da F0-T01, commitar/abrir PR e acompanhar a primeira execução do `CI Mobile`.

## Próximas tarefas
1. Commit/PR da F0-T01-mobile e primeira execução do CI (secret `DEV_STANDARDS_TOKEN` já criado no repositório).
2. Publicar o 3.3.1 nas lojas (pré-requisito).
3. Upgrade do Expo SDK (P0 do 3.4, advisories) antes da F0-T04.
4. F0-T04-mobile — seletor de módulo (depois da F0-T03 na API).

## Decisões recentes
| Data | Decisão | Registro |
|---|---|---|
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
- Atualização do `ROADMAP-4.0.md` e do status da spec no `organiza-ai-web` fica a cargo do responsável (repositório não editado nesta tarefa).

## Notas para a próxima sessão
- Ciclo: `/proxima-tarefa` → `/spec` (no web) → `/feature <ID>-<parte>` → `/testar` → `/review` → `/wrap-up`. Ordem das partes: API → Web → Mobile.
- F0-T01-mobile: `npm run verify` full verde em 2026-11-28 (13 suítes, 59 testes; export Web/iOS/Android). Sem commit/push.
- Primeira execução do `CI Mobile` pendente; o secret `DEV_STANDARDS_TOKEN` já existe no repositório.
- O `../organiza-ai-web` não foi editado nesta tarefa.
