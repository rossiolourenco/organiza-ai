# Decisões — Fase F0 (modo autônomo, app `organiza-ai`)

> Contexto, opções e escolha das decisões das partes `-mobile` da Fase F0. A parte web (`-web`) registrou
> D10–D20 e D59–D72 no repositório `organiza-ai-web`; aqui ficam as decisões específicas do app.
> Seções por sub-tarefa: **F0-T04-mobile** (D21–D41), **F0-T08-mobile** (D42–D59) e **F0-T09-mobile** (D60–D70,
> com as correções da auditoria em D67–D70).
> Decisões do orquestrador (não do executor) usam o prefixo `O`.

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

## Decisões do orquestrador

### O1 — Upgrade do Expo SDK não entra na F0-T04-mobile

- **Contexto:** o `ROADMAP-4.0.md` (dívidas) e o `docs/PROGRESS.md` pedem o upgrade do Expo SDK (advisories de DoS,
  P0 do 3.4) "antes da F0-T04 no mobile"; a seção "Modo autônomo" do `AGENTS.md` trata upgrade do Expo/`npx expo
  install` como critério de escalonamento (o agente não faz).
- **Opções:** (a) bloquear a fase inteira até o dono subir o SDK; (b) executar a F0-T04-mobile no SDK 54 (versão
  atual) e manter o upgrade como pendência explícita do dono.
- **Escolha:** (b).
- **Motivo:** a spec `F0-T04-seletor-de-modulo.md` é a autoridade da sub-tarefa e lista como dependências apenas
  F0-T03 ✅ e F0-T02 ✅ — não o upgrade. A dívida é de plataforma/segurança da publicação (3.4), não requisito
  funcional do seletor; executar a parte no SDK 54 não cria dependência, permissão nem exposição nova e não piora os
  advisories já existentes. O upgrade continua **P0 do dono** e está registrado no `docs/PROGRESS.md`; bloqueá-lo
  pararia toda a Fase 0 sem ganho de segurança. Se o dono quiser a ordem estrita, basta rodar o upgrade entre as
  fases e repetir o gate.

### O2 — Risco e revisão da F0-T04-mobile

- **Contexto:** a sub-tarefa mexe em navegação/telas existentes de Tarefas, consome um contrato novo da API e lida com
  sessão/preferência local — enquadra-se nos critérios de risco do `AGENTS.md`.
- **Escolha:** tratada como **risco** (modelo `deepseek-v4-pro`): `reviewer` + `security-auditor` sem achado
  bloqueante/alto, duas rodadas de correção (navegação/preferência/acessibilidade/401 e persistência ao tocar no
  módulo já selecionado), gate `npm run verify` completo rodado pelo orquestrador nas duas versões (83 → 85 testes).
- **Motivo:** o modelo de risco + auditoria substitui a aprovação humana no modo autônomo; os achados médios/baixos
  foram corrigidos porque tocavam critérios da spec (RC-03, RC-04, RC-07, CA6/CA7/CA10), não apenas estilo.

### O3 — Registro no repositório web sem commit

- **Escolha:** `docs/financas/ROADMAP-4.0.md` (F0-T04 ✅) e `docs/PROGRESS.md` (entrada da `-mobile`) foram
  atualizados **sem commit** no `organiza-ai-web`, como manda o modo Desktop; o dono commita ao fechar a fase.
- **Motivo:** o repositório web é somente leitura para o executor e o orquestrador só pode tocar esses dois arquivos;
  o commit do web é do dono (`AUTOMACAO.md`, "Fechar a fase").

---

## F0-T08-mobile — dinheiro, data e Problem Details no app

> Porte fiel da `-web` (`financas/dominio/{dinheiro,data,problema-api}.ts` e componentes `campo-dinheiro`/`campo-data`)
> para RN/TS. Divergências deliberadas (a API RN difere de Angular/DOM) estão marcadas.

### D42 — Funções puras em `src/domain/financas/` (ADR-0003)

