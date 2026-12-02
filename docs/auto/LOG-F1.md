# Log — Fase F1 (partes `-mobile` do app `organiza-ai`)

> Registro do orquestrador `/auto-fase F1` no modo Desktop (seção "Modo autônomo" do `AGENTS.md`).
> Branch local: `fase/F1`. Cada parte é feita por um subagente `executor` com contexto limpo, revisada por
> `reviewer` (+ `security-auditor` nas de risco) e fechada com gate `npm run verify` e commit local.
> Decisões em `docs/auto/DECISOES-F1.md`; roadmap e PROGRESS do web são atualizados sem commit.

## F1-T01-mobile — contas financeiras (CRUD + arquivar) ✅ (2026-12-01)

- **Risco:** sim (valores/dinheiro, contrato `POST/PUT/DELETE /api/financas/contas`, `Idempotency-Key` e
  navegação do módulo).
- **Spec:** `../organiza-ai-web/docs/specs/F1-T01-contas-financeiras.md` (Aprovada; **§8 é o contrato**, §6/§7 e §12
  como referência de semântica do web). ADR-0003.
- **Commits:** `2d7f23e` (entrega), `a31e637` (correções da rodada 1) + `9fa56ab` (alinhamento do threat model) e
  `3cf72c1` (ajustes finais da rodada 2).
- **Entregue:** `src/types/financas.ts` (DTOs §8.2); serviço em `src/services/financas.ts` (listar com
  `incluirArquivadas`, criar com `Idempotency-Key`, atualizar com `versao`, arquivar/desarquivar, excluir) com
  validação de cada item da resposta; domínio `src/domain/financas/{contas,idempotencia}.ts` (+ `dataHojeApi`,
  `traduzirErroDeTransporte`, `ApiError.retryAfterSegundos`); `ContasScreen`/`ContaFormulario`/`PlanejarScreen` em
  `src/features/financas/`; rota `app/(main)/financas/contas.tsx` registrada como aba **oculta** (`href: null`) — as
  cinco abas do ADR-0003 continuam iguais e o Planejar virou hub do módulo.
- **Regras respeitadas:** nenhum cálculo financeiro no cliente (só `formatarCentavos`/`lerCentavos` e o sinal
  explícito do saldo inicial); nada em `AsyncStorage`/`SecureStore` (teste negativo); Problem Details por campo;
  401 delega ao `expire` da sessão.
- **Revisão:** `reviewer` **aprovado com ressalvas** nas duas rodadas; `security-auditor` **sem achado
  bloqueante/alto** (1 médio e 4 baixos na rodada 1). Correções aplicadas: threat model atualizado
  (M4 `Mitigado` **só em Contas**, M3 `Parcial`, SM1/SM10 com dono, itens não feitos reatribuídos a F1-T10/3.4/LGPD),
  **RA8** (screenshot/app switcher, risco aceito, sem dependência nova), rótulo "Saldo inicial", erro de `nome`
  anunciado + borda de inválido (`Input.invalid` aditivo), validação de `lerContas` (id seguro/positivo, tipo,
  centavos, data, moeda ISO, timestamps), `Retry-After` em ações, ordem da validação de centavos, `—` para moeda
  inválida e cópia sem "página".
- **Gate:** `npm run verify` full **verde** (rodado pelo orquestrador em `3cf72c1`) — **24 suítes / 223 testes**,
  typecheck, lint e export Web/iOS/Android.
- **Limitações/pendências:** validação visual e leitor de tela em aparelho físico; fallback da `Idempotency-Key` sem
  Web Crypto (D7); 429 por instância (DD-02); lista sem paginação; a captura de tela/app switcher fica como RA8
  (decisão do dono sobre `expo-screen-capture` no 4.0). Sem dependência nova, sem migration, sem arquivo de
  Tarefas/shell alterado.
- **Registro no web:** `docs/financas/ROADMAP-4.0.md` F1-T01 ✅ (três partes) e `docs/PROGRESS.md` com a `-mobile`
  (sem commit no `organiza-ai-web`).

## F1-T02-mobile — categorias financeiras (CRUD 2 níveis + arquivamento) ✅ (2026-12-01)

- **Risco:** sim (contrato `POST/PUT/DELETE/arquivar/desarquivar` de categorias, `Idempotency-Key`, `versao` e
  navegação do módulo).
