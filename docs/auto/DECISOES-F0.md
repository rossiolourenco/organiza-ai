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

---

## Correções da rodada 1 (revisão/auditoria)

### D30 — Leitura única por sessão (RC-03), sem refazer em `updateProfile`

- **Contexto:** o efeito dependia do **objeto** `session`; `updateProfile` (AuthProvider) cria novo objeto com o mesmo
  `id/server/token`, o que refazia a chamada a `/api/modulos`.
- **Escolha:** depender de valores primitivos estáveis (`session?.server`, `session?.token`, `session?.id`).
- **Motivo:** `nome`/`email` mudam sem mudar a identidade da sessão; a chave estável evita a releitura.

### D31 — Corrida preferência × escolha explícita

- **Contexto:** a leitura assíncrona de `AsyncStorage` podia resolver depois do toque no seletor e sobrescrever a escolha.
- **Escolha:** ref `escolheu` marcado em `selecionarModulo`; a resolução tardia do `getItem` (sucesso ou falha) só aplica
  a preferência se o usuário ainda não escolheu.
- **Motivo:** a escolha explícita do usuário vence a leitura inicial.

### D32 — Retomada só com a Home em foco e uma vez por montagem

- **Escolha:** o efeito de retomada no `DashboardScreen` exige `usePathname() === '/home'` e é guardado por `retomou` (ref).
- **Motivo:** não redireciona quando o Início está em segundo plano (ex.: deep link em `/financas`).

### D33 — Selecionado do seletor derivado da rota (RC-07)

- **Contexto:** deep link/restauração em `/financas` com preferência `tarefas` mostrava "Tarefas" selecionado.
- **Escolha:** `ModuloSeletor` deriva `selecionado` de `pathname.startsWith('/financas')`.
- **Motivo:** a rota atual reflete o módulo visível, independente da preferência salva.

### D34 — Acessibilidade do `Segmented` (RC-07)

- **Escolha:** `Segmented` aceita `accessibilityLabel` opcional (rótulo de grupo) e o alvo de toque subiu de 42 px para
  `tokens.touch` (48 px). Chamadores existentes não mudam (o rótulo é opcional).
- **Motivo:** grupo rotulado + alvo de 48 px; a mudança de altura é mínima e usa o próprio padrão do design system.

### D35 — 401 encerra a sessão (falha fechada preservada)

- **Escolha:** no `ModuloProvider`, `ApiError.status === 401` chama `expire(token)` e continua com `financas=false`.
- **Motivo:** mesmo comportamento das demais chamadas (`Api.call`); sem deixar de falhar fechado.

### D36 — Guard com carregamento neutro

- **Escolha:** o `_layout` de Finanças usa `Screen title="Preparando seu espaço"` (sem "Finanças") enquanto `!carregado`.
- **Motivo:** não revelar o módulo durante a leitura com a flag desligada (RC-04).

### D37 — Rejeição de navegação tratada

- **Escolha:** encadeamentos `selecionarModulo(...).then(() => router.replace(...)).catch(() => undefined)` no seletor e
  no placeholder; a resposta em voo do efeito é descartada via `mounted` (sem abort explícito do `fetch`, que já tem
  timeout próprio de 5 s).
- **Motivo:** não propagar rejeição de navegação nem atualizar estado após desmontar.

### D38 — Limitação aceita: Perfil dentro de Finanças

- **Contexto:** a aba Perfil de Finanças reaproveita `ProfileScreen` (ADR-0003); ela não tem seletor nem "Voltar" próprios.
- **Escolha aceita:** a volta ao módulo Tarefas se dá pela aba Resumo (que tem o seletor) ou pelo seletor no Início.
  Inserir o seletor no `ProfileScreen` tocaria a tela de Tarefas, o que a ADR-0003 proíbe (só é permitido inserir o
  seletor no cabeçalho do Início de cada módulo).
- **Motivo:** menor mudança e preservação das telas de Tarefas; a limitação é documentada, não silenciada.

### D39 — Sem `cache:'no-store'` no cliente

- **Contexto:** `request()` usa `fetch` sem opção de cache; a leitura de `/api/modulos` é única por sessão e fica só em
  memória (RC-03).
- **Escolha:** não adicionar `cache:'no-store'` no cliente; o controle de cache da resposta fica com o backend.
- **Motivo:** o cache em memória já é descartado ao sair da área autenticada; forçar `no-store` no cliente seria
  redundante e inconsistente entre as plataformas (RN/Web).

### D40 — UX do `replace` em cold start por deep link

- **Contexto:** o seletor e a retomada trocam de módulo com `router.replace(...)` para não crescer a pilha. Em cold
  start direto em `/financas` (deep link/restauração), a pilha começa sem `/home` abaixo; o primeiro "voltar" pode cair
  em `/home` (rota inicial do grupo `(tabs)`), rearmar a retomada (que ainda não disparou) e "ricochetear" de volta para
  `/financas` se a preferência for `financas`.
- **Escolha aceita:** manter `replace` (menor mudança, pilha enxuta e troca idempotente); a retomada é limitada a uma
  vez por montagem (`retomou`), então não há loop. O comportamento fica documentado, não corrigido.
- **Motivo:** correção de UX (pilha/histórico dedicado) pertenceria a uma tarefa de navegação, fora do escopo da F0-T04.

### D41 — Altura do `Segmented` compartilhado (42 → 48 px)

- **Contexto:** para atender o alvo de toque do seletor (D34), o `Segmented` passou de 42 para 48 px (`tokens.touch`).
- **Escolha aceita:** a mudança vale para todos os usos do `Segmented` (Tarefas/Planejar também), por ser o componente
  compartilhado.
- **Motivo:** melhoria única e coerente com o design system (48 px); a diferença de altura é mínima e não altera
  comportamento funcional das telas de Tarefas.
