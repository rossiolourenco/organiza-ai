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
2. `/feature <ID>-mobile` → plano (**aprovação obrigatória só em tarefa de risco** — ver seção abaixo) → implementação em passos → gate → `/review` → `/wrap-up`.
3. Carregar `ds-*` + `organiza-financas-mobile` (e `ds-financial` + `organiza-financas-dominio` para formatação de valores).
4. Nunca commit, push, build de loja ou publicação. Nunca ler `.env`.

## Quando o plano precisa da sua aprovação

**Tarefa de risco → apresentar o plano e ESPERAR aprovação.** É de risco se tocar qualquer um destes itens:
- valores e dinheiro (formatação, conversão para centavos, envio de lançamentos, `Idempotency-Key`);
- sessão, autenticação, SecureStore, dados pessoais, exclusão de conta;
- contrato com a API (novos endpoints consumidos, tipos de request/response, leitura de Problem Details);
- navegação e telas existentes do módulo Tarefas (risco de regressão), deep links;
- dependência nova, upgrade do Expo, permissões do app, configuração do agente, gate, CI ou EAS.

**Demais tarefas → mostrar um resumo curto do plano e implementar direto**, sem esperar: telas e componentes de
Finanças que só consomem contratos já aprovados, textos, estilos, testes, documentação e refatoração local sem
mudança de comportamento. **Na dúvida, trate como risco.** O gate, os testes e o `/review` continuam obrigatórios.

## Qualidade

- Toda mudança de comportamento exige teste; bugfix exige teste de regressão.
- Mantenha acessibilidade, Safe Area, teclado e contraste.
- Atualize `docs/`, `STACK.md` e o relatório de conformidade quando a decisão mudar.
- Framework: submódulo `dev-standards/` na tag registrada no `STACK.md`; nunca editar arquivos dentro dele.
- Gate local: `npm run verify`.

## Modo autônomo (`/auto-fase` no Desktop ou `../organiza-ai-web/scripts/auto-fase.sh`)

Vale **somente** quando o agente é o `autonomo` (orquestrador) ou o `executor`, via `/auto-fase <F>` ou o script do repositório web
(`../organiza-ai-web/docs/financas/AUTOMACAO.md`). Neste modo, estas regras **substituem** a aprovação do plano e a
proibição de commit (o resto da regra 4 continua):

- **Spec:** a spec em `../organiza-ai-web/docs/specs/` precisa estar "Aprovada" e a parte `-api` concluída; se não, bloqueio.
- **Decisões** do plano: a opção que menos muda o que existe e mais segue as ADRs; registre em `docs/auto/DECISOES-<fase>.md`.
- **Plano de risco:** sem espera; no lugar, modelo de risco, `reviewer` + `security-auditor` sem achado bloqueante/alto e `npm run verify` verde (rodado pelo agente e de novo pelo script).
- **Git:** commit local permitido na branch `fase/<F>` (Desktop) ou `feature/<ID>-mobile` (script); nunca push, PR ou merge.
  No Desktop, o orquestrador também marca a parte `-mobile` no roadmap e no PROGRESS do web, sem commit lá.
- **Escalonamento — pare e grave o bloqueio em `.auto/resultado.json` quando:** verify falha após 3 rodadas; revisor mantém
  achado bloqueante/alto após 2 rodadas; contraria ADR/spec/contrato; precisa de dependência nova, `npx expo install`,
  upgrade do Expo, EAS, segredo ou mudança em CI/gate/agente; exigiria enfraquecer teste ou mudar navegação/deep link existente;
  a spec não cobre o que a tela precisa.
- Continua valendo: nunca build de loja ou publicação, nunca ler `.env`, nada de cálculo financeiro no cliente.