- **Spec:** `../organiza-ai-web/docs/specs/F1-T02-categorias-financeiras.md` (Aprovada; §8 é o contrato, §4/§6 e a
  entrega `-web` como referência). ADR-0003.
- **Commits:** `269e54e` (entrega) e `6403335` (correções da rodada 1 de revisão/auditoria).
- **Entregue:** `src/types/financas.ts` (DTOs de categoria); domínio em `src/domain/financas/categorias.ts`
  (nome/natureza/pai, `agruparCategorias`, `arquivadaComMesmoNome`, `resumoSubcategorias`); serviço em
  `src/services/financas.ts` (listar com `incluirArquivadas`, criar com `Idempotency-Key`, atualizar com `versao`,
  arquivar/desarquivar, excluir e validação de cada item); `CategoriasScreen`/`CategoriaFormulario`/`iconesCategoria`
  em `src/features/financas/`; rota `app/(main)/financas/categorias.tsx` como aba **oculta** (`href: null`) e o
  cartão do Planejar passou a abrir a tela (as cinco abas do ADR-0003 continuam iguais).
- **Regras respeitadas:** `PUT` sem `natureza`/`categoriaPaiId`; `Idempotency-Key` só no POST; 409 duplicada
  explicado por campo + nome reservado por arquivada; 409/404 encerram a edição; 429 pelo `Retry-After`; 401 na
  carga/escrita/ação delega ao `expire`; nada em `AsyncStorage`/`SecureStore`; sem cálculo financeiro.
- **Revisão:** `reviewer` **aprovado com ressalvas**; `security-auditor` **sem achado bloqueante/alto** (3 baixos).
  Correções: confirmação de exclusão alinhada ao 409 real (arquivar não libera a raiz), prova da ausência da
  `Idempotency-Key` fora do POST (contas e categorias), 401 na carga testado e SM10 ajustado, guarda de id antes do
  `fetch` (`caminhoConta`/`caminhoCategoria`), RA8 ampliado a nomes livres de categoria e ramo inalcançável
  removido. Decisões D18–D27 (entrega) e D28–D33 (rodada 1).
- **Gate:** `npm run verify` full **verde** (rodado pelo executor e de novo pelo orquestrador em `6403335`) —
  **27 suítes / 280 testes** (276 na entrega + 4 da rodada 1), typecheck, lint e export Web/iOS/Android. Nenhum teste
  existente enfraquecido.
- **Limitações/pendências:** validação visual/leitor de tela em aparelho físico; lista sem paginação (A3) e órfãs
  de página; mover categoria de nível fora de escopo; slug de ícone fora do catálogo mostra só a cor; 409
  `CATEGORIA_COM_LANCAMENTOS` (F1-T03) exibido pela `message`; 429 por instância (DD-02); observação para o
  dono/F1-T10 sobre a `message` do 409 `CATEGORIA_COM_SUBCATEGORIAS` no backend (arquivar não libera a exclusão);
  401 dos providers/cache HTTP/backup seguem com F1-T10-mobile/3.4/LGPD. Sem dependência nova, sem migration e
  nenhum arquivo de Tarefas/shell alterado.

## F1-T04-mobile — transferências entre contas ✅ (2026-12-01)

- **Risco:** sim (contrato `POST/PUT/DELETE /api/financas/transferencias`, `Idempotency-Key`, `versao` das duas pernas
  e consolidação de valores na lista).
- **Spec:** `../organiza-ai-web/docs/specs/F1-T04-transferencias.md` (Aprovada; §8 contrato, §8.2 decisões,
  §4 RN-020..022, §9 mobile; §12 web como referência). ADR-0003.
- **Commits:** `6d73224` (entrega) e `cff13b2` (correções da rodada 1).
- **Entregue:** modo **Transferência** no formulário da aba Lançamentos (origem/destino, valor em centavos, data,
  pago/pendente por `pagoEm`, descrição — **sem** categoria/observação), `Idempotency-Key` por sessão do formulário,
  `grupoId` validado como UUID antes do `fetch`, `PUT`/`DELETE` pela unidade com a `versao` das duas pernas e tipo
  travado na edição. A lista consolida as duas pernas em **uma linha** neutra (`Origem → Destino`, valor sem sinal),
  classifica `completa`/`parcial`/`divergente` com textos próprios e só permite editar/excluir no par completo
  (guarda também na função). Domínio em `src/domain/financas/transferencias.ts`; serviço/tipos em
  `src/services/financas.ts`/`src/types/financas.ts`; testes em `tests/transferencias*`.