- **Contexto:** ADR-0003 fixa formatação/conversão em `src/domain/financas/` e componentes em `src/features/financas/`.
- **Escolha:** `dinheiro.ts`, `data.ts` e `problema-api.ts` são portes 1:1 do web (mesmos nomes, mesma semântica e os
  mesmos textos pt-BR), sem `parseFloat`, sem `toFixed`/`Math.round`, sem `new Date("AAAA-MM-DD")`.
- **Motivo:** fonte da verdade é a spec F0-T08 e a `-web`; divergência só onde a plataforma obriga (documentada abaixo).

### D43 — Campos controlados por props em vez de `ControlValueAccessor`

- **Contexto:** Angular usa `ControlValueAccessor`; RN usa componentes controlados.
- **Escolha:** `CampoDinheiro`/`CampoData` recebem `value` (centavos/`AAAA-MM-DD`, ou `null`) e `onChange`, mais
  `label`/`moeda`/`erro`/`invalido`/`desabilitado`/`accessibilityHint`/`onBlur`. O valor fora do contrato (ex.: `1.5`)
  mostra "Valor inválido." e **não** chama `onChange` (o modelo do pai não é alterado).
- **Motivo:** idioma natural do RN/Expo; preserva a semântica do `writeValue` (o controle mantém o valor recusado).

### D44 — Acessibilidade sem `aria-invalid`/`aria-describedby` (divergência)

- **Contexto:** RN 0.81 não expõe `aria-invalid` nem `aria-describedby` (só `aria-label`, `aria-busy/checked/disabled/
  expanded/selected`, `aria-live`, `aria-labelledby`). O web usa `aria-invalid` + `aria-describedby` + `role="alert"`.
- **Escolha:** o estado inválido é transmitido pela borda `danger` (como o `Input` do design system) e o erro é
  anunciado por um `Text` com `accessibilityRole="alert"` e `accessibilityLiveRegion="polite"` logo abaixo do campo.
  `accessibilityLabel`/`accessibilityHint`/`accessibilityState={{disabled}}` permanecem no `TextInput`.
- **Motivo:** equivalência acessível mais próxima no RN; a associação visual campo→erro é preservada pela proximidade.

### D45 — Colar × digitar sem `onPaste` nativo (divergência)

- **Contexto:** RN `TextInput` não tem evento `paste`; o web separa `input` (máscara) de `paste` (parse do valor/data).
- **Escolha:** no `onChangeText`, um append de exatamente 1 dígito é digitação; a remoção de 1 caractere no fim é
  backspace; texto só de dígitos aplica a máscara; qualquer outra mudança é **colagem** (dinheiro: `lerCentavos`;
  data: `dataApiValida`/`lerDataApi`). Colagem inválida/estouro não altera o valor (snap-back do texto).
- **Motivo:** reconstrução determinística e testável da distinção; cobre CA4/CA9/CA10/CA12.

### D46 — `ApiError` com `code?`/`campos?` e leitura de Problem Details no `request()`

- **Contexto:** `request()` descartava `code`/`errors[]`. A spec pede que o transporte exponha o Problem Details.
- **Escolha:** `ApiError(message, status, code?, campos?)` (retrocompatível); `request()` popula `code`/`campos` a
  partir do corpo **somente em 4xx de verdade**, reusando `lerCode`/`lerCampos` de `domain/financas/problema-api`
  (mesma sanitização/limites). As mensagens fixas de 401/403/404 e o `body.message` cru não mudam.
- **Motivo:** um único ponto de sanitização; nada de 5xx/rede/1xx-2xx-3xx é exposto em `code`/`campos`.

### D47 — `traduzirErroApi({ status, corpo })` no lugar de `HttpErrorResponse`

- **Escolha:** entrada RN-equivalente `{ status?: number; corpo?: unknown }`; a lógica, os códigos conhecidos
  (`DADOS_INVALIDOS`, `CONFLITO`, `CHAVE_IDEMPOTENCIA_REUTILIZADA`, `NAO_AUTENTICADO`), o fallback e a regra
  `detail` nunca lido são idênticos ao web.
