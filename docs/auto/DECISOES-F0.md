# Decisões — F0-T04-mobile (seletor de módulo Tarefas | Finanças)

> Contexto, opções e escolha das decisões da parte mobile. A parte web (`-web`) registrou D10–D20 no
> repositório `organiza-ai-web` (spec §11); aqui ficam as decisões específicas do app.

## D21 — Serviço de módulos em `src/services/financas.ts`

- **Contexto:** ADR-0003 pede as chamadas de Finanças em `src/services/financas.ts` reusando `api.ts`/`config.ts`.
  O contrato `GET /api/modulos` (spec §8) é só `Bearer`, sem `usuarioId` (diferente do `Api` do núcleo, que anexa
  `usuarioId`).
- **Opções:** (a) usar `Api.call()` (anexa `usuarioId`); (b) usar `request()` direto com `server`+`token`.
- **Escolha:** (b) `modulos(server, token)` usando `request()`, mais um parser puro `lerModulos(body)`.
- **Motivo:** respeita o contrato (sem `usuarioId`) e centraliza a falha fechada num lugar testável.

## D22 — Falha fechada e timeout

- **Contexto:** erro/5xx/401/timeout/corpo inválido/não booleano → `financas=false`. A spec pede timeout de 5 s.
- **Opções:** (a) manter o timeout padrão de 10 s do `request()`; (b) adicionar um parâmetro `timeoutMs` opcional ao
  `request()` e passar 5000 só no `modulos()`.
- **Escolha:** (b) — `request()` ganhou `timeoutMs = 10000` (default, backward-compatible) e `modulos()` usa 5000.
- **Motivo:** honra o RNF de 5 s da spec sem afetar nenhuma chamada existente (que continua com 10 s).

## D23 — `ModuloProvider` no nível do `(main)`, keyed por sessão

- **Contexto:** leitura única por sessão/montagem; estado em memória descartado ao sair da área autenticada
  (logout/401/troca de sessão).
- **Opções:** (a) montar no `_layout` raiz; (b) montar em `app/(main)/_layout.tsx` com `key` da sessão.
- **Escolha:** (b) — `ModuloProvider key={server:id}` envolvendo `DataProvider`, junto do `Stack`.
- **Motivo:** só existe após o login; a `key` garante re-leitura em troca de sessão sem depender de `limpar()`.

## D24 — Preferência local `organiza-modulo-ativo`

- **Contexto:** último módulo por aparelho (`tarefas`|`financas`), inválido/indisponível → `tarefas`.
- **Escolha:** AsyncStorage na chave `organiza-modulo-ativo`; `moduloAtivo` é **derivado**
  (`preferencia === 'financas' && financasHabilitado`), então preferência `financas` com flag desligada cai em `tarefas`.
- **Motivo:** uma única fonte da verdade para o estado; a flag sempre vence sobre a preferência (falha fechada).

## D25 — Seletor reusa `Segmented` via prop `headerExtra`

- **Contexto:** seletor no cabeçalho do Início, visível só com `financas=true`, acessível (rótulo, estado selecionado,
  alvo de toque).
- **Opções:** (a) novo componente de seg/controle dedicado; (b) reusar `Segmented` (já usado em Tarefas/Planejar) e
  acrescentar a prop opcional `headerExtra` em `AppHeader`/`Screen`.
- **Escolha:** (b) — `ModuloSeletor` usa `Segmented`; `Screen`/`AppHeader` ganham `headerExtra` (aditiva, sem mudar
  nenhuma tela existente).
- **Motivo:** consistência com o design system e menor mudança; `headerExtra` ausente mantém todas as telas atuais
  idênticas (o seletor não ocupa espaço com a flag desligada).

## D26 — Rotas de Finanças com guard no `_layout`

- **Contexto:** com a flag desligada, qualquer rota `/financas/**` volta para Tarefas, sem tela "indisponível".
- **Escolha:** `app/(main)/financas/_layout.tsx` renderiza `<Redirect href="/home" />` quando `carregado && !financasHabilitado`;
  durante a leitura mostra um carregamento.
- **Motivo:** reproduz o RC-04 do web (redireciona, não revela o módulo) e mantém o guard declarativo.

## D27 — Casca honesta e tabs

- **Contexto:** casca sem dado fictício e sem `/api/financas/**`; tabs Resumo | Lançamentos | + | Planejar | Perfil.
- **Escolha:** `FinancasPlaceholder` (título + texto "chega na versão 4.0" + seletor + "Voltar para Tarefas"); 4 abas
  usam o placeholder e `perfil.tsx` re-exporta `ProfileScreen`.
- **Motivo:** RF-04/RC-06; nada de dinheiro (F0-T08).

## D28 — Retomada do último módulo

- **Contexto:** RF-07 (Should) — lembrar e retomar o último módulo ao cair no Início com a flag ligada.
- **Escolha:** efeito no `DashboardScreen` que, uma única vez por montagem, navega para `/financas` quando
  `carregado && moduloAtivo === 'financas'`.
- **Motivo:** "retomada ao cair na home" (CA6 do web); guardado por `useRef` para não repetir nem loopar.

## D29 — Timeout sem tocar o contrato do núcleo

- **Contexto:** nenhum endpoint novo foi consumido além do `GET /api/modulos` (F0-T03). O `tarefas` do contrato é
  sempre `true` e não controla o menu.
- **Escolha:** só `modulos()` no serviço; nenhuma chamada a `/api/financas/**` nem `Idempotency-Key`.
- **Motivo:** escopo da F0-T04 (casca), respeitando "nenhuma dependência nova" e "nenhum cálculo financeiro".