- **Regras respeitadas:** nenhuma soma/reconstrução de valor; transferência não é receita/despesa; mesma conta barrada
  no cliente e no 422 do `contaDestinoId`; aviso não bloqueante de moedas diferentes; contas arquivadas só na edição
  das que já são usadas; nada em `AsyncStorage`/`SecureStore`; 401 no `expire` (carga/escrita/exclusão).
- **Revisão:** `reviewer` **aprovado com ressalvas** (5 baixos) e `security-auditor` **sem achado
  bloqueante/alto/médio** (2 baixos). Corrigidos: guarda de par completo também na exclusão, 401 na exclusão/413/409
  `CONTA_ARQUIVADA` cobertos, citação de teste corrigida no threat model (sem promoção de status), PROGRESS sem
  afirmar “testes intactos” e limpeza explícita de estado na troca de sessão.
- **Gate:** `npm run verify` full **verde** (executor e orquestrador em `cff13b2`) — **33 suítes / 397 testes**,
  typecheck, lint e export Web/iOS/Android.
- **Limitações/pendências:** validação visual/leitor de tela em aparelho físico; `AJUSTE` continua falhando fechado
  até a `F1-T07-mobile` (flag `app.modulos.financas.habilitado=false` enquanto isso); saldos (F1-T05) e
  paginação/filtros/virtualização (F1-T06) pendentes; 429 por instância; 401 dos providers, cache HTTP, backup do
  token e caches LGPD seguem com F1-T10/3.4/LGPD. Sem dependência nova, sem migration e nenhum arquivo de
  Tarefas/shell alterado.
- **Registro no web:** `docs/financas/ROADMAP-4.0.md` F1-T04 ✅ e `docs/PROGRESS.md` com a `-mobile` (sem commit no
  `organiza-ai-web`).

## F1-T05-mobile — saldos realizado/previsto ✅ (2026-12-01)

- **Risco:** sim (valores de saldo e totais vindos de `GET /api/financas/saldos`).
- **Spec:** `../organiza-ai-web/docs/specs/F1-T05-saldos.md` (Aprovada; §8 contrato, §8.2 decisões, §4 RN-010..015/
  RN-080, §13 web como referência). ADR-0003 e `STACK.md` (“o app formata, não recalcula saldo”).
- **Commits:** `737ae88` (entrega) e `b8ad981` (correções da rodada 1).
- **Entregue:** `SaldosCard` na tela de Contas (sem rota/aba nova) com data de referência (primeira carga **sem
  `data`**, campo com o `hoje` do servidor; "Hoje" sem `data`; "Ver saldo" com a data digitada), `incluirArquivadas`
  sob demanda (RN-015), realizado/previsto por conta e os dois **totais literais do servidor** — nenhuma soma ou
  conversão no cliente —, `—` só fora do contrato; erro dos saldos independente da lista com retry próprio e
  `errors[data]` no campo; 401 no `expire`; recarga após escrita de conta e "Atualizar". Leitura estrita do §8 em
  `src/services/financas.ts` (`lerSaldos`); domínio em `src/domain/financas/saldos.ts`.
- **Revisão:** `reviewer` **aprovado com ressalvas** (4 baixos) e `security-auditor` **sem achado
  bloqueante/alto/médio** (1 baixo). Corrigidos: digitação parcial da data preservada na primeira resposta, "Hoje"
  deixa de fixar a data nas recargas de fundo (virada do dia), resposta fora de ordem descartada, valores por conta
  ocultos durante a nova consulta e `errors[data]` sem anúncio duplicado.
- **Gate:** `npm run verify` full **verde** (executor e orquestrador em `b8ad981`) — **36 suítes / 425 testes**,
  typecheck, lint e export Web/iOS/Android.
- **Limitações/pendências:** validação visual/leitor de tela em aparelho físico; `—` na tela não é exercitado porque a
  leitura recusa fora do contrato antes de renderizar (prova no domínio); 404 de flag desligada segue como SM5
  (F1-T10); dashboard/p95 e virtualização/paginação ficam com F1-T08/F1-T06; 401 dos providers, cache HTTP e backup do
  token com F1-T10/3.4/LGPD. Sem dependência nova, sem migration e nenhum arquivo de Tarefas/shell alterado.
