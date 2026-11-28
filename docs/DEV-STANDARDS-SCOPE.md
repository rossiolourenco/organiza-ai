# Escopo de aplicação do dev-standards — Mobile

O framework completo é mantido no submódulo `dev-standards/` (tag registrada no `STACK.md`) para
reprodutibilidade. A seleção abaixo define o que é carregado pelo `opencode.jsonc`, o que entra sob
demanda pelas skills `ds-*`/`organiza-*` e o que é consultado nas tarefas deste projeto.

| Arquivo | Aplicação |
|---|---|
| `AI-GUIDELINES.md` | Obrigatório — sempre carregado pelo `opencode.jsonc` |
| `04-security/security-core.md` | Obrigatório — sempre carregado |
| `00-bootstrap/*` | Obrigatório em feature nova |
| `01-code-standards/general-principles.md` | Obrigatório |
| `01-code-standards/nodejs-typescript.md` | Obrigatório (React Native/TS) |
| `01-code-standards/frontend.md` | Obrigatório ao alterar telas/componentes |
| `01-code-standards/java-spring.md` | Não aplicável (backend em outro repositório) |
| `01-code-standards/dotnet-csharp.md`, `python.md`, `php-laravel.md`, `go.md` | Não aplicável |
| `02-database/general-principles.md`, `postgresql.md` e demais SGBDs | Não aplicável diretamente; dados via API |
| `02-database/financial-domain.md` | Referência obrigatória no módulo Finanças (valores, imutabilidade, idempotência) |
| `03-api-design/rest-api-standards.md` | Obrigatório para consumir/contratar API |
| `03-api-design/microservices-standards.md` | Não aplicável |
| `04-security/security-checklist.md` | Obrigatório em fluxo sensível |
| `04-security/supply-chain.md` | Obrigatório ao adicionar/atualizar dependência |
| `04-security/ai-agent-security.md` | Obrigatório ao lidar com instruções/arquivos de agente |
| `04-security/threat-model-template.md` | Obrigatório em feature sensível (ex.: Finanças) |
| `05-architecture/mobile-architecture.md` | Obrigatório |
| `05-architecture/architecture-guidelines.md` | Referência para integração com o backend |
| `05-architecture/ui-design-system.md` | Obrigatório ao alterar UI |
| `06-testing/testing-strategy.md` | Obrigatório |
| `07-documentation/*` | Obrigatório ao documentar |
| `08-versioning/*` | Obrigatório ao versionar |
| `09-prompts/*` | Referência de trabalho |
| `10-boilerplate/*` | Referência; `AGENTS.md`, `opencode.jsonc`, `.editorconfig` e PR template já aplicados |
| `11-devops/ci-cd.md` | Referência para o workflow de CI |
| `12-observability/*` | Referência |
| `13-privacy-lgpd/lgpd-guidelines.md` | Obrigatório ao tratar dados pessoais |
| `14-open-source-fork/*` | Não aplicável |

## Carregamento

- **Sempre:** `AGENTS.md`, `dev-standards/AI-GUIDELINES.md`,
  `dev-standards/04-security/security-core.md` e `STACK.md` (via `instructions` do `opencode.jsonc`).
- **Sob demanda:** skills `.opencode/skills/ds-*` e `organiza-*`, que apontam para os arquivos acima.
- O framework completo permanece no submódulo para reprodutibilidade; arquivos de linguagens e bancos
  não usados não são carregados.

## Dívidas conhecidas (não corrigidas nesta intervenção)

- `App.backup.js`, `index.js` legado e diretórios vazios (`componentes/`, `servicos/`) são resíduos
  acadêmicos (P3) e devem ser removidos em uma limpeza autorizada.
- README ainda contém seções históricas; a seção 3.2 está nos documentos novos.
- Sem Prettier configurado (P3), embora ESLint e typecheck existam.
- Sem build assinado publicado em loja (dependência de release).
