# Integração do dev-standards — Mobile

> Mecanismo vigente: **submódulo Git na tag v2.0.0** (ADR-0002), que substitui a cópia v1 com
> fingerprint. O histórico da v1 fica registrado na seção 8.

## 1. Origem

- **Repositório do framework:** `https://github.com/rossiolourenco/dev-standards.git` (privado)
- **Integração:** submódulo `dev-standards/` na tag **v2.0.0** (ADR-0002)
- **Commit fixado:** `4e655cf1eddce327bf56dd7b389a746891f010c0` (tag `v2.0.0`)
- **Versão do framework:** `dev-standards/VERSION` = `2.0.0`
- **Registro da versão:** `STACK.md` — o gate lê a tag de lá e a compara com
  `git -C dev-standards describe --tags --exact-match`

O framework é **metodológico**: não é dependência de runtime do app Expo.

## 2. Estrutura adotada

```text
organiza-ai/
├── AGENTS.md
├── STACK.md
├── opencode.jsonc            # permissões + instructions enxuto
├── .gitmodules               # submódulo dev-standards
├── .editorconfig
├── .github/pull_request_template.md
├── .opencode/
│   ├── agents/               # reviewer, security-auditor, testador
│   ├── commands/             # /feature, /bugfix, /review, /testar, /wrap-up, ...
│   └── skills/               # ds-* e organiza-*
├── dev-standards/            # submódulo Git fixado na tag v2.0.0 (não editar)
├── docs/
│   ├── adr/0001-adopt-dev-standards.md      # histórico (mecanismo v1)
│   ├── adr/0002-dev-standards-v2-submodulo.md
│   ├── DEV-STANDARDS-SCOPE.md
│   ├── DEV-STANDARDS-INTEGRATION.md
│   ├── DEV-STANDARDS-COMPLIANCE.md
│   ├── PROGRESS.md
│   ├── DEVELOPMENT-WORKFLOW.md
│   ├── REGRESSION-PREVENTION.md
│   ├── LOCAL-EXECUTION.md
│   └── VALIDATION-REPORT.md                 # histórico da integração 3.2
├── scripts/verify-premium.sh
├── app/
└── src/
```

O escopo aplicado está em `docs/DEV-STANDARDS-SCOPE.md` (antes era `dev-standards/PROJECT-SCOPE.md`,
editado dentro da cópia v1).

## 3. Configuração do OpenCode

- `AGENTS.md` na raiz é descoberto automaticamente.
- `opencode.jsonc` declara `instructions` enxuto: `dev-standards/AI-GUIDELINES.md`,
  `dev-standards/04-security/security-core.md` e `STACK.md`.
- O restante do framework entra **sob demanda** pelas skills `ds-*` e `organiza-*`, o que mantém o
  contexto enxuto.
- O arquivo é específico deste repositório; não altera a configuração global.
- Permissões relevantes: leitura ampla exceto `.env`/chaves; shell pergunta por padrão, com negação
  de `git push`, `eas build/submit`, `rm -rf`, `sudo` e afins; edição de `AGENTS.md`,
  `opencode.json*`, `.github/*`, `.opencode/*`, `dev-standards/*`, `*migrations/*` e `*lock*` exige
  confirmação.

### Evidência de carregamento

Nesta sessão (F0-T01) o OpenCode injetou automaticamente `AGENTS.md`, `STACK.md`,
`dev-standards/AI-GUIDELINES.md` e `dev-standards/04-security/security-core.md`, confirmando o
`instructions` do `opencode.jsonc`.

## 4. Escopo

Ver `docs/DEV-STANDARDS-SCOPE.md`. Os arquivos de linguagens/banco não usados permanecem no
submódulo (reprodutibilidade) e não são carregados.

## 5. Atualização

```bash
# 1. sincronizar o submódulo
git submodule update --init --recursive

# 2. conferir a tag fixada
git -C dev-standards describe --tags --exact-match   # deve casar com o STACK.md

# 3. rodar o gate
bash scripts/verify-premium.sh
```

Para subir de versão: mudar o submódulo para a nova tag, atualizar a tag registrada no `STACK.md`
e revisar este documento/`DEV-STANDARDS-SCOPE.md`. **Não edite arquivos dentro de `dev-standards/`**;
adaptações vão em `STACK.md`, `AGENTS.md`, ADRs ou `docs/`.

## 6. Limitações

- Clonar o repositório exige `--recurse-submodules` (ou `git submodule update --init` depois).
- O repositório do framework é privado: o CI precisa do secret `DEV_STANDARDS_TOKEN`.
- O workflow atualizado (`submodules: recursive`, `fetch-depth: 0`, `token`) ainda **não foi
  executado** no GitHub Actions — a validação desta tarefa foi local.
- A integração não altera o comportamento do app.

## 7. CI/CD

- Workflow: `.github/workflows/ci.yml` (`CI Mobile`).
- Triggers: PR para `main`, push em `main` e `workflow_dispatch`.
- Jobs: `mobile-quality`, `mobile-bundle`.
- Permissões: `contents: read`; checkout com `persist-credentials: false`.
- Actions fixadas por SHA: `actions/checkout`, `actions/setup-node`.
- **Checkout do submódulo:** os dois jobs usam `submodules: recursive`, `fetch-depth: 0` (o padrão
  `1` faz clone raso e não traz as tags) e `token: ${{ secrets.DEV_STANDARDS_TOKEN }}` (framework
  privado).
- `mobile-quality`: Node 22, `npm ci`, gate `static` (typecheck/lint/Jest) e Expo Doctor.
- `mobile-bundle`: Node 22, `npm ci`, `npm run export` e verificação dos bundles Web/iOS/Android.
- Sem EAS/credenciais de loja no CI.
- Checks obrigatórios planejados para `main`: `mobile-quality`, `mobile-bundle`.

## 8. Histórico — integração v1 (substituída pelo ADR-0002)

- A v1 foi instalada como cópia em `dev-standards/`, com `SOURCE.md`, `PROJECT-SCOPE.md`,
  `FINGERPRINT` e `MANIFEST.sha256`, validada por `sha256sum -c` e por `diff` contra
  `/Users/rossiolourenco/Framework-Projetos/dev-standards`.
- Esses arquivos de controle e o caminho absoluto `CANON` foram removidos do gate na F0-T01.
- A integração v1 foi consolidada no commit `8e2d0ec` (branch `chore/dev-standards-3.2`, PR #1); o
  histórico completo está em `docs/VALIDATION-REPORT.md`.