- **Registro no web:** `docs/financas/ROADMAP-4.0.md` F1-T05 ✅ e `docs/PROGRESS.md` com a `-mobile` (sem commit no
  `organiza-ai-web`).

## F1-T06-mobile — consulta, filtros, lote e histórico ✅ (2026-12-01)

- **Risco:** sim (consulta com busca, ações em lote que alteram/excluem lançamentos e leitura de histórico).
- **Spec:** `../organiza-ai-web/docs/specs/F1-T06-lista-de-lancamentos.md` (Aprovada; §8 contrato — §8.2 consulta
  keyset, §8.3 histórico, §8.4 lote atômico, §8.5 erros; §9 mobile). ADR-0003.
- **Commits:** `db7c225` (entrega) e `b4fab89` (correções da rodada 1).
- **Entregue:** `LancamentosScreen` migrada para `/consulta` (limite 50, cursor opaco) em **`FlatList` virtualizada**
  (fecha a dívida da F1-T03), com pull-to-refresh e "Carregar mais" sem duplicar; `FiltrosLancamentosSheet`
  (período/conta/categoria/status/tipo/texto só em memória), `CategoriaLoteSheet` e `HistoricoLancamentoScreen`
  (tela própria, sem rota/deep link). Serviço em `src/services/financas.ts`
  (`consultarLancamentos`/`historicoLancamento`/`acoesEmLote`) e domínio em
  `src/domain/financas/{consulta-lancamentos,historico-lancamentos,lote-lancamentos}.ts`.
- **Regras respeitadas:** lote sem `Idempotency-Key` (a `versao` por item protege), transferência fora do lote, teto
  100, `MUDAR_CATEGORIA` só com natureza única; nenhum cálculo financeiro; histórico **sem IP/UA**; texto de busca só
  em memória; nada em `AsyncStorage`/`SecureStore`; 401 no `expire` em consulta/histórico/lote.