- **Motivo:** `HttpErrorResponse` é do Angular; o contrato (status + corpo parseado) é o mesmo.

### D48 — `teclado number-pad` (não `decimal-pad`)

- **Contexto:** a máscara insere vírgula/barras sozinha; o usuário só digita dígitos (o web usa `inputmode="numeric"`).
- **Escolha:** `keyboardType="number-pad"` nos dois campos.
- **Motivo:** fiel ao `inputmode="numeric"` do web e evita teclas de vírgula/ponto que a máscara já trata.

### D49 — Gate e commit não executados no executor (ambiente)

- **Contexto:** neste executor, `shell` está negado (permission) e subagentes aninhados atingiram o limite de
  profundidade — não foi possível rodar `npm run typecheck`/`lint`/`test`/`verify` nem `git commit`.
- **Escolha:** entregar código + testes + docs completos e registrar o bloqueio no `.auto/resultado.json` (sem
  presumir sucesso; AI-GUIDELINES §3: "se não for possível rodar algum comando, dizer isso").
- **Motivo:** não enfraquecer teste nem fingir gate verde; o orquestrador roda o gate e o commit (ou concede `shell`).

---

## Correções da rodada 1 (revisão/auditoria) — F0-T08-mobile

### D50 — Digitar × colar no `CampoDinheiro` com rastreio de seleção (achado alto)

- **Contexto:** digitar sobre seleção total era tratado como colagem (o 1º caractere virava `100×`: `1234` digitado
  sobre `R$ 1.234,56` produzia `R$ 1.002,34`).
- **Escolha:** `onSelectionChange` + ref da seleção; o texto inserido substituindo a seleção é reconstruído e um
  **único dígito** digitado (inclusive sobre seleção total/substituição) entra em centavos, igual à digitação comum.
  `lerCentavos` fica só para colagem real (inserção de múltiplos caracteres/símbolo/separador). Backspace/delete com
  cursor colapsado e seleção apagada também recalculam centavos dos dígitos restantes.
- **Ambiguidade residual (aceita):** colar um único dígito é indistinguível de digitar e é tratado como digitação
  (centavos), não como reais. Documentada, não corrigida (paridade com o comportamento "caixa").
- **Motivo:** corrigir o bug de 100× sem regredir a colagem de dígitos puros (`1234` colado → `123400`, RC-04).

### D51 — `CampoData` com ref `valorEmitido` (achado alto)

- **Contexto:** editar uma data preenchida (Backspace) emitia `null`, o pai atualizava `value=null` e o efeito
  `[value]` apagava o texto parcial — o usuário perdia a data e o "Data inválida." nunca aparecia.
- **Escolha:** ref `valorEmitido` + helper `emitir(valor)`; o efeito de sincronização ignora quando
  `Object.is(value, valorEmitido.current)`. Mudança **externa** de `value` continua sincronizando texto/erro.
  Além disso, `value` fora do contrato (`2026-13-01`) agora mostra "Data inválida." (spec §5), não vazio silencioso.
- **Motivo:** preservar a edição local sem perder o texto, mantendo o contrato "o modelo do pai não é alterado".

### D52 — `request()` usa `message` só em 4xx (achado médio)

- **Contexto:** `body.message` virava `ApiError.message` para qualquer `!ok`, expondo texto de 5xx/3xx.
- **Escolha:** `message` é lido **somente em 4xx**, passando por `limparTexto` (sanitização + limite 300) e ignorando
  vazio; 5xx/3xx/rede/corpo inválido → texto genérico. Mensagens fixas 401/403/404 e o `message` de 4xx
  (compatibilidade de Tarefas) permanecem.
- **Motivo:** `detail`/`message`/`errors[]` de 5xx nunca chegam à UI (RF-11, `security-core.md`).

### D53 — Parser genérico em `src/services/problem-details.ts` (rollback)

- **Contexto:** `api.ts` (núcleo Tarefas/Auth) importava de `src/domain/financas/`, acoplando o núcleo ao módulo e
  quebrando o rollback previsto na spec §7.
