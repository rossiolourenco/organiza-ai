# Threat model — app `organiza-ai` (assinatura da seção 8, F0-T09-mobile)

- **Data:** 2026-11-29 · **Fase:** F0 · **Tarefa:** F0-T09-mobile (parte mobile da F0-T09).
- **Documento revisado:** `../organiza-ai-web/docs/financas/THREAT-MODEL.md` — seção 8 (Mobile), R14 da seção 5,
  pendência da seção 9.2 e o vocabulário de status do cabeçalho.
- **Spec:** `../organiza-ai-web/docs/specs/F0-T09-threat-model.md` — RF-09/RF-10, RC-02 a RC-05, CA7/CA8.
- **Repositório/branch:** `organiza-ai`, `fase/F0` (HEAD `119cec3` no início desta sub-tarefa). Nenhum arquivo do
  repositório `organiza-ai-web` foi editado.
- **Escopo:** revisar a seção 8 contra o **código e os testes reais** do app e assinar, neste repositório, o que o
  app já controla, o que depende de fase e o que é risco aceito. Inclui o seletor de módulo e a casca de Finanças
  (F0-T04-mobile), dinheiro/data/Problem Details (F0-T08-mobile), sessão, configuração da API, deep links e
  armazenamento local.
- **Fora de escopo:** API, RLS, banco, backup, web, operação da VM, provedor de e-mail, as demais telas financeiras de
  negócio (Contas, Categorias, Lançamentos, Transferências, os saldos de Contas, a consulta/filtros, o lote e o
  histórico foram cobertos nas revisões de 2026-12-01), exportação/importação, anexos, notificações de Finanças, IA e
  Open Finance. Também não substitui o threat model da API/Web nem a revisão humana antes do release.
- **Método:** leitura do documento web e da spec; revisão de cada afirmação contra os arquivos e testes do app;
  **nenhum teste foi enfraquecido, removido ou marcado como skip**. Onde não há controle, o status não foi promovido.
  Cada linha tem **arquivo/linha ou nome de teste** e uma fase dona/revisão — não há ameaça órfã.
- **Commits revisados:**
  - F0-T04-mobile: `06f6822` (entrega), `27ae0af` (rodada 1 de revisão/auditoria), `efc5546` (rodada 2).
  - F0-T08-mobile: `b14ea6b` (entrega), `b1cbdc7` (rodada 1 de revisão/auditoria + regressões).
- **Revisão F1-T01-mobile (2026-12-01):** primeira tela com escrita e saldo no app (Contas). Atualiza esta
  assinatura sem promover itens sem prova: **M4** vira `Mitigado` **apenas para Contas** (Idempotency-Key por
  envio, sem fila offline, erro visível); **M5/SM8** viram **Aceito (RA8)** (screenshot/app switcher); **M3**
  fica `Mitigado` no que a tela usa (id opaco da API, sem id em deep link, sem `espacoId`, URL sem
  `usuarioId`); **SM1/SM10** registram o consumo de `traduzirErroApi` e o `expire` na tela. Itens que estavam
  com esta tarefa e não foram feitos foram reatribuídos explicitamente a **F1-T10-mobile**, **3.4** ou
  **LGPD**. Evidência: entrega `2d7f23e` + correções da rodada 1; gate `npm run verify` **full verde** em
  2026-12-01 — **24 suítes / 223 testes**, typecheck, lint e export Web/iOS/Android. Nenhuma dependência nova.
- **Revisão F1-T02-mobile (2026-12-01):** segunda tela de escrita financeira (Categorias, sem valor monetário).
  **Nenhum item promovido nesta revisão**: M4 continua `Mitigado`, agora com a prova também no `POST` de
  categorias (mesma chave por envio/reuso, `PUT` sem idempotência porque substitui um recurso existente e
  arquivar/desarquivar são idempotentes por contrato); M1/M2/M3 ganham a segunda tela na evidência. A tela não
  exibe valores, mas os **nomes livres de categoria** entram na exposição de screenshot/app switcher (RA8, sem
  mudar a decisão/severidade); a lista não persiste nada (teste negativo de
  `AsyncStorage`/`SecureStore`). Evidência: `npm run verify` **full verde** em 2026-12-01 — **27 suítes / 280
  testes** (276 na entrega + 4 da rodada 1 de revisão), typecheck, lint e export Web/iOS/Android; testes citados
  nas linhas de M1/M2/M3/M4. Nenhuma dependência nova e nenhum arquivo do web editado.
- **Revisão F1-T03-mobile (2026-12-01):** terceira tela de negócio e **primeira com valor de lançamento e
  escrita completa**. **Nenhum item promovido**: M4 continua `Mitigado`, agora com a prova também no `POST` de
  lançamentos (mesma chave por envio/reuso, `PUT` sem idempotência porque substitui um recurso existente e
  `DELETE` idempotente por contrato); M1/M2/M3 ganham a terceira tela na evidência (401 na carga/escrita/exclusão,
  storage zero, ids opacos e URL sem `usuarioId`). A tela exibe **valor, descrição e nomes de conta/categoria** de
  lançamentos na lista e no formulário (criação e edição, inclusive antes de salvar), com a observação no
  formulário: a exposição de screenshot/app switcher (RA8) é ampliada, sem mudar a decisão ou a severidade.
  Evidência: `npm run verify` **full verde** em 2026-12-01 —
  **30 suítes / 349 testes** (280 da F1-T02 + 69 novos: 11 de domínio, 15 de serviço, 39 da tela de
  lançamentos, 2 de rota/flag e 1 em cada tela de contas/categorias), typecheck, lint e export
  Web/iOS/Android. Nenhuma dependência nova e nenhum arquivo do web editado.
