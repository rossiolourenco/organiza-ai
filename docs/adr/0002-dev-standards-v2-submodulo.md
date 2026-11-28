# ADR 0002: dev-standards v2.0.0 como submódulo Git

- **Status:** Aceito — substitui o mecanismo de cópia controlada do ADR-0001 (o restante do ADR-0001 continua valendo)
- **Data:** 2026-11-24
- **Decisores:** dono do produto

## Contexto

O app usa uma cópia da v1 do dev-standards validada por fingerprint, com caminho absoluto da máquina no gate. O módulo Finanças precisa da v2.0.0 (permissões do OpenCode, skills `ds-*`, `PROGRESS.md`, Problem Details, regras financeiras), na mesma versão usada pelo `organiza-ai-web` (ADR-0010 de lá).

## Decisão

- Submódulo `dev-standards/` na tag `v2.0.0`; remover `SOURCE.md`, `FINGERPRINT`, `MANIFEST.sha256` e a verificação por caminho absoluto no `scripts/verify-premium.sh`; o gate confere a tag registrada no `STACK.md`.
- `dev-standards/PROJECT-SCOPE.md` migra para `docs/DEV-STANDARDS-SCOPE.md`.
- `opencode.json` → `opencode.jsonc` do boilerplate v2. CI com `submodules: recursive`.

## Alternativas consideradas

| Alternativa | Prós | Contras | Motivo do descarte |
|---|---|---|---|
| Cópia v2 + fingerprint | Mecanismo atual | Atualização manual; caminho absoluto | Submódulo recomendado e igual ao web |
| Manter v1 | Zero esforço | Sem as regras novas | Insuficiente |

## Consequências

- Positivas: mesma versão do framework nos dois repositórios; gate portável.
- Negativas / débito técnico assumido: clonar com `--recurse-submodules`.
- O que fica mais difícil de mudar depois desta decisão? Nada relevante.

## Regras para o agente de IA

- Nunca editar arquivos dentro de `dev-standards/`.

## Referências

- `../organiza-ai-web/docs/adr/0010-dev-standards-v2-submodulo.md`