- **Escolha:** `ProblemaApi`, `ErroCampoApi`, `limparTexto`, `lerCode` e `lerCampos` vivem em
  `src/services/problem-details.ts`; `api.ts` importa só dele e `src/domain/financas/problema-api.ts` reexporta/consome
  (`traduzirErroApi` continua no domínio).
- **Motivo:** isolamento do núcleo e do rollback, sem duplicar a sanitização.

### D54 — Moeda sem allowlist (paridade com o web)

- **Escolha:** `normalizarMoeda`/`moedaValida` continuam decidindo pela **escala** (Intl `maximumFractionDigits === 2`),
  sem lista fechada de moedas — exatamente como a `-web`.
- **Motivo/risco aceito:** paridade com o web; uma moeda desconhecida de escala 2 é aceita (risco de integridade da
  F1, mitigado pela validação do backend e pelo contrato `valorCentavos + moeda`).

### D55 — `normalizeServer` morto (pendência pré-existente, não mexer)

- **Escolha:** `normalizeServer` em `src/services/api.ts` permanece intocado (código morto pré-existente, ainda
  coberto por `tests/api.test.ts`). Registrado como pendência, fora do escopo da F0-T08.
- **Motivo:** menor mudança; limpeza pertence a outra tarefa.

### D56 — `keyboardType="decimal-pad"` (skill `organiza-financas-mobile`)

- **Escolha:** os dois campos usam `decimal-pad`; a máscara ignora o separador decimal digitado (vírgula/ponto), que é
  descartado sem corromper o valor (no dinheiro, caractere único não-dígito é ignorado; na data, `mascararData` já
  remove não-dígitos).
- **Motivo:** atende a skill; o valor coletado continua inteiro de centavos / `AAAA-MM-DD`.

### D57 — Colagem/entrada de data com mais de 8 dígitos é rejeitada

- **Escolha:** `CampoData` rejeita entrada com > 8 dígitos (mantém o valor anterior e mostra "Data inválida."), em
  vez de truncar em silêncio via `mascararData`.
- **Motivo:** não descartar dígitos silenciosamente (mesma filosofia do teto do dinheiro, RC-04).

### D58 — Sanitização da chave de `campos` e invisíveis ampliados

- **Escolha:** a chave de `errors[]` também passa por `limparTexto` + limite de 64 caracteres; a lista de invisíveis
  ganha zero-width (`\u200B-\u200F`), BOM (`\uFEFF`), soft hyphen (`\u00AD`), `\u2060` e `\u180E`.
- **Motivo:** spoofing visual também na chave do campo; higiene uniforme.

### D59 — Classificação por edição de 1 caractere no `CampoDinheiro` (correção de gate)

- **Contexto:** a heurística anterior usava "texto encolheu = backspace", o que tratava **colagem de texto mais curto**
  como backspace: `colar('abc')` sobre `R$ 5,00` emitia `null` (deveria manter `500`) e `colar('R$ 9,99')` num campo
  `USD` emitia `999` (deveria recusar o símbolo de outra moeda).
- **Escolha:** classificar por **edição de exatamente 1 caractere** (sem depender só do comprimento): um caractere
  inserido (`caractereInserido`) = digitação/separador; um caractere removido (`removeUmCaractere`) = backspace; seleção
  substituída por 1 dígito (via `onSelectionChange`) = digitação; qualquer outra mudança = **colagem**, que chama
  `lerCentavos` com o **texto completo** (símbolo/separador incluídos), então `R$` num campo `USD` é recusado.
- **Motivo:** colagem inválida e símbolo de outra moeda não alteram o valor; backspace e digitação continuam em centavos.

---

## F0-T09-mobile — assinatura da seção 8 (Mobile) do threat model

> A seção 8 de `../organiza-ai-web/docs/financas/THREAT-MODEL.md` foi escrita na F0-T09 (-api/-web) como requisito,
> porque o app ainda não tinha Finanças. A `F0-T09-mobile` revisa a seção contra o código/testes reais e assina no
> repositório do app. Spec: `../organiza-ai-web/docs/specs/F0-T09-threat-model.md` (RF-09/RF-10, RC-02..RC-05,
> CA7/CA8). Nenhum código de produção foi alterado.