- **Revisão:** `reviewer` **aprovado com ressalvas** (2 médios) e `security-auditor` **sem achado
  bloqueante/alto** (2 baixos de prova). Corrigidos: saída sempre disponível no 404 de filtro (descarta
  conta/categoria, recarrega uma vez e avisa), aviso correto do par de transferência cortado pela página ("carregue
  mais", sem sugerir suporte), data parcial bloqueando "Aplicar filtros", asserção do `disabled`, alvos ≥44 px nos
  sheets/barra, `KeyboardAvoidingView` no sheet, back do Android no histórico e testes de 401 no "Carregar mais" e de
  retentativa do lote após erro de rede.
- **Gate:** `npm run verify` full **verde** (executor e orquestrador em `b4fab89`) — **40 suítes / 488 testes**,
  typecheck, lint e export Web/iOS/Android.
- **Limitações/pendências:** `AJUSTE` continua falhando fechado até a `F1-T07-mobile` (flag `false`); resolver a perna
  de transferência cortada pela página exigiria rota/filtro novo (pendência registrada); rota legada/teto de 1.000 e
  `?texto=` no access log (R21) ficam com a F1-T10/infraestrutura; validação visual/leitor de tela/teclado e
  virtualização em aparelho físico com o dono; 401 dos providers, cache HTTP e backup do token com F1-T10/3.4/LGPD.
  Sem dependência nova, sem migration e nenhum arquivo de Tarefas/shell alterado.
- **Registro no web:** `docs/financas/ROADMAP-4.0.md` F1-T06 ✅ e `docs/PROGRESS.md` com a `-mobile` (sem commit no
  `organiza-ai-web`).

## F1-T07-mobile — ajuste de saldo ✅ (2026-12-01)

- **Risco:** sim (escrita que **altera saldo**: `POST/PUT/DELETE /api/financas/ajustes`).
- **Spec:** `../organiza-ai-web/docs/specs/F1-T07-ajuste-de-saldo.md` (Aprovada; §8 contrato, §4 RN-012/RN-014, §14
  web como referência). ADR-0003; atenção à D231 do web (flag só depois de o app tratar `AJUSTE`).
- **Commits:** `8718ac3` (entrega) e `fedf52f` (correções da rodada 1).
- **Entregue:** modo **"Ajuste de saldo"** no formulário da aba Lançamentos — direção Entrada/Saída
  (`POSITIVO`/`NEGATIVO`), valor em centavos, data, conta, descrição, observação e `pagoEm` opcional, **sem**
  categoria/moeda no corpo; `Idempotency-Key` por sessão do formulário; `PUT`/`DELETE /ajustes/{id}` com `versao` e
  409/404 recarregando a primeira página. Na lista: **sinal da direção** (só exibição), "Sem categoria" e badge
  próprio; filtro `tipo=AJUSTE`; **fora do lote** (sem checkbox, ignorado no "selecionar todos"); histórico com
  `direcaoAjuste`. A **falha fechada de `AJUSTE` foi removida** (`TIPOS_NAO_SUPORTADOS`/`LancamentoNaoSuportadoError`
  não existem mais); tipo fora do contrato continua rejeitado na leitura.
- **Regras respeitadas:** nenhum cálculo de saldo (o sinal é de exibição); `versao` sempre na edição;
  `Idempotency-Key` só no POST; nada em `AsyncStorage`/`SecureStore`; 401 no `expire` (carga/escrita/exclusão).
- **Revisão:** `reviewer` **aprovado com ressalvas** (4 baixos) e `security-auditor` **sem achado
  bloqueante/alto** (2 baixos). Corrigidos: comentário obsoleto do contrato, `corpoDoAjuste()` validando o corpo
  **antes do `fetch`** (allowlist de direção, valor, data, conta, `pagoEm`, textos e `versao`, sem campo a mais),
  prova da URL do `DELETE` em `/api/financas/ajustes/{id}` (o mock respondia 204 a qualquer rota) e edição de ajuste
  pago preservando/limpando `pagoEm`; RA8/SM8 passaram a citar ajustes (risco **aceito** e severidade mantidos).
- **Gate:** `npm run verify` full **verde** (executor e orquestrador em `fedf52f`) — **43 suítes / 527 testes**,
  typecheck, lint e export Web/iOS/Android.
- **Limitações/pendências:** validação visual/leitor de tela em aparelho físico; `direcaoAjuste` nulo num `AJUSTE` é
  tratado como resposta fora do contrato (retry) — mais estrito que o web; rota legada/teto/`Deprecation`, 429 por
  instância, 401 dos providers, cache HTTP e backup do token seguem com F1-T10/3.4/LGPD. **A flag
  `app.modulos.financas.habilitado` continua `false`** (D231 atendida; ligar só no fechamento da fase/release).
- **Registro no web:** `docs/financas/ROADMAP-4.0.md` F1-T07 ✅ e `docs/PROGRESS.md` com a `-mobile` (sem commit no
  `organiza-ai-web`).

## F1-T08-mobile — resumo financeiro (dashboard) ✅ (2026-12-01)

- **Risco:** sim (leitura de saldos/fluxos/totais financeiros na primeira tela do módulo).
- **Spec:** `../organiza-ai-web/docs/specs/F1-T08-resumo-financeiro.md` (Aprovada; §8 contrato — rota sem parâmetros,
  `hoje`/mês do servidor, totais literais, previsto ancorado no realizado de hoje; §4 RN-001/010/011/015/060/070/080;
  §13 web como referência). ADR-0003.
- **Commits:** `4d0a292` (entrega) e `cf8d0df` (correções da rodada 1).
- **Entregue:** `ResumoScreen` na **aba Resumo** (sem rota/aba nova) consumindo `GET /api/financas/resumo` em uma única
  leitura: card com saldo das contas ativas + previsto do fim do mês, **arquivadas em bloco separado** fora do total
  (RN-015/D243), receitas/despesas/resultado do mês **literais** (negativo destacado), despesas por categoria raiz na
  **ordem do servidor** (cor validada) e próximas contas com data/tipo/conta/categoria/valor; links abrem Lançamentos
  **sem filtro** (pendência registrada). Leitura estrita em `src/services/financas.ts` (`lerResumo`) e domínio em
  `src/domain/financas/resumo.ts`.
- **Regras respeitadas:** **nenhuma soma/reconstrução** no cliente (prova com total incoerente e resultado diferente de
  receitas − despesas); `—` só fora do contrato; nada em `AsyncStorage`/`SecureStore`; 401 no `expire`.
- **Revisão:** `reviewer` **aprovado com ressalvas** (5 baixos) e `security-auditor` **sem achado bloqueante/alto**
  (2 baixos). Corrigidos: rótulo "Ver todos os lançamentos" (não promete filtro), recarga mantendo o último resumo
  (skeleton só sem dados), asserções de receitas/despesas e da ordem/valores das categorias, **endurecimento do texto
  vindo do servidor** (controles/bidi/tetos) e **moeda de `proximasContas` conferida com a do envelope**. Teto
  defensivo de 1.000 categorias mantido (espelho do web/D262).
- **Gate:** `npm run verify` full **verde** (executor e orquestrador em `cf8d0df`) — **46 suítes / 558 testes**,
  typecheck, lint e export Web/iOS/Android.
- **Limitações/pendências:** filtros por mês/categoria/dia nos links exigem a aba Lançamentos aceitar parâmetros
  (tarefa própria/F1-T10); próximas contas só exibidas; validação visual/leitor de tela em aparelho; p95/consulta
  única/`REPEATABLE READ`/teto `2^53-1` com F1-T10/owner; 401 dos providers, cache HTTP e backup do token com
  F1-T10/3.4/LGPD. Sem dependência nova, sem migration e nenhum arquivo de Tarefas/shell alterado.
- **Registro no web:** `docs/financas/ROADMAP-4.0.md` F1-T08 ✅ e `docs/PROGRESS.md` com a `-mobile` (sem commit no
  `organiza-ai-web`).

## F1-T09-mobile — lançamento rápido (aba "+") ✅ (2026-12-01)

- **Risco:** sim (escrita financeira com `Idempotency-Key`, memória de padrões e navegação da aba "+").
- **Spec:** `../organiza-ai-web/docs/specs/F1-T09-lancamento-rapido.md` (Aprovada; contrato de escrita da F1-T03;
  §12 é a entrega web; §9 mobile). ADR-0003.
- **Commits:** `8dbedba` (entrega) e `b53a28b` (correções da rodada 1).
- **Entregue:** `LancamentoRapidoScreen` na aba **"+"** (sem rota/aba nova): despesa, data de hoje (`dataHojeApi`) e
  `pagoEm` nulo na abertura; descrição com foco, valor em centavos, conta/categoria lembradas **só em memória** (por
  usuário, ativas e da natureza, fallback da única conta ativa), natureza alternável e "Já foi pago" opcional;
  `Idempotency-Key` por sessão do formulário, trava de duplo envio e campos bloqueados; `errors[]`, 409/404/413/422/
  429/401; "Ver lançamentos" e **"Usar formulário completo"** (criação em branco na aba Lançamentos, sem rascunho
  transferido). Domínio em `src/domain/financas/lancamento-rapido.ts` + `revalidacao.ts` (contador em memória);
  `OpcaoCampo`/`ErroDoCampo` extraídos e `Input.inputRef` aditivo.
- **Regras respeitadas:** nenhum cálculo financeiro; nada em `AsyncStorage`/`SecureStore` (teste negativo); memória por
  usuário/revalidada contra o servidor; 401 limpa chave/formulário/memória e delega ao `expire`.
- **Revisão:** `reviewer` **aprovado com ressalvas** (1 médio + 8 baixos) e `security-auditor` **sem achado
  bloqueante/alto** (2 baixos + 2 informativos). Corrigidos: recarga de contas/categorias **no foco** da aba "+"
  (beco sem saída para quem não tinha conta) preservando rascunho e seleção, memória limpa no logout/`expire` e pedido
  de formulário completo **por usuário**, `corpoDoLancamento` com allowlist antes do `fetch`, refoco real da descrição
  após salvar, feedback de sucesso anunciado, nomes de conta/categoria endurecidos e 6 lacunas de teste fechadas
  (`pagoEm` do "Já foi pago", 422 de chave, revisão no sucesso, guarda do D117, categoria arquivada na fixture e deep
  link da aba com a flag desligada).
- **Gate:** `npm run verify` full **verde** (executor e orquestrador em `b53a28b`) — **48 suítes / 590 testes**,
  typecheck, lint e export Web/iOS/Android.
- **Limitações/pendências:** validação visual/leitor de tela em aparelho físico; **rascunho do "+" não sobrevive à
  troca de módulo nem a fechar o app** (sem storage, por decisão); data padrão do rápido no fuso do aparelho (web usa o
  mesmo critério; alinhar ao `hoje` do espaço fica com F1-T10/owner); revalidar Contas/saldos no foco (pendência
  F1-T10); `FinancasPlaceholder` agora sem uso (remoção na F1-T10); 429 por instância, 401 dos providers, cache HTTP,
  backup do token e chave sem Web Crypto seguem com F1-T10/3.4/LGPD.
- **Registro no web:** `docs/financas/ROADMAP-4.0.md` F1-T09 ✅ e `docs/PROGRESS.md` com a `-mobile` (sem commit no
  `organiza-ai-web`).

## F1-T10-mobile — E2E do MVP e checklist de release no app ✅ (2026-12-02)

- **Risco:** sim (E2E do fluxo financeiro completo e fechamento de evidência de release).
- **Spec:** `../organiza-ai-web/docs/specs/F1-T10-e2e-e-release.md` (§5 delimita o que é do app; §9/§10 do
  `CHECKLIST-RELEASE-4.0.md` são do dono `organiza-ai`).
- **Commits:** `b6f391b` (E2E + roteiro + docs), `0a23b8f` (isolamento da prova de sessão no E2E), `2acd8db` e
  `4054f6f` (roteiro/LEIA-ME) e `4abea03` (correções da rodada 1).
- **Entregue:** `tests/financas-mvp-e2e.test.tsx` com a **árvore real de `app/`** (`renderRouter('./app')`) e `fetch`
  mockado no envelope do contrato — seletor/flag → Resumo (literais) → Contas (criação com `Idempotency-Key`, saldos
  realizado/previsto distintos do inicial) → Categorias → Lançamentos (receita/despesa, transferência, ajuste, filtro,
  `cursor`, "Carregar mais", lote `{id,versao}` sem chave, histórico sem IP/UA) → "+" (rápido) → Planejar; 401, 409,
  flag desligada, deep link `/financas` sem sessão (A7) e **storage zero**. Roteiro manual novo
  `docs/financas/E2E-MOBILE.md` (M1–M7) **não executado**, em staging/ensaio com conta `@demo.invalid`, mais
  `LEIA-ME` atualizado.
- **Honestidade da evidência:** **§9.4 (gate)** tem evidência real do app; **§9.1** tem **apenas a parte funcional
  automatizada (Jest)** — a execução **no aparelho** segue pendente do dono, junto de **§9.2/§9.3 e §10** (ATS/HTTPS,
  cache HTTP, backup do Keychain, app switcher/RA8, teclado/leitor de tela, Hermes/D7, R14/pinning, guarda de build,
  caches LGPD, revisão humana). Nenhum status promovido no threat model; a "fase dona" dos gaps foi reatribuída para
  **3.4 / LGPD / mobile-segurança no build 4.0 / F2**.
- **Revisão:** `reviewer` **aprovado com ressalvas** (3 médios + 8 baixos) e `security-auditor` **sem achado
  bloqueante/alto** (1 médio + 2 baixos — ambos convergiram no §9.1). Corrigidos: §9.1 qualificado como parcial (sem
  evidência falsa), fixture de saldos **não derivável** (realizado 90000/previsto 95000 ≠ inicial 100000), `PUT` de
  conta com corpo completo comparado por `toEqual` e validado antes do 409, `GET`/query exigidos no servidor falso,
  esperas de carregamento, título do 401 alinhado, roteiro apontando §11 e **sem** host de produção como ensaio,
  `FinancasPlaceholder` com dono/gatilho (remoção bloqueada no ambiente) e "Estado atual" coerente com os `[ ]`.
- **Gate:** `npm run verify` full **verde** (executor e orquestrador em `4abea03`) — **49 suítes / 597 testes**,
  typecheck, lint e export Web/iOS/Android. Nenhum teste existente alterado, nenhuma dependência nova, nenhum arquivo
  protegido tocado.
- **Limitações/pendências do dono (bloqueadores do release):** executar o roteiro de aparelho (build de ensaio) e
  decidir R14/pinning; `--postgres`/CA-isolamento no CI; privacidade/termos; flag `app.modulos.financas.habilitado`
  segue `false` até o fechamento; `FinancasPlaceholder` a remover; revalidar Contas/saldos no foco.
- **Registro no web:** `docs/financas/ROADMAP-4.0.md` F1-T10 ✅ (três partes) e `docs/PROGRESS.md` com a `-mobile`
  (sem commit no `organiza-ai-web`).

## Fim da fase F1 (app)

As **dez** partes `-mobile` da Fase 1 (F1-T01 a F1-T10) estão concluídas na branch `fase/F1`: **597 testes** e
`npm run verify` full verdes no último commit; nenhum arquivo protegido (`AGENTS.md`, `opencode.json*`, `.opencode/`,
`.github/`, `package.json`, `app.json`, `eas.json`, `.env`) alterado e nenhum push/PR/merge feito pelo agente. O que
resta é do dono: executar o roteiro de aparelho, decidir R14/§10, rodar `--postgres` no CI, assinar o checklist e
"Fechar a fase" (`../organiza-ai-web/docs/financas/AUTOMACAO.md`).

## F1-T03-mobile — lançamentos (receita/despesa, pago/pendente) ✅ (2026-12-01)

- **Risco:** sim (primeira tela com **valor de lançamento**, escrita financeira, `Idempotency-Key`, `versao` e
  contrato `POST/PUT/DELETE /api/financas/lancamentos`).
- **Spec:** `../organiza-ai-web/docs/specs/F1-T03-lancamentos.md` (Aprovada; §8 contrato, §4 RN-001/012/013/014, §6,
  §13 referência web). ADR-0003.
- **Commits:** `17991cc` (entrega) e `5651609` (correções da rodada 1 de revisão/auditoria).
- **Entregue:** a aba **Lançamentos** (já existente como casca — sem sexta aba) com lista na ordem do servidor (sinal
  de exibição pelo tipo, data pt-BR, conta, caminho da categoria, pago/pendente por `pagoEm`) e formulário de
  receita/despesa (`CampoDinheiro` em centavos, `CampoData`, conta, categoria filtrada pela natureza, observação,
  "Já foi pago"). Serviço/tipos em `src/services/financas.ts` e `src/types/financas.ts`; domínio em
  `src/domain/financas/lancamentos.ts`; telas em `src/features/financas/{LancamentosScreen,LancamentoFormulario}.tsx`.
- **Regras respeitadas:** nenhum cálculo financeiro (sinal só de exibição); `pagoEm` nulo = pendente e preservado na
  edição; conta/categoria arquivada **só** na edição do lançamento que já a usa; aviso de RN-014 sem bloquear;
  `Idempotency-Key` só no POST e **por sessão do formulário**; nada em `AsyncStorage`/`SecureStore` (teste negativo);
  401 delega ao `expire` na carga, escrita e exclusão.
- **Revisão:** `reviewer` **aprovado com ressalvas** (1 médio: formulário editável durante o envio) e
  `security-auditor` **sem achado bloqueante/alto/médio** (2 baixos: chave sobrevivendo ao fechamento; escopo do
  RA8). Corrigidos: campos desabilitados durante o envio, chave por sessão do formulário (Lançamentos, Contas e
  Categorias), pull-to-refresh desligado com formulário aberto, RA8 estendido a descrição/valor/observação na
  criação, falha fechada de `TRANSFERENCIA`/`AJUSTE` com mensagem própria (D35/D44) e testes de pago/pendente na
  edição e do 422 `CONSULTA_MUITO_AMPLA`.
- **Gate:** `npm run verify` full **verde** (rodado pelo executor e de novo pelo orquestrador em `5651609`) —
  **30 suítes / 349 testes**, typecheck, lint e export Web/iOS/Android.
- **Limitações/pendências:** validação visual/leitor de tela em aparelho físico; **a lista falha fechada** com
  `TRANSFERENCIA`/`AJUSTE` até `F1-T04-mobile`/`F1-T07-mobile` — condição registrada: a flag
  `app.modulos.financas.habilitado` continua `false` até lá; teto de 1.000/`CONSULTA_MUITO_AMPLA` e virtualização da
  lista ficam com a `F1-T06-mobile`; 429 por instância; 401 dos providers, cache HTTP e backup do token seguem com
  F1-T10/3.4/LGPD. Sem dependência nova, sem migration e nenhum arquivo de Tarefas/shell alterado.
- **Registro no web:** `docs/financas/ROADMAP-4.0.md` F1-T03 ✅ e `docs/PROGRESS.md` com a `-mobile` (sem commit no
  `organiza-ai-web`).
