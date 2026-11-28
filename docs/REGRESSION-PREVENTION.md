# Proteção contra regressões — Mobile

## 1. Gate local

```bash
cd /Users/rossiolourenco/ProjetosFaama/organiza-ai
npm run verify
```

O script `scripts/verify-premium.sh` cobre:

1. commit e branch atuais;
2. `STACK.md`, `AGENTS.md` e `opencode.jsonc` válido (linhas de comentário `//` e vírgulas finais
   removidas antes do parse);
3. versão de `VERSION` conferida em `package.json` e `app.json`;
4. submódulo `dev-standards/` na tag declarada no `STACK.md`
   (`git describe --tags --exact-match`);
5. `SecurityScreen`, rota `/seguranca`, `DashboardScreen`, `TasksScreen`;
6. marcadores `Sua senha protege`, `Seu dia, com mais intenção` e `Seu espaço`;
7. ausência de `IP do servidor` e do slogan acadêmico no código ativo;
8. `git diff --check`;
9. typecheck;
10. lint;
11. testes Jest;
12. export Web/Android/iOS.

## 2. O que não cobre

- Teste em aparelho físico.
- Build assinado/EAS.
- Teste E2E de UI (Detox/Maestro).
- Teste de acessibilidade com leitor de tela.
- Publicação em loja.

## 3. Verificações manuais antes de release

- Login sem IP.
- Dashboard “Seu dia, com mais intenção.”.
- Cinco abas visíveis e navegáveis.
- Perfil com a versão de `VERSION`.
- Segurança com três campos e mostrar/ocultar.
- Troca de senha → login com a nova → senha antiga rejeitada.
- Safe Area, teclado e listas em iPhone pequeno/grande e Android.
- Console sem erros.

## 4. CI futuro

Pipeline sugerido:

```text
checkout → setup Node → npm ci → npm run typecheck → npm run lint → npm test → npm run doctor → npm run export
```

Adicionar EAS/build e Detox em etapa separada. O gate atual já é compatível com CI.

## 5. GitHub Actions

O workflow `CI Mobile` executa em PR/push para `main` e sob demanda:

- `mobile-quality` — gate `bash scripts/verify-premium.sh static` + `npm run doctor`;
- `mobile-bundle` — `npm run export` + verificação dos bundles.

Os dois checkouts usam `submodules: recursive`, `fetch-depth: 0` e
`token: ${{ secrets.DEV_STANDARDS_TOKEN }}` (framework privado). O gate confere a tag do submódulo
declarada no `STACK.md`, sem caminho absoluto. A branch `main` deve exigir os dois checks, PR e
bloquear force push/exclusão.