### D60 — Assinatura em `docs/financas/THREAT-MODEL-MOBILE.md`, não no web

- **Contexto:** a seção 8 precisa de assinatura no repositório `organiza-ai` (AGENTS.md/modo Desktop), mas o executor
  não pode editar `../organiza-ai-web`.
- **Opções:** (a) editar a seção 8 no web; (b) criar a assinatura no app e deixar o web apenas referenciando.
- **Escolha:** (b) — `docs/financas/THREAT-MODEL-MOBILE.md` é a assinatura (M1–M10, SM1–SM14, riscos R14/RA1–RA7,
  itens do dono, bloco datado e regra de manutenção). O §8 do web continua "pendente de revisão/assinatura" e o dono
  o linka ao fechar a F0.
- **Motivo:** respeita o dono do documento (web) e o limite do executor; mantém a assinatura rastreável no repo que
  ela descreve.

### D61 — Status promovidos só com prova; M2/M3 ficam parciais

> **Corrigido em D67:** a auditoria da rodada 1 rebaixou **M1** e **M10** para `Parcial`; os bullets abaixo registram a
> decisão **inicial** (commit `4c56f67`) e não o status final.

- **Contexto:** a seção 8 marcava tudo como `Planejado`/`Futuro` por não haver Finanças no app.
- **Escolha:**
  - **M1 → `Mitigado`:** `sessionStorage.ts` é o único caminho de sessão e usa `SecureStore` no nativo; `AuthProvider`
    limpa em logout/401/exclusão; testes de login e 401 provam o fluxo.
  - **M10 → `Mitigado`:** `config.ts` fixa a origem HTTPS oficial, recusa HTTP remoto, não há campo "Servidor" na UI e
    a sessão antiga é reescrita para `API_ORIGIN` (`config.test.ts`, `navigation.test.tsx`). Resíduos: `normalizeServer`
    morto (RA3) e conferência de `EXPO_PUBLIC_API_URL` no build (item do dono).
  - **M2 e M3 → `Parcial (F1-T01-mobile)`:** hoje não há dado financeiro persistido nem rota financeira com id/`espacoId`
    (evidência por grep e pela casca), mas o teste/garantia que mantém isso nas telas financeiras só nasce na F1.
  - **M4–M7 → `Planejado`/`Futuro`** com fase dona; **M8/M9 → `Aceito (R14/RA1)`**.
- **Motivo:** "Mitigado" exige arquivo/teste real; promover M2/M3 sem a primeira tela seria afirmar controle que não
  existe. Onde a realidade mudou (SecureStore, nada financeiro em `AsyncStorage`, deep links sem ids, `config.ts`),
  a mudança está registrada com evidência.

### D62 — Ameaças SM1–SM9 e riscos iniciais RA1–RA4 (ampliado em D67–D70)

- **Contexto:** a revisão encontrou resíduos que a seção 8 não listava (mensagem de 4xx em telas legadas sem
  `traduzirErroApi`, corpo de 5xx ainda parseado, `code`/`campos` em 401/403/404, preferência de módulo sobrevivendo
  ao logout, flag cacheada, `normalizeServer` morto, token na prévia Web, screenshot, notificações/anexos).
- **Escolha:** cada um entra como `SM#` com estado, evidência e fase dona. Riscos sem correção na F0 viram
  `RA1` (root/jailbreak), `RA2` (preferência após logout — decisão LGPD), `RA3` (`normalizeServer`) e `RA4` (token na
  prévia Web); R14 (pinning) é mantido com o mesmo ID do web.
- **Motivo:** nenhuma ameaça fica órfã; o que depende da F1 fica `Parcial`/`Futuro`, e o que é aceito tem "revisar em".
  SM10–SM14 e RA5–RA7 vieram da auditoria da rodada 1 (D67–D70).

### D63 — Limitação explícita: o §8 do web continua pendente

