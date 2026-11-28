---
name: organiza-financas-mobile
description: Complementa ds-frontend e ds-code-nodejs com as convenções do módulo Finanças no app Expo do Organiza Aí. Use ao criar ou alterar telas, rotas, providers ou chamadas de API de Finanças no mobile.
---

# Módulo Finanças no app Expo

**Carregue antes `ds-frontend` e `ds-code-nodejs`, e leia a documentação do Expo SDK 54** (exigência do `AGENTS.md`). Decisões: `docs/adr/0003-modulo-financas-no-app.md`.

## Estrutura
- `src/state/ModuloProvider.tsx` — módulo ativo (último salvo em AsyncStorage) + `GET /api/modulos`.
- Seletor "Tarefas | Finanças" no cabeçalho do Início de cada módulo; **não alterar** `app/(main)/(tabs)/` além disso.
- `app/(main)/financas/_layout.tsx` — abas Resumo, Lançamentos, + (lançamento rápido), Planejar, Perfil (reaproveita a tela existente).
- `src/features/financas/` — telas e componentes; `src/services/financas.ts` — chamadas usando `src/services/api.ts`/`config.ts`; `src/domain/financas/` — formatação e conversão de entrada (sem cálculo autoritativo); tipos em `src/types/financas.ts`.

## Convenções
- Seguir o design system e os componentes de `src/components/ui.tsx` e `src/theme/ThemeProvider.tsx`.
- Valores `valorCentavos` + `moeda`; formatação `Intl.NumberFormat('pt-BR')`; teclado `decimal-pad`; conversão para centavos sem `parseFloat` (skill `organiza-financas-dominio`).
- Criação envia `Idempotency-Key` gerada uma vez por envio; botão desabilitado durante o envio; repetir após falha de rede reusa a mesma chave.
- Erros: Problem Details (`code`, `errors`, `message`).
- Dados financeiros só em estado/memória; revalidar ao retomar o app (padrão `RevalidateOnActive`).
- Safe Area, teclado, acessibilidade (`accessibilityLabel`), tema claro/escuro.
- Testes Jest + Testing Library: telas com estados carregando/vazio/erro, envio único, formatação. Gate: `npm run verify`.
