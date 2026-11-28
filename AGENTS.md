# Organiza Aí Mobile — instruções para agentes

# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing any code.

> O `dev-standards` **v2.0.0** (submódulo) é obrigatório neste repositório, carregado via `opencode.jsonc` e skills
> `ds-*`/`organiza-*`. Antes de alterar código, leia `docs/PROGRESS.md`, `STACK.md` e `docs/DEV-STANDARDS-SCOPE.md`.
> O Organiza Aí tem dois módulos com uma conta: **Tarefas** (produção) e **Finanças** (4.0, atrás de feature flag).
> Specs, regras de negócio e contratos da API ficam em `../organiza-ai-web/docs/` (fonte da verdade).

## Stack e regras

- React Native 0.81.5, Expo SDK 54, Expo Router, TypeScript 5.9 `strict`.
- Preserve as cinco abas de Tarefas, as telas Premium, a navegação e os fluxos existentes. Finanças entra por um **seletor de módulo**, com abas próprias em `app/(main)/financas/` (ADR-0011 do web, ADR-0003 deste repo).
- Finanças: valores em centavos + moeda vindos da API; o app formata, não recalcula saldo, fatura ou parcela. Criações enviam `Idempotency-Key`. Erros chegam em Problem Details.
- A API é centralizada em `src/services/config.ts` e usa HTTPS oficial; nunca reintroduza campo de IP.
- Sessão nativa em SecureStore. Não registre tokens nem senhas em logs.
- Nunca coloque segredo em `EXPO_PUBLIC_*`; essas variáveis são públicas.
- Preferências locais (tema, foco, metas) continuam locais por aparelho.
- Não publique em App Store/Google Play sem build assinado e autorização.

## Comandos

```bash
npm start                 # Expo
npm run typecheck
npm run lint
npm test -- --silent
npm run doctor
npm run export            # bundles Web/Android/iOS
```

## Estrutura

- `app/` — wrappers de rota do Expo Router.
- `src/features/` — auth, dashboard, tasks, planning, focus, habits, review, trash, categories, profile e **financas**.
- `app/(main)/financas/` — rotas e abas do módulo Finanças.
- `src/components/` — Design System e componentes compartilhados.
- `src/state/` — Auth, Data, Focus, Settings e **Modulo** (módulo ativo) providers.
- `src/services/` — API, configuração central, sessão e exportação.

## Fluxo de trabalho (dev-standards v2)

1. Ler `docs/PROGRESS.md`; a spec da tarefa está em `../organiza-ai-web/docs/specs/<ID>-*.md` (sub-tarefa `<ID>-mobile`, feita depois da `-api`).
2. `/feature <ID>-mobile` → plano aprovado **sempre** → implementação em passos → gate → `/review` → `/wrap-up`.
3. Carregar `ds-*` + `organiza-financas-mobile` (e `ds-financial` + `organiza-financas-dominio` para formatação de valores).
4. Nunca commit, push, build de loja ou publicação. Nunca ler `.env`.

## Qualidade

- Toda mudança de comportamento exige teste; bugfix exige teste de regressão.
- Mantenha acessibilidade, Safe Area, teclado e contraste.
- Atualize `docs/`, `STACK.md` e o relatório de conformidade quando a decisão mudar.
- Framework: submódulo `dev-standards/` na tag registrada no `STACK.md`; nunca editar arquivos dentro dele.
- Gate local: `npm run verify`.