- **Escolha:** o bloco de assinatura diz que o documento web §8 **não** foi alterado e continua marcado como pendente
  até o dono linkar `docs/financas/THREAT-MODEL-MOBILE.md` e commitar o web.
- **Motivo:** não simular que a assinatura mobile fecha a tarefa no roadmap; a F0-T09 só fica ✅ quando o dono fecha
  a fase no web.

### D64 — Gate e commit locais nesta sub-tarefa

- **Contexto:** a tarefa é somente documentação; era preciso garantir que ela não quebra o gate e registrar o
  resultado real antes do commit.
- **Escolha:** rodar `npm run verify` **full** e commitar localmente na `fase/F0`. Resultado: **21 suítes/172 testes**
  verdes, typecheck, lint e export Web/Android/iOS. Sem push/PR/merge.
- **Motivo:** AI-GUIDELINES §3 — gate com saída real, sem presumir sucesso. Nenhum teste foi alterado ou
  enfraquecido; o orquestrador ainda pode reexecutar o gate antes de fechar a fase.

### D65 — Regra de manutenção da assinatura

- **Escolha:** atualizar o documento quando nascer endpoint de escrita, modo offline, anexos, notificações, mudança de
  autenticação/sessão, de `config.ts`/pinning, de proteção de screenshot, exportação/importação, espaço compartilhado,
  IA/Open Finance ou upgrade do Expo SDK.
- **Motivo:** a assinatura precisa continuar rastreável; o documento web §10 já tem a regra equivalente para API/Web.

### D66 — Sem código, dependência ou mudança de contrato

- **Escolha:** apenas documentação (`THREAT-MODEL-MOBILE.md`, `LEIA-ME.md`, `PROGRESS.md`, `DECISOES-F0.md`,
  `.auto/*`). Nenhum `package.json`, `app.json`, teste, `.opencode/`, `AGENTS.md`, `.github/`, `scripts/` ou arquivo do
  web foi tocado.
- **Motivo:** escopo da sub-tarefa e critérios de escalonamento do modo autônomo (dependência nova/upgrade/CI ficam
  com o dono).

---

## Correções da auditoria da F0-T09-mobile (rodada 1)

> A auditoria do commit `4c56f67` deu um **achado alto**: a assinatura declarava `Mitigado` o que o código não
> provava. A correção é **documental** — nenhum código/teste foi alterado; os gaps são pré-existentes e têm dono/fase.

### D67 — Corrigir a verdade do documento, não o código

- **Contexto:** `M1` foi assinado como `Mitigado`, mas o 401 só encerra a sessão em `Api.call` e no `ModuloProvider`;
  `AuthProvider.changePassword/deleteAccount/updateProfile`, `SettingsProvider` e `FocusProvider` fazem `request()`
  direto e ignoram o 401. `M10` foi assinado como `Mitigado`, mas `resolveApiOrigin` aceita qualquer origem HTTPS de
  `EXPO_PUBLIC_API_URL` e `IS_PRODUCTION_API` não é usado como guarda de build.
- **Opções:** (a) corrigir o código nesta tarefa; (b) manter a assinatura e registrar o gap; (c) rebaixar os status e
  registrar SM/RA com dono.
- **Escolha:** (c). **M1 → `Parcial (F1-T01-mobile)`**, **M10 → `Parcial (checklist 3.4)`**, **SM10** (401 em
  chamadas diretas) e a guarda de build documentados. O código fica intocado.
- **Motivo:** a tarefa é documental (escopo/estratégia do modo autônomo); "Mitigado" exige prova, e a assinatura
  deve refletir o que existe. Corrigir o transporte/providers seria mudança de comportamento de sessão em tarefa de
  documentação, com risco de regressão em Tarefas/Auth.

### D68 — Backup do SecureStore e caches locais de LGPD