- **Revisão F1-T04-mobile (2026-12-01):** transferências entre contas na aba Lançamentos (linha consolidada,
  criação/edição/exclusão pela unidade `grupoId`). **Nenhum item promovido**: M4 continua `Mitigado`, agora com a
  prova também no `POST`/`PUT`/`DELETE` de transferências (chave por envio/reuso, `PUT` pela unidade com a `versao`
  das duas pernas e `DELETE` por `grupoId`); M1/M2/M3 ganham a quarta tela na evidência (401 na escrita/**exclusão**
  da transferência — a carga é a mesma `carregar` de Lançamentos, provada em `tests/lancamentos.test.tsx` —, storage
  zero, `grupoId` UUID vindo da API e sem `espacoId`/`usuarioId` no request).
  A linha e o formulário exibem **valor/descrição e nomes de conta da transferência**, ampliando RA8 (M5/SM8) sem
  mudar a decisão ou a severidade. A **falha fechada de `TRANSFERENCIA` (D35/D44) foi removida** (a de `AJUSTE`
  saiu na F1-T07-mobile). Evidência: `npm run verify` **full verde** em 2026-12-01 —
  **33 suítes / 397 testes** (349 da F1-T03 + 48 novos: 8 de domínio da consolidação, 16 de serviço, 24 da tela de
  transferências), typecheck, lint e export Web/iOS/Android. Nenhuma dependência nova e nenhum arquivo do web
  editado.
- **Revisão F1-T05-mobile (2026-12-01):** leitura de **saldos** na tela de Contas (`GET /api/financas/saldos`), sem
  escrita nova. **Nenhum item promovido**: M4 continua `Mitigado` (a rota é somente leitura, sem `Idempotency-Key`);
  M1/M2/M3 ganham a leitura na evidência (401 nos saldos chama `expire`, storage zero, request sem `espacoId`/
  `usuarioId`). A tela passa a exibir **saldo realizado/previsto por conta e os dois totais do servidor** — M5/SM8/
  **RA8 ampliados**, sem mudar a decisão (aceito, média) nem adicionar dependência. Rodada 1: data digitada
  (inclusive parcial) preservada, "Hoje" sem `data` em toda recarga, `errors[data]` sem duplicação e valor por conta
  oculto durante nova consulta (D65–D68). Evidência: `npm run verify` **full verde** em 2026-12-01 — **36 suítes /
  425 testes** (397 da F1-T04 + 28 novos: 2 de domínio/formatação, 9 de serviço, 17 da tela), typecheck, lint e
  export Web/iOS/Android. Nenhum arquivo do web editado.
- **Revisão F1-T06-mobile (2026-12-01):** a lista de Lançamentos migra para a **consulta paginada**
  (`GET /api/financas/lancamentos/consulta`, cursor keyset, `limite` 50), com *pull to refresh*, "Carregar mais",
  **filtros em bottom sheet**, **seleção com ações em lote** (`{id, versao}`, sem `Idempotency-Key`) e
  **histórico em tela própria** (`GET /{id}/historico`, sem IP/UA). **Nenhum item promovido**: M4 continua
  `Mitigado` (o lote é uma edição protegida pela versão, não uma criação; o histórico é leitura pura); M1/M2/M3
  ganham a consulta/histórico/lote na evidência (401 em todas as leituras e no lote, storage zero inclusive do
  texto de busca, request sem `espacoId`/`usuarioId`, histórico por id opaco **sem rota/deep link**). A tela passa
  a exibir **histórico com valor/descrição/autor** e o **texto de busca** digitado — M5/SM8/**RA8 ampliados**, sem
  mudar a decisão (aceito, média) nem adicionar dependência; a rota legada não é mais chamada pelo app (remoção
  F1-T10). Evidência: `npm run verify` **full verde** em 2026-12-01 — **40 suítes / 478 testes** (425 da F1-T05 + 53
  novos: 12 de domínio, 14 de serviço, 2 de formatação de instante, 18 da consulta/filtros/lote e 7 do histórico),
  typecheck, lint e export
  Web/iOS/Android. Nenhum arquivo do web editado.
- **Rodada 1 da revisão/auditoria da F1-T06-mobile (2026-12-01):** o 404 de conta/categoria no filtro é
  descartado com recarga única e aviso (D81); o "Carregar mais"/histórico cobrem **401** (sessão encerrada e
  estado limpo, sem nova consulta) e o lote tem **retentativa manual** após erro de rede, sem reenvio automático e
  com 409 na versão velha (D87). **Nenhum status promovido** — M4 continua `Mitigado` (a barreira é a `versao`) e
  M1/SM10 seguem `Parcial` (providers fora das telas). Nada de IP/UA, storage ou `Idempotency-Key` mudou; o
  histórico sem rota/deep link e o `useFocusEffect` do "Voltar" do Android não ampliam a superfície de URL. Gate
  full **verde** — **40 suítes / 488 testes**; evidência nas linhas de M1/M4/SM10 e em `docs/auto/DECISOES-F1.md`
  (D81–D88).
- **Revisão F1-T07-mobile (2026-12-01):** **ajuste de saldo** na aba Lançamentos —
  `POST /financas/ajustes` (`Idempotency-Key`), `PUT`/`DELETE /ajustes/{id}` com `versao` (só no PUT) e leitura
  estrita do `LancamentoFinanceiroResponse` com `direcaoAjuste`; modo “Ajuste de saldo” com direção Entrada/Saída,
  `pagoEm` opcional (nulo = pendente), sem categoria/moeda; lista com sinal da direção e “Sem categoria”, filtro
  `tipo=AJUSTE` e ajuste **fora do lote** (sem checkbox, ignorado por “Selecionar todos”); histórico com “Direção
  do ajuste”. **Nenhum item promovido**: M4 continua `Mitigado` (a chave só existe no `POST` de criação e o
  `PUT`/`DELETE` usam a `versao`/id); M1/M2/M3 ganham a escrita/edição/exclusão do ajuste na evidência (401 na
  escrita e exclusão chama `expire`, storage zero, id validado antes do `fetch`, sem id de espaço/usuário). A tela
  passa a exibir **valor/descrição/direção de ajustes** — M5/SM8/RA8 ampliados, sem mudar a decisão (aceito,
  média). A **falha fechada de `AJUSTE` (D35/D44) foi removida** (`LancamentoNaoSuportadoError` apagado) e nenhum
  arquivo do web foi editado. Evidência: `npm run verify` **full verde** em 2026-12-01 — **43 suítes / 527 testes**
  (488 da F1-T06 + 39 novos: 34 da entrega + 5 da rodada 1), typecheck, lint e export Web/iOS/Android.
- **Revisão F1-T08-mobile (2026-12-01):** a aba **Resumo** deixa de ser placeholder e consome
  `GET /api/financas/resumo` (leitura pura, sem query/corpo/`Idempotency-Key`), com saldo das contas ativas,
  previsto do fim do mês, saldo das arquivadas em **bloco separado** (RN-015/D243), receitas/despesas/resultado do
  mês e despesas por categoria raiz e próximas contas **literais** do servidor. **Nenhum item promovido**: M4
  continua `Mitigado` (rota somente leitura); M1/M2/M3 ganham a leitura na evidência (401 na carga → `expire`,
  storage zero, request sem id de espaço/usuário/parâmetros). A tela passa a exibir **saldo ativo/previsto/
  arquivadas, totais do mês e próximas contas (valor/descrição/conta/categoria)** — M5/SM8/**RA8 ampliados**, sem
  mudar a decisão (aceito, média) nem adicionar dependência. Evidência: `npm run verify` **full verde** em
  2026-12-01 — **46 suítes / 554 testes** (527 da F1-T07 + 27 novos: 9 de serviço, 5 de domínio, 13 da tela),
  typecheck, lint e export Web/iOS/Android; `docs/auto/DECISOES-F1.md` D102–D109.
- **Rodada 1 de revisão/auditoria da F1-T08-mobile (2026-12-01):** link do mês vira **"Ver todos os lançamentos"**
  (não aplica filtro), "Atualizar"/pull mantêm o **último resumo válido** na tela (skeleton só sem dados, geração
  descarta resposta antiga) e as asserções fixam receitas/despesas e a ordem/valores de `despesasPorCategoria`.
  **Endurecimento de segurança**: `lerResumo` valida `nome`/`descricao`/`contaNome`/`categoriaNome` com a regra da
  borda (controles/invisíveis/bidi/`<`/`>`, 80/200 — D110) e exige a `moeda` do item de `proximasContas` **igual à
  do envelope** (D111); o teto defensivo de 1.000 de `despesasPorCategoria` fica documentado fora do §8 (D112).
  **Nenhum status promovido** (M1/M2/M3/M5/SM8/SM10 inalterados). Evidência: gate full verde — **46 suítes / 558
  testes** (554 + 4: 2 de serviço e 2 da tela); `docs/auto/DECISOES-F1.md` D110–D113.
- **F1-T09-mobile (2026-12-01):** a aba **"+"** deixa o placeholder e vira o **lançamento rápido**
  (`src/features/financas/LancamentoRapidoScreen.tsx`): despesa, `dataHojeApi()`, `pagoEm` nulo, conta/categoria
  lembradas **só em memória do processo** (por usuário; ativas e da natureza; fallback para a única conta ativa),
  escrita pelo mesmo `POST /financas/lancamentos` com `Idempotency-Key` por sessão do formulário, trava de duplo
  envio e 401/409/404/413/422/429. `"Usar formulário completo"` registra apenas **uma intenção de UI em memória**
  (abre a criação em branco na aba Lançamentos; nenhum rascunho/valor é transferido) e lista/resumo revalidam no
  foco por uma **revisão em memória** (`src/domain/financas/revalidacao.ts`), sem cache. Repete M1/SM10 (401 na
  carga e na escrita → `expire`, limpando chave/memória/formulário), M2 (nada em `AsyncStorage`/`SecureStore`), M3
  (rota sem parâmetros/id) e **M4** (chave só no POST + trava síncrona). A tela mostra **valor, descrição, conta e
  categoria antes de salvar** — **M5/SM8/RA8 ampliados**, sem mudar a decisão (aceito, média) nem adicionar
  dependência. Evidência: `npm run verify` **full verde** em 2026-12-01 — **48 suítes / 582 testes** (558 da
  F1-T08 + 22 novos), typecheck, lint e export Web/iOS/Android; `docs/auto/DECISOES-F1.md` D114–D119.
- **Rodada 1 de revisão/auditoria da F1-T09-mobile (2026-12-02):** a aba "+" **revalida contas/categorias no foco**
  (a primeira conta criada em Planejar aparece ao voltar, preservando rascunho e seleção válida); o
  `AuthProvider.clear`/`expire` chamam `limparMemoriaLancamentoRapido` (logout/401 não deixam a memória do rápido) e
  o pedido de "Usar formulário completo" é **por usuário**; `corpoDoLancamento` reduz o corpo de criação/edição ao
  contrato **antes do `fetch`** (sem `moeda`/`pago`/`versao` no POST) e `contaValida`/`categoriaValida` aplicam a
  regra de texto da borda ao nome (80/60, sem `U+202E`). O refoco da descrição acontece no render seguinte e o
  feedback de sucesso tem `role=alert` + região viva. **Nenhum status promovido** (M1/M2/M3/M4/M5/SM8/SM10
  inalterados). Evidência: `npm run verify` **full verde** em 2026-12-02 — **48 suítes / 590 testes**; testes em
  `tests/lancamento-rapido.test.tsx` (foco/rascunho, `pagoEm`, 422 de chave, revisão, sessão), `lancamentos.test.tsx`
  (guarda do D117), `financas.test.tsx` (deep link da aba com a flag desligada), `financas-lancamentos-servico.test.ts`
  (corpo/allowlist) e as suítes de contas/categorias (nome); `docs/auto/DECISOES-F1.md` D120–D124.
- **F1-T10-mobile (2026-12-02):** último recorte da F1 mobile — **E2E de tela do MVP** em
  `tests/financas-mvp-e2e.test.tsx`, montando a **árvore real de `app/`** (`renderRouter('./app')`) e mockando só a
  borda HTTP no envelope do contrato. Percorre seletor/flag → Resumo (valores literais do §12.2, sem somar blocos) →
  Contas (criação com `Idempotency-Key`, saldos) → Categorias (subcategoria) → Lançamentos (despesa/receita,
  transferência, ajuste, filtro, "Carregar mais", lote e histórico) → "+" (rápido) → Planejar, com **401** na
  leitura do Resumo e na escrita do rápido, **409** na edição de conta e no lote e a prova de **storage zero**
  (`AsyncStorage.setItem` só para módulo/foco e sem dado financeiro; `SecureStore.setItemAsync` não chamado). O
  roteiro `docs/financas/E2E-MOBILE.md` (M1–M7) cobre **somente o que o aparelho prova** e **não foi executado**.
  **Nenhum status promovido** (M1/M2/M3/M4/M5/M8/M10/SM10/SM11/SM12/SM14/RA5/RA6/RA7/RA8 inalterados). Evidência:
  `npm test -- --silent` **49 suítes / 597 testes** (590 + 7) e `npm run verify` full verde em 2026-12-02;
  `docs/auto/DECISOES-F1.md` D125–D129.
- **Evidência do gate (F0):** `npm run verify` **full verde** em 2026-11-29 nesta sub-tarefa — **21 suítes / 172
  testes**, typecheck, lint e export Web/Android/iOS. A entrega da F0 é **somente documentação**. As revisões
  **F1-T01-mobile** (**24 suítes / 223 testes**), **F1-T02-mobile** (**27 suítes / 280 testes**),
  **F1-T03-mobile** (**30 suítes / 349 testes**), **F1-T04-mobile** (**33 suítes / 397 testes**),
  **F1-T05-mobile** (**36 suítes / 425 testes**), **F1-T06-mobile** (**40 suítes / 488 testes** na rodada 1),
  **F1-T07-mobile** (**43 suítes / 527 testes**), **F1-T08-mobile** (**46 suítes / 558 testes**),
  **F1-T09-mobile** (**48 suítes / 582 testes**; rodada 1 **48 / 590**) e **F1-T10-mobile** (**49 suítes / 597
  testes**) repetem o gate full em 2026-12-01/02 com as telas financeiras de Contas (com saldos), Categorias,
  Lançamentos, Transferências, Ajustes, consulta/filtros/lote, histórico, resumo/dashboard, lançamento rápido e o
  E2E de tela do MVP.
- **Como ler o status (mesmo vocabulário do documento web):**
  - `Mitigado` = implementado e provado no gate local;
  - `Parcial (fase)` = parte implementada, o resto tem fase dona;
  - `Planejado (fase)` = controle decidido, ainda não existe;
  - `Futuro (fase)` = ameaça de fase futura, controle a desenhar;
  - `Aceito (R#)` = risco registrado na seção de riscos aceitos, com "revisar em".
  O parêntese nomeia a **fase/tarefa dona** (ex.: `F1-T01-mobile`, `F2-T11`, `3.4`) ou o risco aceito (`R14`, `RA1`).

## 1. O que a revisão confirmou (realidade do app hoje)

| Item da seção 8 | O que o documento web supunha | O que o código mostra | Evidência |
|---|---|---|---|
| **M1** token | `SecureStore` nativo; memória na prévia Web | Parcial: o armazenamento é `SecureStore`/memória e logout/exclusão gravam `null`; o **401 encerra a sessão em `Api.call`, no `ModuloProvider` e nas telas financeiras** (`ContasScreen` com `carregar`/`carregarSaldos`, `CategoriasScreen`/`LancamentosScreen`/`ResumoScreen` chamam `expire`, inclusive nos formulários de transferência e ajuste e na carga do resumo), mas `AuthProvider.changePassword/deleteAccount/updateProfile`, `SettingsProvider` e `FocusProvider` fazem `request()` direto e ignoram o 401 (SM10) | `src/services/sessionStorage.ts:1,5,8-21`; `src/state/AuthProvider.tsx:38-42,53-56,58-89`; `src/features/financas/ContasScreen.tsx` (`carregar`/`carregarSaldos`), `CategoriasScreen.tsx`, `LancamentosScreen.tsx` (`tratarErroDeEscrita`/`tratarErroDeAcao`/`tratarErroDeAcaoTransferencia`/`carregar` → `expire`) e `ResumoScreen.tsx` (`carregar` → `expire`); `src/state/SettingsProvider.tsx:86-107`; `src/state/FocusProvider.tsx:26-57` |
| **M2** dado financeiro local | "só em memória; nada em `AsyncStorage`" | Parcial: as telas de Contas (com o card de **saldos**), Categorias, Lançamentos (incluindo os modos **Transferência** e **Ajuste**) e o **Resumo** mantêm os dados só em memória/estado e os testes negativos cobrem carga, criação, edição/exclusão, "Atualizar" e 401 sem `AsyncStorage`/`SecureStore`; as únicas chaves em `AsyncStorage` são tema, preferências de planejamento, foco e módulo ativo. O cache HTTP nativo ainda não tem prova em aparelho | `src/state/ModuloProvider.tsx:8`; `src/state/SettingsProvider.tsx:43-44`; `src/state/FocusProvider.tsx:17`; `src/theme/ThemeProvider.tsx:65`; `src/features/financas/ContasScreen.tsx`, `SaldosCard.tsx`, `CategoriasScreen.tsx`, `LancamentosScreen.tsx` e `ResumoScreen.tsx` (estado local); `tests/contas.test.tsx`, `tests/saldos.test.tsx`, `tests/categorias.test.tsx`, `tests/lancamentos.test.tsx`, `tests/transferencias.test.tsx`, `tests/ajustes.test.tsx` e `tests/resumo.test.tsx` "não grava ... em AsyncStorage/SecureStore (carga, criação, exclusão e 401)" |
| **M3** deep links | ids opacos; nunca `espacoId`/token por parâmetro | Parcial: `/financas/contas`, `/financas/categorias`, `/financas/lancamentos` e `/financas/resumo` não leem parâmetro (a rota do resumo **não tem query**); os ids usados em `PUT`/`DELETE`/`arquivar` vêm do item opaco da API, a transferência usa o `grupoId` **UUID** e o ajuste usa o `id` da linha na rota `/ajustes/{id}` (os dois validados antes do `fetch`); não há `espacoId` em `src/` ou `app/`; as rotas são protegidas por sessão e flag; as chamadas financeiras usam `request` direto (URL sem `usuarioId`). Falta a prova de 404 de recurso alheio no app (isolamento é do servidor/CA6/CA8 do web) e as próximas rotas com id | `app/(main)/financas/contas.tsx`; `app/(main)/financas/categorias.tsx`; `app/(main)/financas/lancamentos.tsx`; `app/(main)/financas/resumo.tsx`; `src/features/financas/{ContasScreen,CategoriasScreen,LancamentosScreen,ResumoScreen}.tsx`; `src/services/financas.ts`; `tests/financas-contas-servico.test.ts`, `tests/financas-categorias-servico.test.ts`, `tests/financas-lancamentos-servico.test.ts`, `tests/financas-transferencias-servico.test.ts`, `tests/financas-ajustes-servico.test.ts` e `tests/financas-resumo-servico.test.ts` "usa GET ... sem usuarioId" / "recusa grupoId fora do contrato antes de chamar a API" / "recusa id fora do contrato antes de chamar a API" / "usa GET sem query/corpo"; `app/_layout.tsx:22-25`; `app/(main)/financas/_layout.tsx`; `tests/financas.test.tsx` "deep link /financas/contas|categorias|lancamentos com a flag desligada volta para o Início" |
| **M8** MITM/pinning | HTTPS; sem pinning = R14 | HTTPS oficial em `config.ts`; o `app.json` **não declara** exceção ATS customizada; **o ATS efetivo do prebuild não foi verificado neste repositório** — confirmar no checklist do build assinado 3.4 e, se necessário, fixar `NSAllowsArbitraryLoads=false` via `ios.infoPlist`; sem network security config; **não há pinning**; o trust store é o do SO | `src/services/config.ts:8,10-26`; `app.json` (sem `ios.infoPlist`/exceção ATS); R14 da seção 5 do documento web |
| **M10** servidor arbitrário | `config.ts` HTTPS em produção; sem campo livre | Parcial: origem oficial por padrão, HTTP remoto é recusado, a sessão antiga é reescrita para `API_ORIGIN` e **não há campo "Servidor" nem campo de IP na UI**; **mas** `resolveApiOrigin` aceita **qualquer** origem HTTPS de `EXPO_PUBLIC_API_URL` e `IS_PRODUCTION_API` não é usado como guarda de build — um build errado pode enviar credenciais a outro host HTTPS. Resíduos: `normalizeServer` morto (SM6) e a guarda de build (dono/3.4) | `src/services/config.ts:8,10-30`; `src/state/AuthProvider.tsx:29-32`; `tests/config.test.ts:4-24`; `tests/navigation.test.tsx:42-60` |

**Leitura da mudança (F0 → F1):** a seção 8 foi escrita quando o app não tinha Finanças. A F0 deixou
M1 e M10 com parte do controle; a F1-T01-mobile acrescenta a primeira tela de escrita/saldo (Contas), prova o
teste negativo de persistência (M2), o id opaco nas escritas e a URL sem `usuarioId` (M3) e o 401 na própria tela
(M1/SM10); a F1-T02-mobile acrescenta a segunda tela de escrita (Categorias, **sem valor monetário**), com o mesmo
padrão de idempotência (M4), storage zero (M2) e 401 na tela (M1/SM10); a **F1-T03-mobile** acrescenta a terceira
tela de escrita e a **primeira com valor de lançamento** (Lançamentos), com o mesmo padrão de idempotência (M4),
storage zero (M2), 401 na carga/escrita/exclusão (M1/SM10) e ids opacos (M3); a **F1-T04-mobile** acrescenta as
**transferências** na mesma aba (linha consolidada, criação/edição/exclusão pela unidade), com M4 também no
`POST`/`PUT`/`DELETE`, storage zero, 401 na tela e o `grupoId` UUID opaco validado antes do `fetch`; a
**F1-T05-mobile** acrescenta a **leitura de saldos** na tela de Contas (`GET /api/financas/saldos`, somente
leitura), com 401 na própria leitura (M1/SM10), storage zero (M2) e request sem id de espaço/usuário (M3); a
**F1-T06-mobile** troca a lista pela **consulta paginada** (`/lancamentos/consulta`, cursor keyset, filtros,
"Carregar mais" e `FlatList` virtualizada), com **filtros em memória**, **lote** de lançamentos simples
(`{id, versao}`, sem chave) e **histórico** em tela própria sem IP/UA; a **F1-T07-mobile** acrescenta o **ajuste
de saldo** na mesma aba (direção `POSITIVO`/`NEGATIVO`, rota própria `/ajustes` para criar/editar/excluir, filtro
`tipo=AJUSTE`, fora do lote e sem categoria), repetindo 401 (M1/SM10), storage zero (M2), ids opacos/sem
`espacoId` (M3) e a barreira da versão (M4); a **F1-T08-mobile** acrescenta o **resumo/dashboard** na aba Resumo
(`GET /api/financas/resumo`, somente leitura, **sem query**), com 401 na carga (M1/SM10), storage zero (M2), request
sem id de espaço/usuário/parâmetros (M3) e nenhum cálculo no cliente (M4 não se aplica: a rota não escreve); a
**F1-T09-mobile** acrescenta o **lançamento rápido** na aba "+", reusando a escrita da F1-T03 (M4), com conta/
categoria lembradas **só em memória** (M2), 401 na carga/escrita (M1/SM10) e rota sem parâmetros (M3).
**M1 continua `Parcial`** porque os providers fora das telas ainda ignoram o 401. **M4** é o único item promovido a
`Mitigado` — nas escritas financeiras de **Contas, Categorias, Lançamentos, Transferências, Ajustes, lançamento
rápido e no lote** (M3 fica `Parcial`: as telas não usam id de deep link, mas o 404 de recurso alheio é prova do
servidor). M5/SM8 continuam **Aceito (RA8)**: Lançamentos, Transferências e Ajustes exibem valor/descrição (e nomes
de conta, e a direção no ajuste) na lista e no formulário (inclusive antes de salvar), o **lançamento rápido**
exibe valor/descrição/conta/categoria antes de salvar, a tela de Contas exibe saldo
inicial, **realizado/previsto e os totais**, a F1-T06 acrescenta a **busca/filtros** e o **histórico**
(valor/descrição/autor) na captura e a **F1-T08** acrescenta o **saldo das ativas, o previsto, o saldo das
arquivadas, receitas/despesas/resultado e as próximas contas (valor/descrição/conta/categoria)**, sem mudar a
decisão.

## 2. Tabela M1–M10 — revisão e assinatura

| ID | Ameaça específica do app | Controle revisado | Status revisado | Evidência rastreável | Fase dona / revisar em |
|---|---|---|---|---|---|
| **M1** | Token em armazenamento inseguro (`AsyncStorage`/backup do aparelho), log ou notificação | Token só em `SecureStore` nativo (Keychain/Keystore), nunca em `AsyncStorage` ou log; memória na prévia Web; logout/exclusão limpam o armazenamento; **401 encerra a sessão em toda chamada** | `Parcial (dono — SM10/3.4)` | `src/services/sessionStorage.ts:1,8-21` (único ponto de sessão; `deleteItemAsync` no logout); `src/state/AuthProvider.tsx:38-42,53-56,58-89`; `src/features/financas/ContasScreen.tsx` (`carregar`/`carregarSaldos`/`tratarErroDeEscrita`/`tratarErroDeAcao` chamam `expire` e fecham o formulário), `CategoriasScreen.tsx` e `LancamentosScreen.tsx` (`carregar`/`carregarMais`/`executarLote`/`tratarErroDeEscrita`/`tratarErroDeAcao`/`tratarErroDeAcaoTransferencia` chamam `expire`), `LancamentoRapidoScreen.tsx` (`carregar`/`salvar` chamam `expire` e limpam chave/memória/formulário), `HistoricoLancamentoScreen.tsx` (`carregar`/`carregarMais` chamam `expire`); `tests/navigation.test.tsx` "login real da interface protege rotas e abre as cinco áreas" (grava só via `sessionStorage.write`); `tests/api.test.ts` "envia credencial, preserva usuarioId e expira sessão em 401"; `tests/moduloProvider.test.tsx` "401 em /api/modulos encerra a sessão e falha fechado"; `tests/contas.test.tsx`, `tests/categorias.test.tsx`, `tests/lancamentos.test.tsx`, `tests/transferencias.test.tsx`, `tests/saldos.test.tsx`, `tests/lancamentos-consulta.test.tsx` ("401 no lote encerra a sessão e limpa a tela" e "401 no 'Carregar mais' encerra a sessão e não busca outra página"), `tests/lancamento-rapido.test.tsx` ("401 na carga encerra a sessão..." e "401 na escrita limpa formulário, chave e conta/categoria lembradas") e `tests/lancamentos-historico.test.tsx` ("401 no histórico encerra a sessão" e "401 no 'Carregar mais' do histórico encerra a sessão e não busca outra página") provam o 401 em leitura/escrita/lote/histórico; `grep` de `console.*` em `src/` só encontra o aviso de configuração (`src/services/config.ts:23`), sem token. **Gap:** `AuthProvider.changePassword/deleteAccount/updateProfile`, `SettingsProvider` e `FocusProvider` usam `request()` direto e ignoram o 401 (SM10) | dono/mobile — wrapper/callback `onUnauthorized` (SM10/3.4); Contas, Categorias, Lançamentos, Transferências, consulta/filtros, lote e histórico já cobrem a própria tela |
| **M2** | Saldo/lançamento persistido no aparelho (perda/roubo, backup, aparelho compartilhado) | Dado financeiro só em memória/estado; nada em `AsyncStorage` sem ADR (SEGURANCA-LGPD §2) | `Parcial (LGPD + dono — cache HTTP/build 4.0)` | `AsyncStorage` só guarda `organiza.theme`, `organiza.settings.v1`, `organiza.plan.v1:*`, `organiza.focus.v2:*` e `organiza-modulo-ativo` (`src/theme/ThemeProvider.tsx:65`; `src/state/SettingsProvider.tsx:43-44`; `src/state/FocusProvider.tsx:17`; `src/state/ModuloProvider.tsx:8`); as telas de Contas (com o card de **saldos**), Categorias e **Lançamentos** (incluindo o modo **Transferência**, a **consulta paginada, os filtros aplicados e o texto de busca**, a seleção e o **histórico**), a aba **Resumo** (dashboard) e o **lançamento rápido** (conta/categoria lembradas em memória do processo, por usuário, e rascunho em `useState`) mantêm dados/formulário/erros/rascunho em `useState`/`useRef` e **não** usam storage (`src/features/financas/{ContasScreen,SaldosCard,CategoriasScreen,LancamentosScreen,FiltrosLancamentosSheet,CategoriaLoteSheet,HistoricoLancamentoScreen,ContaFormulario,CategoriaFormulario,LancamentoFormulario,ResumoScreen,LancamentoRapidoScreen}.tsx`; `src/domain/financas/lancamento-rapido.ts` só ids); os testes negativos cobrem carga, criação, exclusão, 401, leitura de saldos, **filtros com texto**, **lote**, **histórico** e **resumo/"Atualizar"** sem `AsyncStorage.setItem`/`SecureStore.setItemAsync` (`tests/contas.test.tsx`, `tests/saldos.test.tsx`, `tests/categorias.test.tsx`, `tests/lancamentos.test.tsx`, `tests/transferencias.test.tsx`, `tests/lancamentos-consulta.test.tsx` "não grava filtros, busca nem lançamentos..." e `tests/lancamentos-historico.test.tsx` "não grava histórico..." e `tests/resumo.test.tsx` "nao grava resumo em AsyncStorage/SecureStore"). `tests/lancamento-rapido.test.tsx` "não grava nada em AsyncStorage/SecureStore (carga, criação e 401)" prova o rápido; o pedido de "Usar formulário completo" é um booleano de UI em memória, sem valor/descrição, e é **por usuário** (D121). Desde a rodada 1, `AuthProvider.clear`/`expire` chamam `limparMemoriaLancamentoRapido` e o teste "logout/expiração limpam a memória..." cobre a troca de sessão; a aba revalida contas/categorias no foco sem apagar o rascunho. O texto de busca **não** vai para URL/rota (vive só no estado da tela). **Rede:** o `AutorizacaoFilter` do web responde `Cache-Control: no-store`, mas o app **não tem prova de cache HTTP nativo**. O E2E do MVP (`tests/financas-mvp-e2e.test.tsx`) reforça a prova de storage zero no fluxo inteiro (criação/consulta/filtro/lote/histórico/rápido/401), com `AsyncStorage.setItem` só para módulo/foco e sem dado financeiro; a prova do cache no aparelho está no roteiro `docs/financas/E2E-MOBILE.md` (M2) | dono/QA — build 4.0 (prova de cache HTTP em aparelho: `E2E-MOBILE.md`) + LGPD (caches locais do SM12) |
| **M3** | Deep link (`expo-router`) abre tela/ID de outra pessoa ou injeta `espacoId`/token | Deep link só com ids opacos; nunca aceitar `espacoId`/token por parâmetro; toda leitura resolve o espaço no servidor; rota protegida por sessão e flag | `Parcial (servidor/ADR-0006 — app coberto)` | `/financas/contas`, `/financas/categorias`, `/financas/lancamentos`, `/financas/resumo` e `/financas/novoLancamento` não usam `useLocalSearchParams` (o resumo **não tem parâmetro nenhum** — a rota é o "hoje" do espaço e o serviço chama `GET /financas/resumo` sem query; o rápido é a aba "+", sem query/id, e "Usar formulário completo" leva só um booleano de UI em memória); o `id` das ações (`PUT`/`DELETE`/`arquivar`/`desarquivar`) vem do item devolvido pela API e a transferência usa o `grupoId` UUID da lista, **recusado antes do `fetch`** se não for UUID (`caminhoTransferencia`); a **consulta** usa só `de`/`ate`/`contaId`/`categoriaId`/`status`/`tipo`/`texto`/`limite`/`cursor` — nenhum id de espaço/usuário (`src/services/financas.ts`; `tests/financas-consulta-servico.test.ts` "envia só os filtros presentes..." e "usa GET na consulta paginada... sem usuarioId/espacoId"); o **histórico** usa o id opaco do lançamento/perna carregado, **sem rota nem deep link** (`HistoricoLancamentoScreen` é renderizado dentro da aba; `tests/lancamentos-historico.test.tsx`) e recusa id fora do contrato antes do `fetch` (`tests/financas-consulta-servico.test.ts` "devolve o cursor do histórico..."); o **lote** envia só `{id, versao}` de itens selecionados na própria resposta da consulta (`tests/financas-consulta-servico.test.ts` recusa ids/versões repetidos/inválidos antes do `fetch`); a leitura de saldos usa só `data`/`incluirArquivadas` na query (`saldos`), sem id; não há `espacoId` no app (grep); as rotas são protegidas por `Stack.Protected`/sessão (`app/_layout.tsx:22-25`, `app/(main)/_layout.tsx:17`) e pelo guard da flag (`app/(main)/financas/_layout.tsx`; `tests/financas.test.tsx` "deep link /financas/contas|categorias|lancamentos com a flag desligada volta para o Início"); as chamadas financeiras usam `request` direto, sem `?usuarioId=` (`src/services/financas.ts`; `tests/financas-*` "usa GET ... sem usuarioId"; `tests/financas-resumo-servico.test.ts` "usa GET sem query/corpo, com Bearer e sem Idempotency-Key"). O 404 de recurso alheio é do servidor (spec §8; CA6/CA8 do web) e o **histórico** trata o 404 com mensagem própria (`tests/lancamentos-historico.test.tsx` "404 explica...") | F2/F4 (telas financeiras novas com id) repetem a regra; o isolamento/404 alheio é do servidor (ADR-0005/0006, CA6/CA8 do web) e será revisto na F4 (ids/cursor) |
| **M4** | Offline/retry cria lançamento duplicado ou "finge" sucesso | Escrita financeira só online; uma `Idempotency-Key` por envio, reutilizada no retry; sem fila offline de escrita; erro visível quando não há rede | `Mitigado (F1-T01/T02/T03/T04/T07/T09-mobile — Contas, Categorias, Lançamentos, Transferências, Ajustes e lançamento rápido; F1-T06-mobile no lote)` | `src/services/financas.ts` envia `Idempotency-Key` **só** nos `POST` de criação (`/financas/contas`, `/financas/categorias`, `/financas/lancamentos`, `/financas/transferencias` e `/financas/ajustes`); `ContasScreen`/`CategoriasScreen`/`LancamentosScreen`/`LancamentoRapidoScreen` geram a chave por envio e a reusam enquanto o payload não muda, renovando após sucesso, alteração dos dados ou 422 `CHAVE_IDEMPOTENCIA_REUTILIZADA` (`chaveDoEnvio`); um 5xx/rede/429 preserva a chave para a retentativa e um segundo toque no mesmo frame é bloqueado pela trava síncrona (`enviando`); `PUT` não envia a chave e a transferência usa a `versao` das duas pernas, o ajuste a `versao` lida; `DELETE` é idempotente por contrato; **o lote (`POST /acoes-em-lote`) não usa `Idempotency-Key`**: envia `{id, versao}` por item, é atômico e um reenvio com versões velhas vira 409/404 sem reaplicar (`tests/financas-consulta-servico.test.ts` "omite pagoEm/categoriaId..." e "propaga 409..."; `tests/lancamentos-consulta.test.tsx` provas de corpo exato, 409/404 e recarga, e "erro de rede mantém a seleção; a retentativa manual com a versão velha vira 409, sem reenvio automático"); o **histórico é leitura pura** (não grava e não tem retry cego); não há fila/offline: dado só em memória e erro exibido (`ErrorState`/`erroCarga`/`erro`). Testes: `tests/financas-contas-servico.test.ts`, `tests/financas-categorias-servico.test.ts`, `tests/financas-lancamentos-servico.test.ts`, `tests/financas-transferencias-servico.test.ts` e `tests/financas-ajustes-servico.test.ts` "envia POST com Idempotency-Key..." / "não segue o Location do 201"; `tests/contas.test.tsx`, `tests/categorias.test.tsx`, `tests/lancamentos.test.tsx`, `tests/transferencias.test.tsx`, `tests/ajustes.test.tsx` e `tests/lancamento-rapido.test.tsx` "reusa a chave...", "renova a chave/Idempotency-Key...", "não dispara duas criações...", "401 encerra o formulário..." | Vale para as escritas financeiras seguintes: cada nova tela repete o padrão e o teste de reuso; revisar no build 4.0/F2 |
| **M5** | Screenshot/app switcher expõe valores | Proteção de tela sensível é decisão de UX/plataforma; por padrão, não persistir e não colocar valor em notificação | `Aceito (RA8)` | A tela de Contas mostra o saldo inicial e, desde a F1-T05, o **realizado/previsto de cada conta e os dois totais** no card de saldos (`src/features/financas/ContasScreen.tsx`, `SaldosCard.tsx`); a de **Lançamentos** mostra **valor, descrição e nomes de conta/categoria** de cada lançamento, **valor/descrição e nomes de conta das transferências** e **valor/descrição/direção dos ajustes** na lista e no formulário (criação e edição, inclusive antes de salvar), com a observação no formulário; desde a F1-T06 ela também mostra o **texto de busca digitado**, os **filtros aplicados** (conta/categoria/período/tipo) e o **histórico** com valor/descrição e autor (`LancamentosScreen.tsx`, `FiltrosLancamentosSheet.tsx`, `HistoricoLancamentoScreen.tsx`); Categorias exibe **nomes livres digitados pelo usuário** (`CategoriasScreen.tsx`); a aba **Resumo** exibe o **saldo das contas ativas, o previsto do fim do mês, o saldo das arquivadas (bloco separado), receitas/despesas/resultado do mês, despesas por categoria e as próximas contas** (data/tipo/descrição/conta/categoria/valor) (`ResumoScreen.tsx`) e o **lançamento rápido** exibe **valor, descrição, conta e categoria antes de salvar** (`LancamentoRapidoScreen.tsx`); todas entram na exposição de RA8; não há `expo-screen-capture`/`FLAG_SECURE`; plugins em `app.json:32-38` não incluem proteção de captura; os dados ficam só em memória e não há valor em notificação. A decisão de **aceitar** o risco está em RA8 (severidade média; revisar em F2/4.0) | F2/4.0 (dono — módulo habilitado); alternativa `expo-screen-capture`/blur fica como decisão do dono no build 4.0 |
| **M6** | Câmera/anexos (F2-T11) com URL pública, tipo falso ou EXIF | Armazenamento privado autenticado, validação de tipo real/tamanho, remoção de EXIF/GPS | `Futuro (F2-T11)` | Não há câmera, `expo-image-picker`, upload ou anexo no app; `app.json:32-38` não declara permissão de câmera/galeria e `src/features/financas/` não tem fluxo de anexo | F2-T11 |
| **M7** | Notificação/lembrete (F2-T09) mostra valor/descrição na lock screen | Notificação sem valor/descrição; abrir o app para ver o detalhe | `Futuro (F2-T09)` | Hoje o app só agenda lembrete de **tarefa** (`content: { title: 'Tarefa se aproximando', body: task.titulo }`) e foco (`src/services/reminders.native.ts:54-90`; `src/features/notifications/ReminderSync.tsx:12-25`); não há push externo nem notificação financeira. A regra vale para a F2: nada de valor/descrição de lançamento | F2-T09 (com teste de conteúdo da notificação) |
| **M8** | MITM no app (Wi-Fi hostil, proxy) | HTTPS obrigatório em produção; sem pinning | `Aceito (R14)` | `src/services/config.ts:8,10-26` usa `https://organizaai.evox.net.br` e recusa HTTP remoto (`tests/config.test.ts` "mantém desenvolvimento local, mas não permite downgrade HTTP remoto"); o `app.json` **não declara** exceção ATS customizada, mas o **ATS efetivo do prebuild não foi verificado neste repositório** — confirmar no checklist do build assinado 3.4 e, se necessário, fixar `NSAllowsArbitraryLoads=false` via `ios.infoPlist`; **não há pinning**. O risco R14 foi assumido no documento web e revisado aqui | Revisar no **build 4.0 do app** (dono/mobile/segurança — decidir pinning ou manter o aceite com revisão anual) e no checklist do build 3.4 |
| **M9** | Aparelho com root/jailbreak ou malware | Fora do controle da aplicação; `SecureStore` e não persistir dado financeiro reduzem o impacto | `Aceito (RA1)` | Sem controle de integridade de dispositivo (SafetyNet/DeviceCheck) no app; `sessionStorage` usa `SecureStore` (`src/services/sessionStorage.ts:11,18-19`) e o estado atual não persiste finanças (M2). Risco de plataforma, registrado em RA1 | dono/mobile — build 4.0 (avaliar atestação) e release 4.0 |
| **M10** | App aponta para servidor arbitrário (dev/build errado) | `config.ts` com HTTPS em produção; sem campo livre de servidor; **guarda de build** que reprove origem diferente da oficial | `Parcial (checklist 3.4)` | `src/services/config.ts:8,10-30` fixa a origem oficial e recusa HTTP remoto (`tests/config.test.ts:4-24`); não existe campo "Servidor" na UI (`tests/navigation.test.tsx:42-60` prova a normalização no **login**); a reescrita de uma sessão antiga para `API_ORIGIN` está em `src/state/AuthProvider.tsx:29-32`. **Gap:** `resolveApiOrigin` aceita **qualquer** origem HTTPS vinda de `EXPO_PUBLIC_API_URL` e `IS_PRODUCTION_API` (`config.ts:30`) **não é usado** como guarda de build; um build errado envia credenciais a outro host HTTPS. **Resíduos:** `normalizeServer` morto (SM6) e guarda de build (dono/3.4). **Aberto no 4.0? Sim, até a guarda `!IS_PRODUCTION_API` existir e ser testada** | 3.4 (guarda `!IS_PRODUCTION_API` no build + teste); revisar ao remover `normalizeServer` |

## 3. Ameaças e riscos específicos descobertos na F0 (SM)

> **Reatribuições da revisão F1-T01-mobile (2026-12-01):** SM1/SM3/SM5/SM10/SM11/SM14 → **F1-T10-mobile**;
> SM2 → **3.4** (núcleo do transporte); SM4/SM12/RA2/RA6 → **LGPD** (com F1-T10-mobile); M8/R14/RA1 →
> **F1-T10-mobile**. A tela de Contas cobre o próprio 401 (SM10) e não persiste dado financeiro (M2).
> **F1-T02-mobile (2026-12-01):** Categorias repete o 401 na tela (SM10), o storage zero (M2) e a idempotência
> no POST (M4); nada foi reatribuído de novo — os gaps restantes continuam com F1-T10-mobile/3.4/LGPD.
> **F1-T03-mobile (2026-12-01):** Lançamentos repete o 401 na carga/escrita/exclusão (SM10), o storage zero (M2)
> e a idempotência no POST (M4); **amplia o RA8** a valor/descrição de lançamento na lista e no formulário
> (criação e edição, inclusive antes de salvar). Nada reatribuído.
> **F1-T04-mobile (2026-12-01):** Transferências repetem o 401 na carga/escrita/exclusão (SM10), o storage zero
> (M2) e a idempotência no POST (M4); **ampliam o RA8** a valor/descrição e nomes de conta da transferência na
> linha e no formulário. A falha fechada de `TRANSFERENCIA` (D35/D44) foi removida. Nada reatribuído além disso.
> **F1-T05-mobile (2026-12-01):** a leitura de saldos repete o 401 na própria leitura (SM10) e o storage zero (M2);
> **amplia o RA8** a saldo realizado/previsto e aos dois totais na tela de Contas. É somente leitura (sem
> `Idempotency-Key`, sem escrita nova). Nada reatribuído.
> **F1-T06-mobile (2026-12-01):** a consulta paginada, os filtros, o lote e o histórico repetem o 401 em todas as
> leituras e no lote (SM10), o storage zero inclusive do texto de busca (M2), o request sem `espacoId`/`usuarioId`
> (M3) e o lote sem `Idempotency-Key` (M4); **ampliam o RA8** a texto de busca/filtros e histórico
> (valor/descrição/autor). A rota legada, o teto de 1.000 e o `Deprecation` saem na **F1-T10** (o app não a chama
> mais). O texto de busca pode aparecer no access log do servidor — **R21 (web)**, dono infraestrutura/F1-T10.
> Nada mais reatribuído.
> **F1-T07-mobile (2026-12-01):** o ajuste de saldo repete o 401 na carga/escrita/exclusão (SM10), o storage zero
> (M2), o id validado antes do `fetch` (M3) e a idempotência só no `POST` de criação (M4); **amplia o RA8** a
> valor/descrição/direção de ajustes. A falha fechada de **`AJUSTE` (D35/D44) foi removida** com
> `LancamentoNaoSuportadoError`. Nada reatribuído.
> **F1-T08-mobile (2026-12-01):** o resumo/dashboard repete o 401 na **carga** (M1/SM10), o storage zero (M2) e o
> request sem `espacoId`/`usuarioId`/**parâmetros** (M3; a rota não tem query); é **somente leitura**, então não há
> `Idempotency-Key`/`versao` e M4 não se aplica. **Amplia o RA8** a saldo das ativas, previsto, arquivadas,
> receitas/despesas/resultado, categorias e próximas contas. Nada reatribuído.

| ID | Risco/ameaça descoberta | Estado | Evidência | Mitigação/ação | Dona |
|---|---|---|---|---|---|
| **SM1** | `ApiError.message` de 4xx é exibido por telas legadas; `traduzirErroApi` existe, está testado e passou a ser consumido pelas telas financeiras, mas ainda **não por nenhuma tela legada** | `Parcial (dono — telas legadas/F2)` | `src/services/api.ts` sanitiza/limita `message` a 300 caracteres; `src/services/problem-details.ts` remove controles/bidi; `traduzirErroApi` é consumido pelas telas financeiras novas via `traduzirErroDeTransporte` (`src/domain/financas/problema-api.ts`; `ContasScreen`/`CategoriasScreen`/`LancamentosScreen` `problemaDe`), com `errors[]` por campo e nunca `detail`; telas legadas ainda fazem `setError(e.message)` (ex.: `src/features/tasks/TaskFormScreen.tsx:81`, `src/state/DataProvider.tsx:68`); `tests/api.test.ts` "4xx sanitiza e limita message..." e `tests/problema-api.test.ts`/`tests/contas.test.tsx`/`tests/categorias.test.tsx`/`tests/lancamentos.test.tsx` cobrem o novo consumo | Mitigação atual: texto sanitizado, sem HTML/`innerHTML`, `detail` nunca lido; 5xx/rede genéricos. Ação: migrar as telas legadas para `traduzirErroApi`/`traduzirErroDeTransporte` e testar que 4xx não vaza texto cru | dono/mobile — próxima passada de telas legadas (F2) |
| **SM2** | Corpo de 5xx ainda é lido/parseado por completo em `request()` | `Parcial (3.4 — núcleo do transporte)` | `src/services/api.ts`: o `await response.json()` ocorre antes do `if` de 4xx; o corpo de 500 é parseado, embora `message`/`code`/`campos` não sejam usados (`tests/api.test.ts` prova que 5xx não expõe texto). As telas de Contas, Categorias e Lançamentos não leem o corpo de 5xx (`problemaDe` usa texto genérico) | Mitigação atual: nada do 5xx é exibido; timeout de 10 s. Ação (3.4): mover o parse para o ramo 4xx **e** limitar o tamanho lido antes de `response.json()`; teste de que 5xx/corpo grande não é lido | 3.4 (núcleo do transporte) |
| **SM3** | `code`/`campos` são preenchidos também em 401/403/404 (a `message` é fixa) | `Parcial (3.4 — núcleo do transporte)` | `src/services/api.ts`: `code`/`campos` são atribuídos para qualquer 4xx antes da troca de mensagem fixa de 401/403/404; `traduzirErroDeTransporte` só os usa para montar o formulário, e a `message` fixa continua vencendo quando o código não tem texto próprio | Mitigação atual: `code`/`campos` são sanitizados (`problem-details.ts`) e as telas financeiras exibem a mensagem fixa/genérica; nenhuma tela usa campo de 401/403/404. Ação: restringir a leitura a 400/409/422 ou documentar que só a mensagem é exibida | 3.4 (núcleo do transporte) |
| **SM4** | Preferência `organiza-modulo-ativo` em `AsyncStorage` sobrevive a logout e exclusão de conta | `Aceito (RA2)` | `src/state/ModuloProvider.tsx:8,66-74` grava a preferência; `src/state/AuthProvider.tsx:53-56` (`clear`) só apaga a sessão, sem tocar no `AsyncStorage`; `tests/moduloProvider.test.tsx` "selecionar módulo grava e expõe a preferência" prova o conteúdo gravado (apenas `tarefas`/`financas`) | Dado não pessoal e não financeiro (módulo visível); decisão LGPD registrada em RA2. Ação (LGPD): decidir limpeza no logout/exclusão e, se limpar, testar | LGPD |
| **SM5** | Flag de Finanças fica cacheada até novo cold start; o servidor é a autoridade | `Parcial (dono/F2 — flag em sessão aberta)` | `src/state/ModuloProvider.tsx:36-53` lê `GET /api/modulos` uma vez por sessão/montagem, falha fechado e não revalida ao voltar do background; `src/state/RevalidateOnActive.tsx:11-25` revalida só `DataProvider` (Tarefas), não módulos; `app/(main)/financas/_layout.tsx` redireciona com a flag desligada; a tela de Contas trata 404/401 como erro visível com retry, mas **não** interpreta 404 como módulo desligado | Mitigação atual: default `false`, leitura única por sessão e guard. Ação (dono/F2): toda chamada financeira tratar 404 como módulo desligado (redirecionar/limpar estado) e teste de flag desligada em sessão já aberta | dono/F2 — quando a flag for ligada |
| **SM6** | `normalizeServer` morto aceita HTTP e IP/host arbitrário | `Aceito (RA3)` | `src/services/api.ts:12-21` aceita `http://` e adiciona porta 8080; **nenhuma chamada de produção** usa a função (`grep` só encontra a definição e `tests/api.test.ts:1-10`); a sessão usa `config.ts`/`API_ORIGIN` | Código inalcançável hoje; risco de uso futuro. Ação: remover na 3.4 (junto da limpeza do núcleo) e apagar o teste correspondente | 3.4 (limpeza do núcleo) |
| **SM7** | Token em memória na prévia Web | `Aceito (RA4)` | `src/services/sessionStorage.ts:5,10,17`: `Platform.OS === 'web'` mantém a sessão só em `webSession` (memória do processo); o **token** não vai para `localStorage`/`sessionStorage` | Fora do build de loja (a prévia Web é desenvolvimento). **As preferências** usam `AsyncStorage`, que na prévia Web é `localStorage` (SM12/RA4); o token não. Ação: se a prévia Web virar produto, exige decisão de autenticação (R1 do web) e teste de storage | 3.4 (se a prévia for publicada) |
| **SM8** | Screenshot/app switcher expõe valores financeiros | `Aceito (RA8)` | A tela de Contas mostra o saldo inicial e, desde a F1-T05, **realizado/previsto por conta e os totais** do card de saldos; a de **Lançamentos** mostra valor, descrição e nomes de conta/categoria na lista e no formulário (criação e edição, inclusive antes de salvar), com a observação no formulário; a **transferência** mostra valor/descrição e nomes de conta da origem/destino na linha e no formulário; desde a **F1-T06** também ficam na captura o **texto de busca**, os **chips de filtros aplicados** e o **histórico** com valor/descrição/autor, a **F1-T07** acrescenta o **valor/descrição/direção de ajustes** na lista e no formulário e a **F1-T08** acrescenta o **saldo das ativas, o previsto do fim do mês, o saldo das arquivadas, receitas/despesas/resultado do mês, as despesas por categoria e as próximas contas** (valor/descrição/conta/categoria) na aba Resumo (`src/features/financas/ContasScreen.tsx`, `SaldosCard.tsx`, `LancamentosScreen.tsx`, `FiltrosLancamentosSheet.tsx`, `HistoricoLancamentoScreen.tsx`, `ResumoScreen.tsx`) e a **F1-T09** o **valor, a descrição, a conta e a categoria do lançamento rápido antes de salvar** (`LancamentoRapidoScreen.tsx`); `app.json:32-38` não inclui `expo-screen-capture`; nenhum `FLAG_SECURE`/blur no app; nenhum valor em notificação | Decisão F1-T01-mobile: **aceitar** o risco (RA8) por não adicionar dependência nativa nesta tarefa; a F1-T03, a F1-T04, a F1-T05, a F1-T06, a F1-T07, a F1-T08 **e a F1-T09** ampliam a exposição sem mudar a decisão. A alternativa (blur no app switcher, `expo-screen-capture` ou flag Android) fica como decisão do dono e exige teste em aparelho; nunca colocar valor em notificação | Revisar em **F2/4.0** (quando o módulo for habilitado) e no build 4.0 do app |
| **SM9** | Notificações/anexos de Finanças (F2) podem vazar valor/descrição ou expor arquivo | `Futuro (F2-T09/F2-T11)` | Hoje só há lembrete de tarefa/foco (`src/services/reminders.native.ts:54-90`; `src/features/notifications/ReminderSync.tsx:12-25`) e nenhum anexo/câmera (`app.json:32-38`) | Ação F2: notificação sem valor/descrição; anexo em armazenamento privado autenticado, validação de tipo/tamanho e remoção de EXIF (M6/M7 do web) | F2-T09 e F2-T11 |
| **SM10** | 401 em chamadas diretas não encerra a sessão: token revogado continua na casca até logout manual | `Parcial (dono — 3.4/F2)` | As telas de Contas, Categorias, **Lançamentos**, **Transferências**, a **consulta/filtros**, o **lote**, o **histórico**, o **Resumo** e o **lançamento rápido** **cobrem o próprio 401**: a carga (`carregar`), a leitura de **saldos** (`carregarSaldos`), a leitura do **resumo** (`carregar`) e o "**Carregar mais**" (`carregarMais`/`carregarMais` do histórico) e o **lote** (`executarLote`) chamam `expire` e limpam o estado (lista/filtros/seleção/histórico/formulário/chave) (`tests/contas.test.tsx`, `tests/categorias.test.tsx` e `tests/lancamentos.test.tsx` "401 na carga encerra a sessão e não renderiza a lista"; `tests/saldos.test.tsx` "401 nos saldos delega ao fluxo de sessão existente"; `tests/resumo.test.tsx` "401 encerra a sessão e nao renderiza o dashboard"; `tests/lancamento-rapido.test.tsx` "401 na carga encerra a sessão..." e "401 na escrita limpa formulário, chave e conta/categoria lembradas"; `tests/lancamentos-consulta.test.tsx` "401 no lote encerra a sessão e limpa a tela"/"401 no 'Carregar mais' encerra a sessão e não busca outra página"; `tests/lancamentos-historico.test.tsx` "401 no histórico encerra a sessão"/"401 no 'Carregar mais' do histórico encerra a sessão e não busca outra página"; a tela de transferências usa a mesma `carregar` de Lançamentos); escrita/ação/exclusão fecham o formulário, descartam a chave e chamam `expire` (`tests/contas.test.tsx`/`tests/categorias.test.tsx` "401 encerra o formulário e delega ao fluxo de sessão existente"; `tests/lancamentos.test.tsx` "401 na escrita encerra o formulário e delega ao fluxo de sessão existente"; `tests/transferencias.test.tsx` "401 na escrita encerra o formulário e delega ao fluxo de sessão existente" e "401 na exclusão encerra a sessão e fecha a confirmação"). Continuam sem tratamento `src/state/AuthProvider.tsx:68-89` (`changePassword`/`deleteAccount`/`updateProfile`), `src/state/SettingsProvider.tsx:86-107` e `src/state/FocusProvider.tsx:26-57`, que usam `request()` direto; `Api.call` (`src/services/api.ts`) e `ModuloProvider` já chamam `expire` | Ação (dono/3.4): wrapper/callback `onUnauthorized` no transporte/providers (ou tratamento explícito em cada chamada) que limpe a sessão; testes em Settings/Focus/Auth provando que 401 chama `expire` e falha fechado. Contas (lista e saldos), Categorias, Lançamentos, Transferências, consulta/filtros, lote e histórico servem de referência | dono/mobile — tarefa de sessão do núcleo/3.4 |
| **SM11** | Backup/restauração do iOS pode migrar o token do Keychain para outro aparelho; no Android o plugin do SecureStore exclui do Auto Backup | `Aceito (RA5)` | `src/services/sessionStorage.ts:18` chama `setItemAsync` sem `keychainAccessible`; o padrão do `expo-secure-store` é `WHEN_UNLOCKED`, que migra na restauração; o plugin aplica regras de Auto Backup | Ação (mobile/segurança — build 4.0): decidir `WHEN_UNLOCKED_THIS_DEVICE_ONLY` e/ou `requireAuthentication`, testar restauração/backup e documentar; o token expira em até 7 dias | mobile/segurança — build 4.0 do app |
| **SM12** | Caches locais de preferências/planejamento/foco sobrevivem a logout e exclusão de conta; no iOS o `AsyncStorage` entra no backup iCloud por padrão (LGPD) | `Aceito (RA6)` | `src/state/SettingsProvider.tsx:43-44` (`organiza.settings.v1`, `organiza.plan.v1:<server>:<id>`), `src/state/FocusProvider.tsx:17` (`organiza.focus.v2:<server>:<id>`) gravam em `AsyncStorage`; `AuthProvider.clear` (`src/state/AuthProvider.tsx:53-56`) só apaga a sessão. **A tela de Contas não grava nada** (teste negativo). Android: as regras do plugin incluem só `sharedpref` e excluem o SecureStore; o SQLite `RKStorage` do AsyncStorage **não** entra nesse backup (confirmar no manifest gerado). iOS: o AsyncStorage fica em `Application Support` e entra no backup iCloud por padrão | Ação (LGPD): decidir limpeza no logout/exclusão (ou retenção com base legal), testar e registrar no RIPD; pode ser o mesmo item de RA2 | LGPD (com mobile) |
| **SM13** | Preferência local/flag de módulo tratada como autorização (R10 do web) — **baixo** | `Aceito (R10)` | A flag é UX; o servidor decide. `tests/financas.test.tsx` "flag desligada: seletor ausente e /financas volta para o Início", "não retoma Finanças com a flag desligada (fica na Home)" e "deep link /financas/contas com a flag desligada volta para o Início" provam que a preferência não abre o módulo; `GET /api/modulos` exige Bearer e conta ativa | Ação: o servidor deve responder 404/403 a recurso alheio/flag desligada; revisar no checklist F1-T10 (R10 do web). Não há autorização no cliente | F1-T10 (web) |
| **SM14** | Falha ao apagar o token no 401 ou logout offline mantém a sessão utilizável | `Aceito (RA7)` | `AuthProvider.expire` (`src/state/AuthProvider.tsx:38-42`) faz `void sessionStorage.write(null).catch(...)`; se a escrita falhar, o token pode voltar no próximo boot; `logout` (`:58-65`) mantém o token remoto válido por até 7 dias quando não há rede. A tela de Contas chama `expire`, mas herda essa falha | Ação (dono/3.4): repetir a limpeza/verificar no boot, tratar falha de escrita como estado seguro e testar; logout offline é decisão de UX/segurança | dono/mobile — tarefa de sessão/3.4 |

### 3.1 Lacunas de teste com fase dona

- [x] **F1-T10-mobile:** **E2E de tela do MVP** com a árvore real de `app/` (`renderRouter('./app')`) e `fetch` no
  envelope do contrato cobre seletor/flag, Resumo, Contas (criação + saldos), Categorias, Lançamentos (criação,
  transferência, ajuste, filtro, "Carregar mais", lote e histórico), rápido e Planejar, com **401** (Resumo e
  escrita do rápido), **409** (edição de conta e lote), **flag desligada**, **deep link `/financas` sem sessão
  (A7)** e storage zero — `tests/financas-mvp-e2e.test.tsx`. Isso é evidência **parcial** do §9.1 (parte funcional
  automatizada); **§9.4 (gate)** tem evidência real (**49 suítes / 597 testes**). A **execução do fluxo no aparelho**
  continua pendente do dono (item abaixo).
- [ ] **dono (build 4.0):** executar o **fluxo do MVP no aparelho** (§9.1) e o roteiro
  `docs/financas/E2E-MOBILE.md` no build de produção/ensaio — ATS/HTTPS efetivo/sem campo de servidor, cache HTTP
  nativo, backup do token iOS, app switcher/RA8, teclado/Safe Area/leitor de tela e Hermes/sem Web Crypto.
  **Não executado nesta tarefa**; §9.1 (aparelho), §9.2/§9.3 e §10 do checklist seguem pendentes do dono.
- [x] **F1-T10-mobile (A7):** deep link `/financas` sem sessão não abre a casca e mostra o login — o guard real é
  `Stack.Protected` em `app/_layout.tsx` **e** `if (!session) return null` no layout `(main)`; teste em
  `tests/financas-mvp-e2e.test.tsx` ("deep link /financas sem sessão...").
- [ ] **dono/3.4:** 401 em `AuthProvider.changePassword/deleteAccount/updateProfile`, `SettingsProvider` e
  `FocusProvider` encerra a sessão (SM10), com teste em cada provider. **Contas, Categorias, Lançamentos e
  Transferências já cobrem a própria tela.**
- [x] **F1-T01-mobile:** chamada financeira usa `request` direto e a URL **não** contém `usuarioId` (M3/A9) —
  `tests/financas-contas-servico.test.ts` "usa GET com incluirArquivadas e Bearer, sem usuarioId".
- [x] **F1-T01-mobile:** teste negativo de persistência financeira com a primeira tela (M2) —
  `tests/contas.test.tsx` "não grava dado financeiro em AsyncStorage/SecureStore (carga, criação, exclusão e 401)".
- [x] **F1-T02-mobile:** chamada de categorias usa `request` direto e a URL **não** contém `usuarioId` (M3) —
  `tests/financas-categorias-servico.test.ts` "usa GET com incluirArquivadas e Bearer, sem usuarioId".
- [x] **F1-T02-mobile:** teste negativo de persistência com a tela de Categorias (M2) —
  `tests/categorias.test.tsx` "não grava categoria em AsyncStorage/SecureStore (carga, criação, exclusão e 401)".
- [x] **F1-T02-mobile:** 401 na tela de Categorias fecha o formulário, descarta a chave e chama `expire` (M1/SM10) —
  `tests/categorias.test.tsx` "401 encerra o formulário e delega ao fluxo de sessão existente".
- [x] **F1-T03-mobile:** chamada de lançamentos usa `request` direto e a URL **não** contém `usuarioId` (M3) —
  `tests/financas-lancamentos-servico.test.ts` "usa GET na rota compatível, com Bearer e sem usuarioId/query".
- [x] **F1-T03-mobile:** teste negativo de persistência com a tela de Lançamentos (M2) —
  `tests/lancamentos.test.tsx` "não grava lançamento em AsyncStorage/SecureStore (carga, criação, exclusão e 401)".
- [x] **F1-T03-mobile:** 401 na carga/escrita da tela de Lançamentos fecha o formulário, descarta a chave e chama
  `expire` (M1/SM10) — `tests/lancamentos.test.tsx` "401 na carga encerra a sessão e não renderiza a lista" e
  "401 na escrita encerra o formulário e delega ao fluxo de sessão existente".
- [x] **F1-T04-mobile:** chamada de transferência usa `request` direto, a URL **não** contém `usuarioId` e o
  `grupoId` inválido é recusado antes do `fetch` (M3) — `tests/financas-transferencias-servico.test.ts`
  "recusa grupoId fora do contrato antes de chamar a API" e "usa DELETE pela unidade e aceita 204".
- [x] **F1-T04-mobile:** teste negativo de persistência com o fluxo de transferência (M2) —
  `tests/transferencias.test.tsx` "não grava transferência em AsyncStorage/SecureStore (carga, criação, exclusão
  e 401)".
- [x] **F1-T04-mobile:** 401 na escrita/exclusão da transferência fecha o formulário/confirmação, descarta a chave
  e chama `expire` (M1/SM10) — `tests/transferencias.test.tsx` "401 na escrita encerra o formulário e delega ao
  fluxo de sessão existente" e "401 na exclusão encerra a sessão e fecha a confirmação".
- [x] **F1-T05-mobile:** a leitura de saldos usa `request` direto, a URL **não** contém `usuarioId` e não há
  `Idempotency-Key` (M3) — `tests/financas-saldos-servico.test.ts` "primeira carga omite data e envia só
  incluirArquivadas, com Bearer e sem Idempotency-Key".
- [x] **F1-T05-mobile:** teste negativo de persistência com a leitura de saldos (M2) —
  `tests/saldos.test.tsx` "não grava saldo em AsyncStorage/SecureStore".
- [x] **F1-T05-mobile:** 401 nos saldos chama `expire` (M1/SM10) — `tests/saldos.test.tsx` "401 nos saldos delega
  ao fluxo de sessão existente".
- [x] **F1-T01/F1-T02-mobile:** 401 na **carga** (`GET`) encerra a sessão e não renderiza a lista (M1/SM10) —
  `tests/contas.test.tsx` e `tests/categorias.test.tsx` "401 na carga encerra a sessão e não renderiza a lista".
- [x] **F1-T06-mobile:** a lista de Lançamentos migrou para `/lancamentos/consulta` (cursor keyset, `limite` 50),
  com *pull to refresh*, "Carregar mais" e **`FlatList` virtualizada** — a dívida de performance da F1-T03 está
  fechada (`LancamentosScreen`; `tests/lancamentos-consulta.test.tsx` "primeira carga sem cursor...", "pull to
  refresh..." e "lista virtualizada com muitos itens...").
- [x] **F1-T06-mobile:** a consulta/histórico/lote usam `request` direto, sem `usuarioId`/`espacoId`, e o lote não
  envia `Idempotency-Key` (M3/M4) — `tests/financas-consulta-servico.test.ts` e
  `tests/lancamentos-consulta.test.tsx`.
- [x] **F1-T06-mobile:** teste negativo de persistência com filtros/texto de busca, lote e histórico (M2) —
  `tests/lancamentos-consulta.test.tsx` "não grava filtros, busca nem lançamentos..." e
  `tests/lancamentos-historico.test.tsx` "não grava histórico...".
- [x] **F1-T06-mobile:** 401 na consulta/"Carregar mais"/histórico/lote chama `expire` e limpa lista, filtros,
  seleção e histórico (M1/SM10) — `tests/lancamentos-consulta.test.tsx` "401 no lote encerra a sessão e limpa a
  tela" e `tests/lancamentos-historico.test.tsx` "401 no histórico encerra a sessão".
- [x] **F1-T06-mobile:** o histórico não renderiza IP/UA nem campos técnicos do snapshot (o serviço reduz aos
  campos conhecidos) — `tests/financas-consulta-servico.test.ts` e `tests/lancamentos-historico.test.tsx` "abre o
  histórico... nunca IP/UA".
- [x] **F1-T08-mobile:** a leitura do resumo usa `request` direto, sem query e sem `usuarioId`/`espacoId` (M3) —
  `tests/financas-resumo-servico.test.ts` "usa GET sem query/corpo, com Bearer e sem Idempotency-Key".
- [x] **F1-T08-mobile:** teste negativo de persistência com o resumo, inclusive após "Atualizar" (M2) —
  `tests/resumo.test.tsx` "nao grava resumo em AsyncStorage/SecureStore".
- [x] **F1-T08-mobile:** 401 na carga do resumo chama `expire` e não renderiza o dashboard (M1/SM10) —
  `tests/resumo.test.tsx` "401 encerra a sessão e nao renderiza o dashboard".
- [ ] **dono/QA (build 4.0):** cache HTTP nativo não reutiliza resposta financeira (M2/A5); o `no-store` do
  `AutorizacaoFilter` é do web e falta a prova em aparelho. **Roteiro:** `docs/financas/E2E-MOBILE.md` §4.
- [ ] **3.4:** guarda de build reprova `!IS_PRODUCTION_API` (M10) e `normalizeServer` é removido (SM6/RA3);
  checklist §10.2.
- [ ] **mobile/segurança (build 4.0):** decisão de backup do token
  (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`/`requireAuthentication`) e teste correspondente (SM11/RA5). **Roteiro:**
  `E2E-MOBILE.md` §5 (dono).
- [ ] **LGPD:** limpeza dos caches `organiza.settings.v1`, `organiza.plan.v1:*` e
  `organiza.focus.v2:*` no logout/exclusão, com teste (SM12/RA6). **Roteiro:** `E2E-MOBILE.md` §9 (dono).
- [ ] **dono/3.4:** falha de `sessionStorage.write(null)` no 401 e logout offline não deixam sessão reutilizável
  (SM14/RA7). **Roteiro:** `E2E-MOBILE.md` §9 (dono).

## 4. Riscos aceitos do app

> R14 mantém o ID do documento web; **R10 (web)** é referenciado em SM13 e **R21 (web)** foi acrescentado na
> F1-T06-mobile (texto de busca no access log). `RA1`–`RA8` são riscos **novos, específicos do app**, registrados
> nesta assinatura; ao fechar a fase, o dono pode refleti-los na seção 8 do `organiza-ai-web` (o executor não edita
> o web).

| ID | Risco | Severidade | Aberto no lançamento 4.0? | Motivo | Revisar em |
|---|---|---|---|---|---|
| **R14** | App sem certificate pinning | Baixo | Sim (aceito) — decisão no build 4.0 | HTTPS + trust store do SO é o padrão atual; pinning exige rotação de certificado e processo de release. O web ainda diz "Não — F0-T09-mobile"; a revisão manteve o risco aceito e **não decidiu pinning nesta tarefa**. **Ação do dono:** ao linkar esta assinatura, ratificar/atualizar a linha R14 do web | mobile/segurança — build 4.0 do app (decidir pinning/aceite); dono ratifica/atualiza R14 do web ao fechar a fase; revisão anual/release 4.0 |
| **RA1** | Aparelho com root/jailbreak ou malware lê o que está em memória/`SecureStore` comprometido | Médio | Sim (aceito) | Fora do controle da aplicação; `SecureStore` e não persistir finanças reduzem o impacto. Atestação de dispositivo tem custo e falso negativo | dono/mobile — build 4.0 (avaliar atestação) e release 4.0 |
| **RA2** | Preferência `organiza-modulo-ativo` sobrevive ao logout/exclusão de conta | Baixo | Sim (aceito) | Guarda apenas `tarefas`/`financas`, sem dado pessoal ou financeiro; apagar no logout é decisão de minimização, não de segurança. **Só essa chave**; os demais caches locais são SM12/RA6 | LGPD; limpar se o RIPD exigir |
| **RA3** | `normalizeServer` morto aceita HTTP/IP e pode ser reintroduzido por engano | Baixo | Não — remover na 3.4 | Código inalcançável; `config.ts` é a única configuração real. O risco é de manutenção, não de exploração atual | 3.4 (remover e apagar o teste) |
| **RA4** | Token em memória na prévia Web | Baixo | Não — fora do build de loja | O **token** não vai para `localStorage`/`sessionStorage`; as **preferências** usam `AsyncStorage`, que na prévia Web é `localStorage`, e podem conter tarefas/plano/foco (SM12/RA6). A prévia é desenvolvimento e não é distribuída nas lojas | 3.4 (se a prévia for publicada) e decisão de autenticação do web (R1) |
| **RA5** | Token no Keychain pode migrar em backup/restauração do iOS (SM11) | Médio | Sim (aceito) — decisão no build 4.0 | `setItemAsync` sem `keychainAccessible` usa `WHEN_UNLOCKED` por padrão; o token expira em até 7 dias. O Android exclui o SecureStore do Auto Backup pelo plugin | mobile/segurança — build 4.0 (decidir `WHEN_UNLOCKED_THIS_DEVICE_ONLY`/`requireAuthentication` e testar) |
| **RA6** | Caches locais de LGPD (`settings`, `plan`, `focus`) sobrevivem a logout/exclusão e, no iOS, entram no backup iCloud (SM12) | Médio | Sim (aceito) — decisão LGPD | São dados de tarefas/planejamento/foco, não financeiros, mas continuam no aparelho após a exclusão de conta. **iOS:** `AsyncStorage` em `Application Support` entra no backup iCloud por padrão (vetor real; `NSURLIsExcludedFromBackupKey`/plugin se for excluir). **Android:** as regras do plugin incluem só `sharedpref` e excluem o SecureStore; o SQLite do AsyncStorage não entra nesse backup (confirmar no manifest) | LGPD: limpar no logout/exclusão ou definir base legal/retenção, com teste |
| **RA7** | Falha ao apagar o token no 401 ou logout offline mantém a sessão reutilizável (SM14) | Baixo | Sim (aceito) — dono/3.4 | `expire` não repete a escrita; o logout offline deixa o token remoto válido por até 7 dias. A sessão é local e o token é opaco/expira | dono/mobile — tarefa de sessão/3.4 (repetir/verificar a limpeza e testar; decidir UX do logout offline) |
| **RA8** | Captura de tela/app switcher mostra o saldo inicial da conta, **realizado/previsto e os totais de saldos**, nomes livres de categoria, **valor/descrição de lançamentos, transferências e ajustes (com a direção)** na lista e no formulário (criação e edição, inclusive antes de salvar), com a observação no formulário, o **texto de busca** e os **filtros aplicados**, o **histórico de alterações** com valor/descrição/autor, o **resumo do mês** (saldo das ativas, previsto, arquivadas, receitas/despesas/resultado, categorias e próximas contas) e o **lançamento rápido** (valor/descrição/conta/categoria antes de salvar) (M5/SM8) | Médio | Sim (aceito) — F1-T01-mobile (ampliado na F1-T02, na F1-T03, na F1-T04, na F1-T05, na F1-T06, na F1-T07, na F1-T08 e na F1-T09) | Primeira tela com saldo em produção. A F1-T02 acrescentou **nomes de categoria digitados pelo usuário**, a **F1-T03** o **valor e a descrição de cada lançamento na lista e no formulário** (inclusive na criação, antes de salvar), a **F1-T04** o **valor/descrição e os nomes de conta das transferências** (linha consolidada e formulário), a **F1-T05** o **saldo realizado/previsto por conta e os dois totais** do card de saldos, a **F1-T06** o **texto de busca**, os **chips de filtros** e o **histórico com valor/descrição/autor**, a **F1-T07** o **valor/descrição/direção dos ajustes** na lista e no formulário, a **F1-T08** o **resumo do mês** (saldo das contas ativas, previsto do fim do mês, saldo das arquivadas, receitas/despesas/resultado, despesas por categoria e próximas contas com valor/descrição/conta/categoria) e a **F1-T09** o **lançamento rápido** (valor/descrição/conta/categoria antes de salvar, inclusive conta/categoria lembradas). Não há `expo-screen-capture`/`FLAG_SECURE`; adicionar proteção nativa exigiria **dependência nova** (critério de escalonamento) e teste em aparelho. Mitigações existentes: dado só em memória/estado (nenhum storage financeiro, M2), sessão autenticada, sem valor em notificação, captura exige aparelho desbloqueado e app em primeiro plano. A decisão de **aceitar** o risco não muda com a ampliação; a alternativa (blur no app switcher, `expo-screen-capture` iOS/Android ou `FLAG_SECURE`) fica explicitamente como **decisão do dono** | Revisar em **F2/4.0** (quando o módulo for habilitado) e no build 4.0 do app |
| **R21 (web)** | Texto de busca da consulta (`?texto=`) pode aparecer no `access.log` do Nginx | Baixo | Sim (aceito) — dono infraestrutura/build 4.0 | O app também consulta `GET /lancamentos/consulta?texto=...`; o texto **não** vai para storage/rota do aparelho, mas a query pode ser registrada no servidor. Mudar o contrato (busca por POST) ou sanitizar o `log_format` está fora desta sub-tarefa; o risco já foi registrado como **R21** na assinatura web | Infraestrutura — janela 4.0 (log sem query ou busca por POST); revisar no checklist de release |

## 5. Itens que dependem do dono

1. **Assinatura humana antes do release 4.0:** esta assinatura foi feita no modo autônomo e corrigida após a
   auditoria da rodada 1. O dono deve revisar e linkar `docs/financas/THREAT-MODEL-MOBILE.md` na seção 8 do
   `../organiza-ai-web/docs/financas/THREAT-MODEL.md` ao fechar a F0, **ratificando/atualizando a linha R14 do web**
   (hoje "Não — F0-T09-mobile"); a seção web continua pendente até lá.
2. **Upgrade do Expo SDK (P0 do 3.4):** advisories de DoS em dependências de build/deep link; exige
   `npx expo install`/upgrade e novo gate. Não foi feito nesta tarefa (critério de escalonamento).
3. **Proteção de screenshot/app switcher (M5/SM8):** **decidida na F1-T01-mobile**: risco **aceito (RA8)** por
   não adicionar dependência nativa nesta tarefa. A F1-T02 acrescentou **nomes livres de categoria**, a F1-T03
   **valor/descrição de lançamentos na lista e no formulário (inclusive antes de salvar)**, a F1-T04
   **valor/descrição e nomes de conta das transferências**, a F1-T05 **saldo realizado/previsto por conta e os
   totais**, a F1-T06 **texto de busca, filtros aplicados e histórico (valor/descrição/autor)** e a **F1-T08**
   **saldo das ativas, previsto, arquivadas, receitas/despesas/resultado, categorias e próximas contas** à exposição,
   sem mudar a decisão/severidade. A alternativa (`expo-screen-capture`, blur no app switcher ou `FLAG_SECURE`) fica
   explicitamente como **decisão do dono** e exige dependência/teste em aparelho; revisar em F2/4.0 (dono).
4. **Certificate pinning (R14):** decisão no **build 4.0 do app** (mobile/segurança); se mantiver o risco, definir
   revisão anual e processo de rotação.
5. **LGPD — preferência de módulo após logout/exclusão (RA2):** decidir se a minimização exige limpar
   `organiza-modulo-ativo`; não há dado financeiro nessa chave. Dona: LGPD.
6. **Build de produção — `EXPO_PUBLIC_API_URL`:** criar a guarda de build que reprove `!IS_PRODUCTION_API`
   (`src/services/config.ts:30` existe, mas não é usada) e garanta que o build de loja usa a origem HTTPS oficial;
   teste no checklist 3.4. Até lá, M10 fica `Parcial`.
7. **Notificações/anexos de Finanças (F2):** manter a regra de não exibir valor/descrição e de anexo privado; decidir
   fornecedor/armazenamento na F2.
8. **401 em chamadas diretas (SM10):** as telas de Contas, Categorias, Lançamentos e Transferências já cobrem o
   próprio 401. Falta decidir o wrapper/callback `onUnauthorized` e aplicá-lo em
   `AuthProvider`/`SettingsProvider`/`FocusProvider`, com testes; dono/mobile — tarefa de sessão do núcleo/3.4.
9. **Backup do token no iOS (SM11/RA5):** decidir `WHEN_UNLOCKED_THIS_DEVICE_ONLY` e/ou `requireAuthentication` no
   `expire`/`write` do SecureStore e testar restauração; o Android já exclui o SecureStore do Auto Backup. Dona:
   mobile/segurança — build 4.0 do app.
10. **Caches locais de LGPD (SM12/RA6):** decidir a limpeza de `organiza.settings.v1`, `organiza.plan.v1:*` e
    `organiza.focus.v2:*` no logout/exclusão (ou a base legal de retenção), com teste e registro no RIPD; no iOS,
    decidir se exclui do backup iCloud (`NSURLIsExcludedFromBackupKey`/plugin + teste). Dona: LGPD.
11. **Falha ao limpar a sessão (SM14/RA7):** repetir/verificar a limpeza no boot, tratar falha de `write(null)` e
    decidir o comportamento do logout offline, com teste. Dono/mobile — tarefa de sessão/3.4.
12. **Cache HTTP nativo (M2/A5):** provar em aparelho que resposta financeira não é reutilizada do cache; dono/QA —
    build 4.0 do app. **Roteiro pronto e não executado:** `docs/financas/E2E-MOBILE.md` §4 (dono/QA).
13. **Corpo de 5xx e limite de leitura (SM2):** mover o parse para o 4xx e limitar bytes antes de `response.json()`;
    dona: 3.4.
14. **Categorias financeiras (F1-T02-mobile):** entregue em 2026-12-01 repetindo o padrão de Contas (idempotência
    no POST, `versao` no PUT, 401/409/404/429 e teste negativo de storage); a evidência está nas linhas de
    M1/M2/M3/M4 e em `docs/auto/DECISOES-F1.md` (D18–D27). Resta a validação visual/leitor de tela em aparelho
    físico (dono) e o cache HTTP/401 dos providers seguem com dono/3.4.
15. **Lançamentos (F1-T03-mobile):** entregue em 2026-12-01 — primeira tela com **valor de lançamento** (lista,
    criação, edição e exclusão), `Idempotency-Key` no POST, `versao` no PUT, aviso de RN-014, conta/categoria
    arquivada só no histórico já usado, 409/404/401/413/422/429 e storage zero. Evidência nas linhas de
    M1/M2/M3/M4/M5/SM8/SM10 e em `docs/auto/DECISOES-F1.md` (D34–D45). **Limitações registradas:** a falha
    fechada de `TRANSFERENCIA` foi removida na F1-T04-mobile e a de **`AJUSTE` na F1-T07-mobile** (D35/D44) — a
    flag `app.modulos.financas.habilitado` permanece `false` até o fechamento da fase; o limite de 1.000 da rota de
    compatibilidade (acima → 422 `CONSULTA_MUITO_AMPLA`) e a lista sem virtualização foram **fechados na
    F1-T06-mobile** (o app usa `/consulta` e `FlatList`; a rota legada/teto saem na F1-T10); não há saldo/totais na
    lista (F1-T05). Validação visual/leitor de tela em aparelho físico continua com o dono.
16. **Transferências (F1-T04-mobile):** entregue em 2026-12-01 — linha consolidada das duas pernas (`Origem →
    Destino`, valor sem sinal, `completa`/`parcial`/`divergente`), modo Transferência no formulário da aba
    Lançamentos, `Idempotency-Key` no POST, `PUT`/`DELETE` por `grupoId` (UUID validado antes do `fetch`) com a
    `versao` das duas pernas, 409/404/401/422/429, mesma conta/aviso de moedas, contas arquivadas só na edição e
    storage zero. Evidência nas linhas de M1/M2/M3/M4/M5/SM8/SM10 e em `docs/auto/DECISOES-F1.md` (D46–D52).
    **Limitações:** a aba "+" não foi alterada nesta tarefa (entregue na **F1-T09**); o filtro por conta do RF-03 ganhou caso de uso na
    **F1-T06** (bottom sheet); saldos/totais são F1-T05; a chave de idempotência só em memória (fechar o app perde
    a retentativa) segue como risco aceito (W12 do web); validação visual/leitor de tela em aparelho físico
    continua com o dono.
17. **Saldos (F1-T05-mobile):** entregue em 2026-12-01 — **somente leitura** de `GET /api/financas/saldos` na tela
    de Contas: primeira carga sem `data` e campo com o `hoje` do servidor, "Hoje" reconsulta sem `data`, "Ver
    saldo" aplica a data digitada, toggle de arquivadas sob demanda (RN-015), realizado/previsto por conta na
    linha e os **dois totais do servidor** no card (sem soma no cliente), `errors[data]` no campo, erro
    independente da lista com retry próprio, recarga pós-escrita/pull/"Atualizar", 401 → `expire` e storage zero.
    Evidência nas linhas de M1/M2/M3/M5/SM8/SM10 e em `docs/auto/DECISOES-F1.md` (D57–D64; rodada 1 D65–D69).
    **Limitações:** filtros/paginação foram entregues na **F1-T06**; o dashboard foi entregue na **F1-T08-mobile**
    (medição de p95 e a borda do total com perna arquivada seguem com a F1-T10/owner); o ajuste foi entregue na
    **F1-T07-mobile**; resposta fora do contrato vira
    erro com retry (o `—` fica como defesa do formatador); validação visual/leitor de tela em aparelho físico
    continua com o dono.
18. **Consulta/filtros/lote/histórico (F1-T06-mobile):** entregue em 2026-12-01 — a lista migra para
    `/lancamentos/consulta` (cursor keyset, `limite` 50) em `FlatList` com pull-to-refresh/"Carregar mais" sem
    duplicar; filtros em bottom sheet (período/conta/categoria/status/tipo/texto só em memória, `de > ate` no
    cliente e `errors[]` no campo); seleção de lançamentos simples (teto 100, transferência fora) com as quatro
    ações atômicas, `{id, versao}` e sem `Idempotency-Key`; histórico em tela própria por lançamento/perna, sem
    IP/UA. Evidência nas linhas de M1/M2/M3/M4/M5/SM8/SM10 e em `docs/auto/DECISOES-F1.md` (D70–D80).
    **Limitações:** keyset não é snapshot (toda escrita recarrega a primeira página); data parcial no filtro não
    vira filtro; busca full scan e `?texto=` no access log (R21, infra/F1-T10); a rota legada/teto/`Deprecation`
    saem na F1-T10; validação visual/leitor de tela em aparelho físico continua com o dono.
19. **Ajuste de saldo (F1-T07-mobile):** entregue em 2026-12-01 — modo “Ajuste de saldo” no formulário da aba
    Lançamentos (direção `POSITIVO`/`NEGATIVO` → Entrada/Saída, `pagoEm` opcional, **sem categoria/moeda**),
    `POST /financas/ajustes` com `Idempotency-Key` e `PUT`/`DELETE /financas/ajustes/{id}` com a `versao` lida
    (só no PUT; `Location` não seguido); resposta validada com `direcaoAjuste`; linha com sinal da direção,
    “Sem categoria” e “Ajuste de entrada/saída”; filtro `tipo=AJUSTE`; ajuste **fora do lote** (sem checkbox,
    ignorado por “Selecionar todos” e pelo corpo); histórico com “Direção do ajuste”; 409/404 encerram a edição e
    recarregam, 422/429 (`Retry-After`)/401 no padrão e storage zero. Evidência nas linhas de
    M1/M2/M3/M4/M5/SM8/SM10 e em `docs/auto/DECISOES-F1.md` (D89–D97). **Limitações:** `direcaoAjuste` nulo num
    `AJUSTE` é resposta fora do contrato (retry; a API/DB garantem a direção); a aba "+" foi entregue na
    **F1-T09**; o
    resumo/dashboard foi entregue na **F1-T08-mobile**; validação visual/leitor de tela em aparelho físico
    continua com o dono.
20. **Resumo/dashboard (F1-T08-mobile):** entregue em 2026-12-01 — `GET /api/financas/resumo` (somente leitura, sem
    query), saldo das ativas + previsto no card, arquivadas em **bloco separado e fora do total** (RN-015/D243),
    receitas/despesas/resultado literais (negativo destacado), despesas por categoria raiz na ordem do servidor com
    cor validada e próximas contas na ordem do servidor; `lerResumo` recusa o §8 fora do contrato (erro com retry),
    "Atualizar"/pull descartam resposta antiga por geração, 401 → `expire` e storage zero. Evidência nas linhas de
    M1/M2/M3/M5/SM8/SM10 e em `docs/auto/DECISOES-F1.md` (D102–D109; rodada 1 D110–D113). **Limitações:** os links de mês/categoria
    abrem a aba Lançamentos **sem filtro** (a tela não recebe params; filtro por mês/categoria/dia/tipo exige
    mudança própria — F1-T10/tarefa futura) e as próximas contas são só exibidas; p95/consulta única/`REPEATABLE
    READ`/teto `2^53-1` seguem com F1-T10/owner; validação visual/leitor de tela em aparelho físico com o dono.

## 6. Assinatura

**F0-T09-mobile assinada em 2026-11-29 no modo autônomo pelo orquestrador `/auto-fase F0`, sem revisão humana —
versão corrigida após a auditoria da rodada 1.**

- **Correção após auditoria:** a primeira versão (commit `4c56f67`) declarava **M1** e **M10** como `Mitigado`. A
  auditoria apontou achado **alto**: o 401 só encerra a sessão em `Api.call`/`ModuloProvider` (SM10) e
  `resolveApiOrigin` aceita qualquer origem HTTPS de build, sem guarda de `IS_PRODUCTION_API` (M10). Esta versão
  rebaixa **M1 → `Parcial`** (na época F1-T01-mobile; hoje F1-T10-mobile) e **M10 → `Parcial (checklist 3.4)`**,
  acrescenta **SM10–SM14** e **RA5–RA7**, e mantém **o código inalterado**; os gaps ficam com F1/3.4/LGPD.
- **Revisão F1-T01-mobile (2026-12-01, modo autônomo):** esta assinatura foi atualizada com a primeira tela de
  escrita/saldo (Contas). **M4** passa a `Mitigado (F1-T01-mobile — Contas)` (M3 fica `Parcial`: a tela não usa id
  de deep link, mas o 404 alheio é prova do servidor); **M1** continua `Parcial` (providers fora da tela) e
  **M5/SM8** passam a **Aceito (RA8)**. Os itens que
  estavam com a F1-T01-mobile e não foram feitos foram reatribuídos a **F1-T10-mobile**, **3.4** ou **LGPD**.
  Evidência: `2d7f23e` + correções da rodada 1, `npm run verify` full verde — 24 suítes/223 testes. Decisões:
  `docs/auto/DECISOES-F1.md` D1–D9 e as correções D10+.
- **Revisão F1-T02-mobile (2026-12-01, modo autônomo):** segunda tela de escrita (Categorias, sem valor
  monetário). **Nenhum item promovido**: M4 continua `Mitigado` com a prova também no `POST` de categorias;
  M1/M2/M3 ganham a segunda tela na evidência. A decisão de screenshot (RA8) não muda, mas o **escopo** da exposição
  foi ampliado aos **nomes livres de categoria** (que podem revelar dado sensível); a alternativa nativa
  (`expo-screen-capture`/`FLAG_SECURE`) segue como decisão do dono. Evidência: gate full verde — 27 suítes/280 testes;
  testes citados em M1/M2/M3/M4; decisões D18–D27 (entrega) e D28+ (rodada 1 de revisão).
- **Revisão F1-T03-mobile (2026-12-01, modo autônomo):** terceira tela de escrita e **primeira com valor de
  lançamento** (Lançamentos: lista, criação, edição e exclusão). **Nenhum item promovido**: M4 continua
  `Mitigado` com a prova também no `POST` de lançamentos; M1/M2/M3 ganham a terceira tela na evidência
  (401 na carga/escrita/exclusão, storage zero, ids opacos e URL sem `usuarioId`). A decisão de screenshot (RA8)
  não muda, mas o **escopo** foi ampliado a **valor e descrição de lançamentos na lista e no formulário**
  (criação e edição, inclusive antes de salvar), com a observação e os nomes de conta/categoria. **Limitações
  registradas** (D35/D44): os tipos `TRANSFERENCIA`/`AJUSTE` criados no web faziam a lista falhar fechada até
  F1-T04/T07-mobile — as duas falhas foram removidas nas tarefas donas (a flag `app.modulos.financas.habilitado`
  permanece `false`); o limite de 1.000 da rota de compatibilidade (acima → 422 `CONSULTA_MUITO_AMPLA`) e a lista
  sem virtualização foram fechados na F1-T06.
  Evidência: gate full verde — 30 suítes/349 testes; testes citados em M1/M2/M3/M4/M5/SM8/SM10; decisões
  D34–D45 (entrega + rodada 1 de revisão).
- **Revisão F1-T04-mobile (2026-12-01, modo autônomo):** quarta tela de negócio (transferências na aba
  Lançamentos: linha consolidada, criação, edição e exclusão pela unidade). **Nenhum item promovido**: M4
  continua `Mitigado` com a prova também no `POST`/`PUT`/`DELETE` de transferências; M1/M2/M3 ganham a quarta
  tela na evidência (401 na escrita, storage zero, `grupoId` UUID opaco validado antes do `fetch` e URL sem
  `usuarioId`). A decisão de screenshot (RA8) não muda, mas o **escopo** foi ampliado a **valor/descrição e nomes
  de conta das transferências** na linha e no formulário (criação e edição, antes de salvar). A falha fechada de
  `TRANSFERENCIA` foi **removida** e a flag `app.modulos.financas.habilitado` permanece `false`. Evidência: gate
  full verde — 33 suítes/397 testes; testes citados em M1/M2/M3/M4/M5/SM8/SM10; decisões D46–D52.
- **Revisão F1-T05-mobile (2026-12-01, modo autônomo):** leitura de **saldos** na tela de Contas
  (`GET /api/financas/saldos`), sem escrita nova. **Nenhum item promovido**: M4 continua `Mitigado` (rota somente
  leitura, sem `Idempotency-Key`); M1/M2/M3 ganham a leitura na evidência (401 nos saldos → `expire`, storage zero,
  request sem id de espaço/usuário). A decisão de screenshot (RA8) não muda, mas o **escopo** foi ampliado ao
  **saldo realizado/previsto por conta e aos dois totais** do card. A primeira carga omite `data` e o campo recebe
  o `hoje` do servidor (RN-080); os totais são literais do corpo, sem soma no cliente (D58). Rodada 1: digitação
  (inclusive parcial) preservada, "Hoje" sem `data` em toda recarga, `errors[data]` só no campo e valor por conta
  oculto durante a consulta (D65–D68), sem mudança de status. Evidência: gate full verde — 36 suítes/425 testes;
  testes citados em M1/M2/M3/M5/SM8/SM10; decisões D57–D69.
- **Revisão F1-T06-mobile (2026-12-01, modo autônomo):** a lista de Lançamentos migra para a **consulta
  paginada** (`/lancamentos/consulta`) com filtros em bottom sheet, seleção/ações em lote e **histórico em tela
  própria**. **Nenhum item promovido**: M4 continua `Mitigado` (o lote é edição protegida pela `versao`, sem
  `Idempotency-Key`; o histórico é leitura pura); M1/M2/M3 ganham a consulta/filtros/lote/histórico na evidência
  (401 em todas as leituras e no lote, storage zero inclusive do texto de busca, request sem `espacoId`/
  `usuarioId`, histórico por id opaco **sem rota/deep link**). A decisão de screenshot (RA8) não muda, mas o
  **escopo** foi ampliado ao **texto de busca**, aos **chips de filtros aplicados** e ao **histórico**
  (valor/descrição/autor); o texto de busca pode aparecer no access log do servidor — **R21 (web)**,
  infraestrutura/F1-T10. A rota legada deixa de ser chamada pelo app (remoção/teto/`Deprecation` na F1-T10).
  Rodada 1: 404 de filtro com recarga única, "Carregar mais"/histórico 401 e retentativa manual do lote cobertos
  (D81–D88), sem promoção de status. Evidência: gate full verde — **40 suítes/488 testes**; testes citados em
  M1/M2/M3/M4/M5/SM8/SM10; decisões D70–D88.
- **Revisão F1-T07-mobile (2026-12-01, modo autônomo):** **ajuste de saldo** na aba Lançamentos (direção
  Entrada/Saída, rota própria `/ajustes` para criar/editar/excluir, filtro `tipo=AJUSTE`, fora do lote e
  histórico com a direção). **Nenhum item promovido**: M4 continua `Mitigado` (chave só no `POST`; `PUT`/`DELETE`
  pela rota própria com a `versao`); M1/M2/M3 ganham a escrita/edição/exclusão do ajuste na evidência (401 na
  escrita e exclusão → `expire`, storage zero, id validado antes do `fetch`, request sem id de espaço/usuário). A
  decisão de screenshot (RA8) não muda, mas o **escopo** foi ampliado a **valor/descrição/direção de ajustes** na
  lista e no formulário. A **falha fechada de `AJUSTE` (D35/D44) foi removida** e o `LancamentoNaoSuportadoError`
  apagado. Evidência: gate full verde — **43 suítes/527 testes**; testes citados em M1/M2/M3/M4/M5/SM8/SM10;
  decisões D89–D97.
- **Revisão F1-T08-mobile (2026-12-01, modo autônomo):** a aba **Resumo** deixa de ser placeholder e lê o
  **resumo/dashboard** (`GET /api/financas/resumo`, somente leitura, sem query/corpo) com saldo das contas ativas,
  previsto do fim do mês, arquivadas em bloco separado, receitas/despesas/resultado e próximas contas literais do
  servidor. **Nenhum item promovido**: M4 continua `Mitigado` (a rota não escreve); M1/M2/M3 ganham a leitura na
  evidência (401 na carga → `expire`, storage zero, request sem `espacoId`/`usuarioId`/parâmetros). A decisão de
  screenshot (RA8) não muda, mas o **escopo** foi ampliado ao **resumo do mês** (saldos, previsto, arquivadas,
  receitas/despesas/resultado, categorias e próximas contas). `lerResumo` recusa o §8 fora do contrato (erro com
  retry) e "Atualizar"/pull descartam resposta antiga por geração. Evidência: gate full verde — **46 suítes/554
  testes**; testes citados em M1/M2/M3/M5/SM8/SM10; decisões D102–D109.
- **Rodada 1 de revisão/auditoria da F1-T08-mobile (2026-12-01, modo autônomo):** link do mês vira **"Ver todos os
  lançamentos"** (sem filtro aplicado); "Atualizar"/pull mantêm o último resumo na tela (skeleton só sem dados) e as
  asserções fixam receitas/despesas e a ordem/valores das categorias. `lerResumo` passa a validar
  `nome`/`descricao`/`contaNome`/`categoriaNome` com a regra da borda (controls/invisíveis/bidi/`<`/`>`, 80/200 —
  D110) e a exigir a `moeda` do item de `proximasContas` igual à do envelope (D111); o teto de 1.000 de
  `despesasPorCategoria` é defensivo e documentado fora do §8 (D112). **Nenhum status promovido.** Evidência: gate
  full verde — **46 suítes/558 testes**; testes citados em M1/M2/M3/M5/SM8/SM10; decisões D110–D113.
- **Revisão F1-T09-mobile (2026-12-01, modo autônomo):** a aba **"+"** deixa o placeholder e vira o **lançamento
  rápido** (`LancamentoRapidoScreen`): despesa, `dataHojeApi()`, `pagoEm` nulo, conta/categoria lembradas só em
  memória (por usuário; ativas e da natureza; fallback para a única conta ativa), "Usar formulário completo" que
  registra só um booleano de UI em memória e revalidação de lista/resumo por revisão no foco. **Nenhum item
  promovido**: M4 continua `Mitigado` (mesma chave de idempotência no `POST` e trava síncrona); M1/M2/M3 ganham o
  rápido na evidência (401 na carga e na escrita → `expire` limpando chave/memória/formulário, storage zero
  inclusive do rascunho, rota sem parâmetros/id). A decisão de screenshot (RA8) não muda, mas o **escopo** foi
  ampliado a **valor/descrição/conta/categoria antes de salvar** no rápido. Evidência: gate full verde —
  **48 suítes/582 testes**; testes citados em M1/M2/M3/M4/M5/SM8/SM10; decisões D114–D119.
- **Rodada 1 de revisão/auditoria da F1-T09-mobile (2026-12-02, modo autônomo):** a aba "+" revalida no foco (conta
  criada em Planejar aparece sem perder o rascunho), `AuthProvider.clear`/`expire` limpam a memória e o pedido de
  formulário é por usuário, `corpoDoLancamento` faz a allowlist do contrato antes do `fetch` e os nomes de
  conta/categoria passam pela regra da borda. **Nenhum status promovido.** Evidência: gate full verde —
  **48 suítes/590 testes**; testes citados em M1/M2/M3/M4/M5/SM8/SM10; decisões D120–D124.
- **Revisão F1-T10-mobile (2026-12-02, modo autônomo):** fecha a F1 mobile com o **E2E de tela do MVP**
  (`tests/financas-mvp-e2e.test.tsx`, árvore real de `app/` via `renderRouter('./app')`, `fetch` no envelope) e o
  roteiro de aparelho `docs/financas/E2E-MOBILE.md`. O E2E prova o fluxo seletor/flag → Resumo → Contas →
  Categorias → Lançamentos (filtro, "Carregar mais", lote e histórico) → "+" → Planejar, com **401**
  (Resumo/rápido), **409** (conta/lote), flag desligada, deep link `/financas` sem sessão (A7) e **storage zero**;
  o roteiro cobre ATS/HTTPS, ausência de campo de servidor, cache HTTP, backup iOS, app switcher/RA8,
  teclado/leitor de tela e Hermes/D7 e **não foi executado**.
  **Nenhum item promovido**: M1/M2/M3/M4/M5/M8/M10/SM10/SM11/SM12/SM14/RA5/RA6/RA7/RA8 inalterados; **§9.4 (gate)**
  tem evidência real e **§9.1** tem apenas a **parte funcional automatizada** (evidência **parcial**), com a
  execução no aparelho e §9.2/§9.3/§10 pendentes do dono. Evidência: `npm test -- --silent` **49 suítes/597 testes** e
  `npm run verify` full verde; decisões D125–D129.
- **Rodada 1 de revisão/auditoria da F1-T10-mobile (2026-12-02):** corrigido o escopo da evidência (§9.1 é do
  aparelho; o Jest é **parcial** e §9.1 entra na lista de pendências do dono), saldos do E2E com realizado/
  previsto **distintos do inicial** (90000/95000) e `PUT` de conta conferido por **corpo completo**, com o servidor
  falso validando o corpo antes do 409; leituras exigem `GET` e a query mínima; A7 coberto por teste; fase dona do
  threat model reatribuída para dono/3.4/LGPD/mobile-segurança (F1-T10-mobile só no histórico). **Nenhum status
  promovido.** Evidência: **49 suítes/597 testes**; decisões D130–D133.
- **O que esta assinatura cobre:** a seção 8 do threat model do módulo (M1–M10) revisada contra o código e os testes
  do app; as ameaças/riscos descobertos na F0 (SM1–SM14); os riscos aceitos R14, R21 (web) e RA1–RA8; as telas
  financeiras de Contas (com saldos), Categorias, Lançamentos, Transferências, Ajustes, a consulta/filtros, o lote,
  o histórico, o resumo/dashboard, o lançamento rápido, o **E2E de tela do MVP** e o **roteiro de aparelho**
  (`docs/financas/E2E-MOBILE.md`, não executado) e a evidência de gate da revisão F1 (49 suítes/597 testes).
  Ela declara o que o app **já controla**, o que está **parcial** e o que depende de fase.
- **O que esta assinatura não cobre:** o documento web §8 **continua marcado como pendente** de revisão/assinatura
  até o dono linkar este arquivo; nenhum arquivo do `organiza-ai-web` foi editado. Não cobre as demais telas
  financeiras (F2+), anexos/notificações (F2), exportação/importação (F3), IA/Open Finance (F4),
  os gaps de código reatribuídos a dono/3.4/LGPD/F2, a prova em PostgreSQL/CI do documento web, nem substitui a
  revisão humana antes do release 4.0.
- **Decisão registrada:** `docs/auto/DECISOES-F0.md` — seção F0-T09-mobile (D60–D70) e "Correções da auditoria da
  F0-T09-mobile" (D67–D70); `docs/auto/DECISOES-F1.md` — F1-T01-mobile (D1–D9, correções D10–D17), F1-T02-mobile
  (D18–D27, correções D28–D33), F1-T03-mobile (D34–D40, correções D41–D45), F1-T04-mobile (D46–D52),
  F1-T05-mobile (D57–D64, rodada 1 D65–D69), F1-T06-mobile (D70–D80, rodada 1 D81–D88), F1-T07-mobile (D89–D97),
  F1-T08-mobile (D102–D109, rodada 1 D110–D113), **F1-T09-mobile (D114–D119, rodada 1 D120–D124)** e
  **F1-T10-mobile (D125–D129, rodada 1 D130–D133)**. Os commits locais seguem o `npm run verify` full verde, na
  branch `fase/F1`; sem push.
- **Revisores:** o `reviewer` e o `security-auditor` são chamados pelo orquestrador depois desta entrega (modo
  Desktop, etapa pulada pelo executor).

## 7. Manutenção

Atualizar este documento quando:

- mudar a **escrita financeira** (as três primeiras nasceram na F1-T01/F1-T02/F1-T03, a transferência na
  F1-T04, o ajuste na F1-T07 e o lançamento rápido reusa a criação simples na F1-T09 — `Idempotency-Key` no `POST`
  de contas, categorias, lançamentos, transferências e ajustes, `versao`, telas usando `traduzirErroApi`; próximas
  telas repetem o padrão);
- mudar a **leitura financeira** que expõe dinheiro (saldos realizado/previsto e totais desde a F1-T05; a
  consulta/filtros e o histórico desde a F1-T06; o ajuste com sinal da direção desde a F1-T07; o resumo/dashboard
  desde a F1-T08 — saldo das ativas, previsto, arquivadas, receitas/despesas/resultado, categorias e próximas contas
  — e o lançamento rápido com valor/descrição/conta/categoria desde a F1-T09 —, todos só formatando centavos +
  moeda);
- mudar as **ações em lote** (teto de 100, `{id, versao}`, sem `Idempotency-Key`) ou o **histórico** (campos
  conhecidos, sem IP/UA, cursor) — D70–D80;
- entrar **modo offline/fila de escrita** (hoje proibido; exige ADR e teste de duplicidade);
- houver **anexos** (F2-T11) ou **notificações** de Finanças (F2-T09);
- mudar **autenticação/sessão** (`SecureStore`/backup, 401 em chamadas diretas, prévia Web, cookie/BFF, expiração,
  limpeza de caches locais) ou o pinning (R14);
- mudar a **configuração da API** (`config.ts`, `EXPO_PUBLIC_API_URL`, `normalizeServer`);
- a proteção de **screenshot/app switcher** for implementada ou o risco RA8 for revisto (M5/SM8);
- houver **exportação/importação** (F3), **espaço compartilhado** (F4), **IA** (F4-T02) ou **Open Finance** (F4-T05);
- o **Expo SDK** for atualizado (3.4) ou uma dependência de segurança mudar.

Regra: toda ameaça aqui tem **mitigação com teste/arquivo**, **fase dona** ou **risco aceito com "revisar em"**.
Ameaça sem um dos três não entra. O documento web continua sendo a fonte da verdade da API/Web; este arquivo é a
assinatura mobile da seção 8 e deve ser linkado por ele ao fechar a F0.