- **Contexto:** o `setItemAsync` de `sessionStorage.ts:18` não passa `keychainAccessible`; o padrão do
  `expo-secure-store` é `WHEN_UNLOCKED` (`node_modules/expo-secure-store/src/SecureStore.ts:94`), que pode migrar o
  token em backup/restauração do iOS. No Android, as regras do plugin incluem só `sharedpref` e excluem o SecureStore;
  o SQLite `RKStorage` do AsyncStorage não entra nesse backup (confirmar no manifest gerado). No iOS, o AsyncStorage
  fica em `Application Support` e **entra no backup iCloud por padrão** — vetor real (`NSURLIsExcludedFromBackupKey`
  ou plugin + teste, se for excluir). Além disso, `organiza.settings.v1`, `organiza.plan.v1:<server>:<id>` e
  `organiza.focus.v2:<server>:<id>` ficam em `AsyncStorage` após logout/exclusão (`SettingsProvider.tsx:43-44`,
  `FocusProvider.tsx:17`; `AuthProvider.clear` só apaga a sessão).
- **Escolha:** registrar **SM11/RA5** (backup do token; decisão `WHEN_UNLOCKED_THIS_DEVICE_ONLY`/`requireAuthentication`
  na F1-T01-mobile) e **SM12/RA6** (caches LGPD; decisão de limpeza/base legal com F1/LGPD, teste e RIPD).
- **Motivo:** são riscos reais e não cobertos por SM4/RA2, que falam apenas da preferência de módulo.

### D69 — Ajustes de precisão herdados da auditoria

- **No-store/cache (A5):** o `AutorizacaoFilter` do web responde `Cache-Control: no-store`; o app não tem teste de
  cache HTTP nativo — registrado em M2/F1.
- **ATS (A12):** o `app.json` **não declara** exceção ATS customizada; o **ATS efetivo do prebuild não foi verificado
  neste repositório** (o `ios/` não é versionado) — confirmar no checklist do build assinado 3.4 e, se necessário,
  fixar `NSAllowsArbitraryLoads=false` via `ios.infoPlist`. A conclusão de segurança não muda: `config.ts` só usa
  HTTPS oficial e recusa HTTP remoto.
- **R10/preferência local (A6):** SM13 registra que a flag é UX, não autorização; os testes
  `tests/financas.test.tsx`/`tests/moduloProvider.test.tsx` provam que a preferência não abre o módulo com a flag
  desligada; o servidor deve responder 404/403 (R10 do web).
- **Deep link sem sessão (A7):** citação correta `app/(main)/_layout.tsx:17`; lacuna de teste `/financas` com
  `sessionStorage.read` nulo na seção 3.1, dono F1.
- **`usuarioId` legado (A9):** chamadas financeiras futuras usam `request` direto, não `Api.call` (que anexa
  `?usuarioId=` em `src/services/api.ts:69`); teste da URL sem `usuarioId` na F1.
- **SM2 (A11):** ação inclui mover o parse para 4xx e limitar `Content-Length`/bytes.
- **R14/RA4 (A8):** R14 segue `Aceito`, mas o web ainda diz "Não — F0-T09-mobile"; o dono deve ratificar/atualizar a
  linha ao linkar. RA4 foi reescrito: o token não vai a `localStorage`; as preferências usam `AsyncStorage`, que na
  prévia Web é `localStorage`.
- **Falha ao limpar/logout offline (A10):** SM14/RA7 registram que `write(null)` sem retry pode deixar o token voltar
  no próximo boot e que o logout offline mantém a sessão remota por até 7 dias; dono F1.

### D70 — Assinatura v2 e rastreabilidade da correção

- **Escolha:** a assinatura passa a declarar "versão corrigida após a auditoria da rodada 1", com o achado alto, o
  rebaixamento de M1/M10, SM10–SM14, RA5–RA7 e a nota de que o código segue inalterado (gaps com F1/3.4/LGPD). A
  primeira versão fica registrada no commit `4c56f67`; esta correção é um commit próprio (`Refs F0-T09`).
- **Motivo:** manter a trilha de auditoria e não reescrever a história: a versão anterior foi assinada e corrigida,
  e o §8 do web continua pendente até o dono linkar a versão final e ratificar R14.

