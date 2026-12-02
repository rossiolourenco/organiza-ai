# Progresso — Organiza Aí Mobile

_Última atualização: 2026-12-02_

> Modelo: `dev-standards/00-bootstrap/progress-template.md`. Lido no início de toda sessão e atualizado no fim
> (`/wrap-up`). Backlog: `../organiza-ai-web/docs/financas/ROADMAP-4.0.md`.

## Estado atual
- Fase/marco: versão 3.3.1-rc.2 (publicação pendente). Módulo Finanças: **F0-T04-mobile, F0-T08-mobile,
  F0-T09-mobile, F1-T01-mobile, F1-T02-mobile, F1-T03-mobile, F1-T04-mobile, F1-T05-mobile, F1-T06-mobile,
  F1-T07-mobile, F1-T08-mobile e F1-T09-mobile concluídas; F1-T10-mobile entregue (🟨)** — as partes técnicas
  estão fechadas (A7 coberto por teste), mas **SM10/cache/backup/caches seguem com dono (3.4/LGPD/F2)**.
  Entregue no app: seletor/casca com flag e preferência local; dinheiro em centavos, data sem fuso, Problem
  Details e os campos `CampoDinheiro`/`CampoData`; **Contas financeiras**; **Categorias financeiras** em dois
  níveis com conjunto padrão; **Lançamentos** de receita/despesa com pago/pendente por `pagoEm`;
  **Transferências** entre contas como uma linha neutra, editáveis/excluíveis pelo `grupoId`; **Saldos**
  realizado/previsto e totais do servidor na tela de Contas; **consulta paginada** com pull-to-refresh/"Carregar
  mais", filtros em bottom sheet, ações em lote e histórico em tela própria; **ajuste de saldo** com direção,
  rota própria e fora do lote; **resumo/dashboard** na aba Resumo com saldo ativo/arquivadas, previsto do fim do
  mês, fluxos e resultado literais, despesas por categoria raiz e próximas contas; **lançamento rápido** na aba
  "+" com despesa/hoje/pendente, conta/categoria lembradas em memória e "Usar formulário completo"; **E2E de
  tela do MVP** com a árvore real de `app/`, 401/409 e storage zero, e o roteiro de aparelho
  `docs/financas/E2E-MOBILE.md`. Falta a **execução do fluxo no aparelho** e a **assinatura do §9/§10** pelo dono,
  fechar a F0 no web (linkar a assinatura no §8) e abrir o PR.
- Funcionando: módulo Tarefas completo; dev-standards v2.0.0 como submódulo, com gate e CI atualizados; seletor de
  módulo lê `GET /api/modulos` uma vez por sessão (falha fechada) e lembra o último módulo por aparelho; Finanças >
  Planejar abre as telas de Contas e Categorias (rotas ocultas, sem aba nova) e a aba **Lançamentos** lista, cria,
  edita e exclui receitas/despesas, transferências (as duas pernas em uma linha) e **ajustes de saldo** (direção
  `POSITIVO`/`NEGATIVO`, sem categoria) com `Idempotency-Key`, `versao`, aviso de RN-014 e pago/pendente; desde a
  F1-T06 a lista usa **`GET /lancamentos/consulta`** (cursor keyset, `limite` 50, pull-to-refresh, "Carregar mais" e
  `FlatList` virtualizada), com **filtros** (período/conta/categoria/status/tipo — inclusive `AJUSTE` —/texto em
  memória), **seleção com ações em lote** (marcar pago/pendente, mudar categoria e excluir; `{id, versao}`, sem
  `Idempotency-Key`; transferência e ajuste ficam fora) e **histórico** por lançamento/perna em tela própria, sem
  IP/UA; a tela de Contas mostra o card de **saldos** (data de referência com "Hoje", `incluirArquivadas` sob
  demanda, realizado/previsto por conta e os dois totais do servidor, sem soma no app); a aba **Resumo** consome
  `GET /api/financas/resumo` e mostra o saldo das contas ativas, o previsto do fim do mês, o saldo das arquivadas em
  bloco separado (nunca somado), receitas/despesas/resultado do mês literais (negativo destacado), despesas por
  categoria raiz e as próximas contas pendentes, tudo calculado no servidor; desde a F1-T09 a aba **"+"** é o
  **lançamento rápido** (despesa, data de hoje, pendente, conta/categoria lembradas só em memória com fallback da
  única conta ativa, foco na descrição e "Usar formulário completo" para transferência/ajuste), e a lista/Resumo
  revalidam no foco quando o rápido cria; desde a F1-T10 o **E2E de tela do MVP** percorre as rotas/abas reais de
  `app/` (seletor/flag, Resumo, Contas com saldos, Categorias, Lançamentos com filtro/"Carregar mais"/lote/
  histórico, rápido e Planejar) com 401/409 e a prova de storage zero, e o roteiro `docs/financas/E2E-MOBILE.md`
  descreve o que só o aparelho prova (pendente do dono).
- Incompleto: primeira execução do CI com o checkout do submódulo privado; build assinado/publicação; o **roteiro
  de aparelho** (ATS/HTTPS, cache HTTP, backup do token, app switcher/RA8, teclado/leitor de tela e Hermes) e os
  itens §9.2/§9.3/§10 do checklist continuam **pendentes do dono**; telas financeiras restantes (orçamento).

## Em andamento
- [ ] Fechar a F0 no `organiza-ai-web`: linkar `docs/financas/THREAT-MODEL-MOBILE.md` na seção 8 do
  `docs/financas/THREAT-MODEL.md` e marcar a F0-T09 no roadmap (o orquestrador atualiza sem commit; o dono commita
  o web; o executor não edita o web).
- [ ] **Checklist de release 4.0 (§9/§10 do web):** **§9.4 (gate)** tem evidência real do app. **§9.1** tem a
  **parte funcional automatizada (Jest)**, que é evidência **parcial**; a **execução do fluxo no aparelho segue
  pendente do dono**, junto de **§9.2/§9.3 e §10** (401 nos providers, R14/pinning, ATS, backup do token, caches
  LGPD, guarda de build e revisão humana). Dono/gatilho em `docs/financas/E2E-MOBILE.md` e no threat model. A
  F1-T10 fica 🟨 até a execução no aparelho, a assinatura do dono e o PR.

## Próximas tarefas
1. Fechar a F0 no web (assinatura mobile linkada no §8) e abrir o PR da `fase/F0`.
2. Acompanhar a primeira execução do `CI Mobile` (secret `DEV_STANDARDS_TOKEN` já criado).
3. Publicar o 3.3.1 nas lojas (pré-requisito).
4. Upgrade do Expo SDK (P0 do 3.4, advisories) — **pendência do dono**, fora do escopo das sub-tarefas da F0.
5. Executar o roteiro `docs/financas/E2E-MOBILE.md` no build de produção/ensaio (aparelho físico) e assinar §9–§10;
   decidir R14/pinning, backup do token iOS, guarda `!IS_PRODUCTION_API` (3.4) e o RA8/blur — dono.

## Decisões recentes
| Data | Decisão | Registro |
|---|---|---|
| 2026-12-02 | F1-T10-mobile: **E2E de tela do MVP** em `tests/financas-mvp-e2e.test.tsx` com a **árvore real de `app/`** (`renderRouter('./app')`, sem recriar o mapa) e `fetch` mockado no envelope do contrato — 7 testes: fluxo seletor/flag → Resumo (valores do §12.2, sem somar blocos) → Contas (criar com `Idempotency-Key`, saldos com realizado/previsto distintos do inicial) → Categorias (subcategoria) → Lançamentos (despesa/receita/transferência/ajuste, `cursor`, `status=PENDENTE`, "Carregar mais", lote com `{id,versao}` sem chave e histórico sem IP/UA) → "+" (rápido) → Planejar; **401** na leitura do Resumo e na escrita do rápido, **409** na edição de conta e no lote, **flag desligada** (volta ao Início sem chamar rota financeira) e **deep link `/financas` sem sessão** (A7); **storage zero** (`AsyncStorage` só módulo/foco, sem dados financeiros; `SecureStore.setItemAsync` não chamado). Roteiro manual novo `docs/financas/E2E-MOBILE.md` (M1–M7: ATS/HTTPS, sem campo de servidor, cache HTTP, backup iOS, app switcher/RA8, teclado/Safe Area/leitor de tela, Hermes/sem Web Crypto e sessão/caches) **não executado** — **§9.1** tem apenas a parte funcional automatizada como evidência **parcial**; a execução no aparelho e **§9.2/§9.3/§10** seguem pendentes do dono. Gate **49 suítes / 597 testes** | `docs/auto/DECISOES-F1.md` (D125–D133), `docs/financas/E2E-MOBILE.md` |
| 2026-12-02 | F1-T09-mobile (rodada 1): a aba "+" **revalida contas/categorias no foco** (preserva rascunho e seleção válida; cobre a primeira conta criada em Planejar), a memória do rápido é **limpa no logout/expire do `AuthProvider`** e o pedido de "formulário completo" é **por usuário**; `criarLancamento`/`atualizarLancamento` passam por `corpoDoLancamento` (allowlist do contrato antes do `fetch`), o refoco da descrição acontece no render seguinte (campo remontado com `autoFocus`, já editável), o feedback de sucesso vira `role=alert` + região viva e `contaValida`/`categoriaValida` endurecem o nome (80/60, sem `U+202E`). Testes de `pagoEm`, 422 `CHAVE_IDEMPOTENCIA_REUTILIZADA`, revisão no sucesso, guarda do D117, categoria arquivada na fixture e deep link da aba com a flag desligada. `FinancasPlaceholder` sem imports vira legado (remoção física ficou pendente — dono, próximo wrap-up/build 4.0). Gate **48 suítes / 590 testes** | `docs/auto/DECISOES-F1.md` (D120–D124) |
| 2026-12-01 | F1-T09-mobile: a aba **"+"** deixa o placeholder e vira o **lançamento rápido** (`LancamentoRapidoScreen`) com tipo só Receita/Despesa, descrição com foco, valor (`CampoDinheiro`), data editável (`dataHojeApi`), conta/categoria lembradas **só em memória** por usuário (ativas e da natureza; fallback para a única conta ativa) e `pagoEm` nulo. Escrita reusa `criarLancamento` com `Idempotency-Key` por sessão do formulário, trava de duplo envio, campos bloqueados, `errors[]`, 409/404/422/429 (`Retry-After`)/413 e 401 (limpa memória/chave/formulário → `expire`); "Usar formulário completo" registra só uma intenção de UI em memória e abre a criação em branco na aba Lançamentos (o rascunho não é transferido nem persistido). Lista e Resumo revalidam no foco por uma revisão em memória (sem cache). Gate **48 suítes / 582 testes** | `docs/auto/DECISOES-F1.md` (D114–D119), spec `F1-T09` §9/§12 |
| 2026-12-01 | F1-T08-mobile (rodada 1): link do mês vira **"Ver todos os lançamentos"** (não aplica filtro); "Atualizar"/pull mantêm o **último resumo válido** na tela e o skeleton só aparece sem dados (geração descarta resposta antiga); provas de `R$ 300,00`/`R$ 120,00` e da ordem/valores de `despesasPorCategoria`; `lerResumo` endurece `nome`/`descricao`/`contaNome`/`categoriaNome` com a regra da borda (controles/invisíveis/bidi/`<`/`>`, 80/200 — D110) e exige `moeda` do item = envelope (D111); teto defensivo de 1.000 documentado (D112). Gate **46 suítes / 558 testes** | `docs/auto/DECISOES-F1.md` (D110–D113), spec `F1-T08` §8 |
| 2026-12-01 | F1-T08-mobile: a aba **Resumo** deixa de ser placeholder e consome `GET /api/financas/resumo` sem query (`lerResumo` estrito, fora do contrato → erro com retry). Card com saldo das contas **ativas** e previsto do fim do mês; **arquivadas em bloco separado e fora do total** (RN-015/D243); receitas/despesas/resultado literais (negativo destacado, sem recálculo); despesas por categoria raiz na ordem do servidor com cor validada; próximas contas só exibidas com sinal do tipo. Links abrem a aba Lançamentos **sem filtro** (a tela não recebe params; pendência registrada). "Atualizar"/pull com geração descartando resposta antiga, 401 no `expire`, storage zero, `tabular-nums`/região viva/links com nome acessível. Testes de `financas.test.tsx` passam a esperar o dashboard e o seletor de módulo no lugar do botão do placeholder. Gate **46 suítes / 554 testes** | `docs/auto/DECISOES-F1.md` (D102–D109), spec `F1-T08` §8/§13, `docs/financas/THREAT-MODEL-MOBILE.md` |
| 2026-12-01 | F1-T07-mobile (rodada 1): comentário de `lerConsulta` alinhado (aceita `TRANSFERENCIA`/`AJUSTE` desde F1-T04/T07); `corpoDoAjuste()` valida e reduz o corpo antes do `fetch` (direção/valor/data/conta/`pagoEm`/textos e `versao` só no PUT, sem campo a mais); teste de exclusão prova a URL `/api/financas/ajustes/{id}` (sem `/lancamentos/`); edição de ajuste pago preserva e desmarcar “Já foi pago” envia `pagoEm: null`; RA8/SM8 passam a citar ajustes sem mudar decisão/severidade; 5 testes novos e gate **43 suítes / 527 testes** | `docs/auto/DECISOES-F1.md` (D98–D101), `docs/financas/THREAT-MODEL-MOBILE.md` |
| 2026-12-01 | F1-T07-mobile: **ajuste de saldo** no app — `POST /financas/ajustes` (`Idempotency-Key`), `PUT`/`DELETE /ajustes/{id}` com `versao` (só no PUT) e `Location` não seguido; modo “Ajuste de saldo” no formulário (direção Entrada/Saída, valor/data/conta/descrição/observação, `pagoEm` opcional, sem categoria/moeda); lista com sinal da direção, “Sem categoria” e badge; filtro `tipo=AJUSTE`; ajuste **fora do lote** (sem checkbox, ignorado por “Selecionar todos” e pelo corpo); histórico com “Direção do ajuste”; 409/404 encerram edição e recarregam, 422/429/401 no padrão e storage zero; **falha fechada de `AJUSTE` removida** (`LancamentoNaoSuportadoError` apagado); gate **43 suítes / 522 testes** | `docs/auto/DECISOES-F1.md` (D89–D97), spec `F1-T07` §8/§14 |
| 2026-12-01 | F1-T07-mobile (condição da flag D231/D35): as partes `-mobile` de **F1-T04 e F1-T07** agora tratam transferência e ajuste (exibição, filtro, edição/exclusão por rota própria e fora do lote); a exigência da D231 está atendida nas duas superfícies. `app.modulos.financas.habilitado` continua **desligada em produção** até o fechamento da fase (F1-T08/T09/T10) — nenhum status do threat model foi promovido sem prova | `docs/auto/DECISOES-F1.md` (D96), `docs/financas/THREAT-MODEL-MOBILE.md` |
| 2026-12-01 | F1-T06-mobile (rodada 1): 404 de conta/categoria no filtro é **descartado com recarga única e aviso**, "Filtros" fica habilitado e o erro oferece "Limpar filtros" (D81); par de transferência dividido entre páginas avisa "pode estar na próxima página" (nunca suporte) e só libera editar/excluir/histórico com o par completo (D82); data parcial bloqueia "Aplicar" com prop aditiva `onValidade` (D83); alvos de toque ≥48 px nos controles novos e `KeyboardAvoidingView` no bottom sheet (D84/D85); "Voltar" do Android fecha o histórico via `useFocusEffect` (D86); 401 no "Carregar mais" da consulta/histórico e retentativa manual do lote após erro de rede cobertos (D87); gate **40 suítes / 488 testes** | `docs/auto/DECISOES-F1.md` (D81–D88), spec `F1-T06` §8/§9 |
| 2026-12-01 | F1-T06-mobile: lista migrada para **`GET /lancamentos/consulta`** (`limite` 50, cursor keyset, `FlatList` virtualizada, pull-to-refresh e "Carregar mais" com dedupe); **filtros em bottom sheet** (período/conta/categoria/status/tipo/texto; `de > ate` no cliente, `errors[]` no campo, nada em storage); **seleção em lote** só de lançamentos simples (teto 100, natureza única para categoria, `{id, versao}`, sem `Idempotency-Key`; 409/404 limpam e recarregam, 429 mantém e respeita o `Retry-After`, 422 no campo); **histórico em tela própria** por lançamento/perna (antes/depois legíveis, autor, cursor, sem IP/UA) e `AJUSTE` ainda fechado até a F1-T07; gate **40 suítes / 478 testes** | `docs/auto/DECISOES-F1.md` (D70–D80), spec `F1-T06` §8/§9 |
| 2026-12-01 | F1-T05-mobile (rodada 1): toque no campo da data (inclusive parcial) preservado na primeira resposta; "Hoje" volta a omitir `data` nas recargas pós-escrita/"Atualizar" (virada do dia) e "Ver saldo" mantém a data aplicada; `errors[data]` só no campo e card com contexto genérico; saldo por conta oculto enquanto uma nova consulta corre (sem valor de outro período na linha); 6 testes novos e gate **36 suítes / 425 testes** | `docs/auto/DECISOES-F1.md` (D65–D69) |
| 2026-12-01 | F1-T05-mobile: card de **Saldos** na tela de Contas (sem rota/aba nova) consumindo `GET /api/financas/saldos` numa leitura estrita do §8 (moeda ISO, `hoje`/`data` de calendário, `contaId` seguro/positivo, centavos inteiros seguros, `tipo`/`arquivada`/`dataSaldoInicial`); primeira carga **sem `data`** e campo com o `hoje` do servidor, "Hoje" reconsulta sem `data`, "Ver saldo" aplica a data digitada; valores/totais **literais do servidor** (nunca somados; total incoerente com as linhas continua exibido) e `—` só para valor/moeda fora do contrato; `incluirArquivadas` sob demanda (RN-015); `errors[data]` no campo, erro dos saldos independente da lista com retry próprio; recarga pós-escrita/pull/"Atualizar" com a data pedida; 401 no `expire`; storage zero | `docs/auto/DECISOES-F1.md` (D57–D64), spec `F1-T05` §8/§13 |
| 2026-12-01 | F1-T04-mobile: modo **Transferência** no formulário da aba Lançamentos (a aba "+" segue com F1-T09); as duas pernas viram **uma linha neutra** (`Origem → Destino`, valor sem sinal) com estado `completa`/`parcial`/`divergente` e ações só no par completo; `POST/PUT/DELETE` por `grupoId` (UUID validado antes do `fetch`), `Idempotency-Key` só no POST e `versao` das duas pernas no PUT; resposta validada (`lerTransferencia`); `TRANSFERENCIA` deixa de falhar fechada e só `AJUSTE` continua até F1-T07; mesma conta local + 422 no `contaDestinoId`, aviso de moedas diferentes, contas arquivadas só na edição, 409/404/401/429 e storage zero | `docs/auto/DECISOES-F1.md` (D46–D52), spec `F1-T04` §8/§9 |
| 2026-12-01 | F1-T03-mobile (rodada 1): campos bloqueados durante o envio (achado médio); `Idempotency-Key` por sessão do formulário (limpa ao fechar/abrir em Lançamentos, Contas e Categorias, mantendo o reuso na retentativa); pull-to-refresh desabilitado com formulário aberto; erro tipado/mensagem própria de falha fechada para `TRANSFERENCIA`/`AJUSTE` com a flag `app.modulos.financas.habilitado=false` até F1-T04/T07-mobile; RA8 corrigido (descrição/observação também na criação); lista sem virtualização como dívida da F1-T06-mobile | `docs/auto/DECISOES-F1.md` (D41–D45), `docs/financas/THREAT-MODEL-MOBILE.md` |
| 2026-12-01 | F1-T03-mobile: aba Lançamentos preenchida com carga conjunta de lançamentos/contas/categorias; lista na ordem do servidor com sinal pelo tipo, data pt-BR, pago/pendente por `pagoEm`; criação com `Idempotency-Key` e `pagoEm` = hoje quando pago; `PUT` com `versao`; categoria filtrada pela natureza; conta/categoria arquivada só na edição da que já usa; aviso de RN-014 sem bloquear; 409/404 encerram a edição, 413/422/429 pela `message`, 401 delega ao `expire`; leitura estrita do contrato F1-T03 (transferência/ajuste ficam para F1-T04/T07-mobile) | `docs/auto/DECISOES-F1.md` (D34–D40), spec `F1-T03` §8/§13 |
| 2026-12-01 | F1-T02-mobile (rodada 1): confirmação de exclusão corrigida (arquivar subcategoria **não** libera excluir a raiz); prova de ausência da `Idempotency-Key` fora do POST (contas e categorias); 401 na carga (GET) testado e SM10 ajustado; guarda de id no ponto de interpolação (`caminhoConta`/`caminhoCategoria`); RA8 ampliado a nomes livres de categoria; ramo inalcançável removido; contagens alinhadas (F1-T01 223; F1-T02 280) | `docs/auto/DECISOES-F1.md` (D28–D33), `docs/financas/THREAT-MODEL-MOBILE.md` |
| 2026-12-01 | F1-T02-mobile: Categorias em rota oculta (`href: null`) e hub do Planejar; lista única com `incluirArquivadas=true` e toggle ligado por padrão; árvore despesa → receita montada no cliente com contagem de arquivadas; `PUT` sem `natureza`/`categoriaPaiId`; `Idempotency-Key` só no POST com reuso por impressão; 409 `CATEGORIA_DUPLICADA` com sufixo de nome reservado por arquivada; validação de item no rigor das contas (inclusive auto-referência); slug de ícone mapeado para o Feather; 409/404 encerram a edição, 401 descarta a chave e 429 bloqueia pelo `Retry-After` | `docs/auto/DECISOES-F1.md` (D18–D27), spec `F1-T02` §8 |
| 2026-12-01 | F1-T01-mobile: Contas em rota oculta (`href: null`) + hub no Planejar; lista única com `incluirArquivadas=true`; `Idempotency-Key` por envio (reuso por impressão do payload); sinal do saldo explícito; `PUT` sem `moeda` com `versao`; 409/404 encerram a edição e recarregam; 429 bloqueia pelo `Retry-After`; fallback da chave sem Web Crypto; 401 delega ao `expire` | `docs/auto/DECISOES-F1.md` (D1–D9), spec `F1-T01` §8 |
| 2026-12-01 | F1-T01-mobile (correções da revisão): threat model atualizado (M4 `Mitigado` só em Contas; M3 permanece `Parcial` com a rota/deep link cobertos; M5/SM8 **Aceito RA8**); validação dos itens da API e rótulo de tipo sem protótipo; erro de `nome` anunciado; `Retry-After` também em ações; chave renovada em 422; mensagens genéricas; testes de 409/404 no POST, `errors[]` de cor/ícone, storage zero e duplo envio | `docs/auto/DECISOES-F1.md` (D10–D14), `docs/financas/THREAT-MODEL-MOBILE.md` |
| 2026-12-01 | F1-T01-mobile (rodada 2): `Input` ganhou `invalid` opcional (borda do `nome` sem duplicar texto); 401 de ação descarta a chave; centavos `12.5` → “inteiros” e só `MAX_SAFE_INTEGER+1` → “limite”; moeda ISO/timestamps ISO em `contaValida`, `—` no lugar de `R$` inventado; docs alinhadas a **M3 `Parcial`** | `docs/auto/DECISOES-F1.md` (D15–D17) |
| 2026-11-29 | F0-T09 mobile: assinatura da seção 8 no repo do app (`docs/financas/THREAT-MODEL-MOBILE.md`); nenhum item M1–M10 `Mitigado` — M1/M10 `Parcial` (401 em chamadas diretas e guarda de build); M2/M3 `Parcial`; SM1–SM14 e riscos RA1–RA7; web §8 continua pendente até o dono linkar/ratificar R14 | `docs/auto/DECISOES-F0.md` (D60–D70), `docs/financas/THREAT-MODEL-MOBILE.md` |
| 2026-11-29 | F0-T09 mobile (auditoria rodada 1): achado alto — a assinatura declarava M1/M10 `Mitigado` sem prova; corrigida para `Parcial`, com SM10–SM14/RA5–RA7 (401, backup do token, caches LGPD, R10, falha ao limpar); **código inalterado**, gaps com F1/3.4/LGPD | `docs/auto/DECISOES-F0.md` (D67–D70) |
| 2026-11-29 | F0-T08 mobile: domínio em `src/domain/financas/`; campos controlados; sem `aria-invalid` no RN (alerta + borda); colar×digitar reconstruído no `onChangeText`; `ApiError.code/campos` em 4xx; gate/commit pendentes (shell negado) | `docs/auto/DECISOES-F0.md` (D42–D49) |
| 2026-11-29 | F0-T08 mobile (rodada 1): seleção/digitação (`onSelectionChange`), ref `valorEmitido` no `CampoData`, `message` só em 4xx, parser em `src/services/problem-details.ts`, moeda sem allowlist, `decimal-pad`, chave de campo sanitizada | `docs/auto/DECISOES-F0.md` (D50–D58) |
| 2026-11-29 | F0-T08 mobile (gate): classificação por edição de 1 caractere no `CampoDinheiro` + `lerCentavos` com o texto completo da colagem (colagem inválida/símbolo de outra moeda não alteram o valor) | `docs/auto/DECISOES-F0.md` (D59) |
| 2026-11-29 | F0-T08 mobile (fechamento): parser de Problem Details em `src/services/problem-details.ts` (isolamento do rollback), `message` só em 4xx, `decimal-pad`, moeda sem allowlist e `normalizeServer` morto como pendência; gate full verde (172 testes) e revisão aprovada | `docs/auto/DECISOES-F0.md` (D50–D59), `docs/auto/LOG-F0.md` |
| 2026-11-29 | F0-T04 mobile: seletor no cabeçalho via `Segmented`/`headerExtra`; guard em `/financas` redireciona para `/home`; serviço `financas.ts` com `modulos()` (timeout 5 s); preferência `organiza-modulo-ativo` | `docs/auto/DECISOES-F0.md` (D21–D29) |
| 2026-11-29 | F0-T04 mobile (rodada 1 de revisão): leitura única por valores estáveis, corrida preferência×escolha, selecionado pela rota, acessibilidade do seletor, 401→`expire`, guard neutro | `docs/auto/DECISOES-F0.md` (D30–D39) |
| 2026-11-28 | F0-T01 mobile: gate confere a tag do submódulo, `opencode.jsonc` substitui `opencode.json` e o CI faz checkout recursivo (validado localmente) | ADR-0002 (mobile) |
| 2026-11-24 | Finanças na stack existente, monólito modular, lançamento 4.0 com feature flag | ADR-0002 (web) |
| 2026-11-24 | Nomes em português | ADR-0004 (web) |
| 2026-11-24 | Espaço financeiro (`espaco_id`) | ADR-0005 (web) |
| 2026-11-24 | Isolamento código + RLS | ADR-0006 (web) |
| 2026-11-24 | Problem Details compatível em toda a API | ADR-0007 (web) |
| 2026-11-24 | dev-standards v2.0.0 como submódulo | ADR-0010 (web), ADR-0002 (mobile) |
| 2026-11-24 | Seletor de módulo Tarefas \| Finanças | ADR-0011 (web), ADR-0003 (mobile) |
| 2026-11-20 | Edição de lançamentos com auditoria; `HALF_UP`; sobra na 1ª parcela; RN-030 próxima fatura | ADR-0008, ADR-0009 (web) |

## Pendências e riscos conhecidos
- Usuário do PostgreSQL de produção sem privilégio de dono/sem BYPASSRLS antes de ligar Finanças (ADR-0006).
- Política de privacidade e termos precisam mencionar dados financeiros antes do 4.0.
- ID do modelo DeepSeek no `opencode.jsonc`.
- O `CI Mobile` com o novo checkout (`submodules: recursive`, `fetch-depth: 0`, token) ainda não foi executado; a validação da F0-T01 foi local.
- Upgrade do Expo SDK (P0 do 3.4, advisories) — **pendência registrada, fora do escopo da F0-T04** (a spec não a lista como dependência; nenhum `npx expo install`/upgrade foi feito nesta tarefa).
- Atualização do `ROADMAP-4.0.md` e do status da spec no `organiza-ai-web`: nas partes `-mobile`, o orquestrador
  atualiza o roadmap e o `PROGRESS.md` do web **sem commit** (o dono commita ao fechar a fase).
- F0-T09-mobile: a assinatura foi feita no modo autônomo (2026-11-29), **sem revisão humana**; o dono deve revisar
  e linkar `docs/financas/THREAT-MODEL-MOBILE.md` no §8 do web antes do release 4.0.
- F0-T09-mobile: `npm run verify` full **verde** em 2026-11-29 (21 suítes/172 testes, typecheck, lint e export
  Web/iOS/Android); commit local na `fase/F0`, sem push. Nenhum teste foi alterado.
- F0-T09-mobile (auditoria): a assinatura foi corrigida; os gaps de código ficam com **F1-T01-mobile** (401 em
  chamadas diretas, `/financas` sem sessão, URL sem `usuarioId`, cache HTTP, backup do token, limpeza LGPD, falha ao
  limpar), **3.4** (guarda `!IS_PRODUCTION_API`, `normalizeServer`) e **LGPD** (caches locais). O dono deve
  ratificar/atualizar a linha R14 do web ao linkar a assinatura.
- F1-T01-mobile (2026-12-01): a tela de Contas cobre o 401 em chamadas diretas (chama `expire`, fecha o formulário
  e descarta a chave), não usa `usuarioId` e não persiste dado financeiro. Continuam abertos: `/financas` sem
  sessão (guard do layout só olha a flag), cache HTTP do `fetch`, backup do token, limpeza LGPD e falha ao
  limpar a sessão (F1/threat model, fora do escopo desta tarefa).
- F1-T01-mobile: a chave de idempotência no Hermes não tem Web Crypto; o fallback usa tempo + contador +
  `Math.random` (D7). Trocar por uma fonte criptográfica exige dependência nova — decisão do dono.
- F1-T01-mobile: validação em aparelho físico pendente (teclado sobre o formulário, leitor de tela nos grupos de
  tipo/cor/ícone, switch de saldo negativo e confirmação de exclusão). Os testes cobrem comportamento, não o visual.
- F1-T01-mobile: lista sem paginação e 429 por instância (detalhes em `docs/auto/DECISOES-F1.md`, pendências).
- F1-T01-mobile (revisão): **RA8 — captura de tela/app switcher com saldo** foi **aceito** (M5/SM8) para não
  adicionar dependência nativa; a alternativa (`expo-screen-capture`, blur no app switcher ou `FLAG_SECURE`) é
  **decisão do dono**, com revisão em **F2** (módulo habilitado) e no checklist **F1-T10-mobile**.
- F1-T01-mobile (revisão): ficaram com **F1-T10-mobile** o cache HTTP nativo em aparelho, o 401 nos
  `AuthProvider`/`SettingsProvider`/`FocusProvider`, backup do token, falha ao limpar sessão, decisão do R14/pinning
  e os gaps M8/M10; com **3.4** o parse do corpo de 5xx (SM2) e `normalizeServer`; com **LGPD** os caches locais
  (SM12/RA2/RA6). Registrado no `THREAT-MODEL-MOBILE.md`.
- F1-T02-mobile (2026-12-01): a tela de Categorias repete o 401 na própria tela (carga, escrita e ações chamam
  `expire`; a escrita/ação fecha o formulário e descarta a chave), não usa `usuarioId` e não persiste categoria; os
  gaps de providers/cache/backup seguem com **F1-T10-mobile/3.4/LGPD**. `npm run verify` full **verde** (27 suítes /
  280 testes, typecheck, lint e export Web/iOS/Android); commit local na `fase/F1`, sem push. Nenhum teste existente
  foi alterado/desativado.
- F1-T02-mobile (rodada 1): confirmação de exclusão corrigida (arquivar subcategoria **não** libera excluir a raiz),
  prova de ausência da `Idempotency-Key` em `PUT`/`DELETE`/`arquivar`/`desarquivar` (contas e categorias), 401 na
  carga testado, guarda de id antes do `fetch` (`caminhoConta`/`caminhoCategoria`), RA8 ampliado a nomes livres de
  categoria e ramo inalcançável removido — decisões D28–D33.
- F1-T02-mobile (observação para o dono/**F1-T10**, sem editar o web): a `message` do 409
  `CATEGORIA_COM_SUBCATEGORIAS` do backend diz "Exclua ou arquive as subcategorias antes", mas a exclusão da raiz
  conta **qualquer** subcategoria (ativa ou arquivada) e arquivar não a libera; o texto da API pode ser ajustado no
  `organiza-ai-web` numa tarefa futura. A UI já usa o texto correto.
- F1-T02-mobile (RA8): a captura de tela/app switcher agora também expõe **nomes livres de categoria** digitados
  pelo usuário (podem revelar dado sensível); risco segue **aceito** (média severidade), sem dependência nova e sem
  mudar a decisão — revisar em F2/F1-T10.
- F1-T02-mobile: validação em aparelho físico pendente (teclado sobre o formulário de categoria, leitor de tela
  nos grupos de natureza/categoria principal/cor/ícone, chips de raiz longa e confirmação de exclusão). Os testes
  cobrem comportamento, não o visual.
- F1-T02-mobile: a lista não pagina (A3, mesmo gate do web). Quando a API paginar, a filha cuja raiz ficou fora da
  página precisa de raiz sintética/seção própria — registrado em `docs/auto/DECISOES-F1.md`.
- F1-T02-mobile: um slug de ícone fora do catálogo (criado por outro cliente) é preservado na edição, mas a lista
  mostra só a cor até o mapa ganhar o slug. Mover categoria de nível segue fora de escopo.
- F1-T02-mobile: o 409 `CATEGORIA_COM_LANCAMENTOS` (F1-T03) será exibido pela `message` do Problem Details, sem
  regra local antecipada; o 429 continua por instância (DD-02), como em Contas.
- F1-T03-mobile (2026-12-01): a aba Lançamentos lista/cria/edita/exclui com `Idempotency-Key` no POST, `versao` no
  PUT, pago/pendente por `pagoEm`, aviso de RN-014 e conta/categoria arquivada só no histórico já usado. `npm run
  verify` full **verde** (30 suítes / 349 testes, typecheck, lint e export Web/iOS/Android); commit local na
  `fase/F1`, sem push. Nenhum teste existente foi alterado/desativado.
- F1-T03-mobile (rodada 1): campos bloqueados durante o envio (achado médio), chave de idempotência por sessão do
  formulário (limpa ao fechar/abrir em Lançamentos, Contas e Categorias), pull-to-refresh desabilitado com o
  formulário aberto, mensagem própria de falha fechada para transferência/ajuste e cobertura de `pagoEm` na
  edição/422 `CONSULTA_MUITO_AMPLA`. Decisões D41–D45; gate 30/349.
- F1-T03-mobile (D35/D44, **fechado na F1-T07**): a API devolve `TRANSFERENCIA`/`AJUSTE` criados no web com
  `categoriaId` nulo. A **F1-T04-mobile removeu a falha fechada de `TRANSFERENCIA`** (a perna é consolidada na
  lista) e a **F1-T07-mobile removeu a de `AJUSTE`** (linha própria, sem categoria, com sinal pela direção e
  edição/exclusão por `/ajustes`); o `LancamentoNaoSuportadoError` foi apagado. A flag
  `app.modulos.financas.habilitado` segue `false` em produção até o fechamento da fase (F1-T08/T09/T10).
- F1-T03-mobile (F1-T06, **fechado**): a tela não usa mais a rota de compatibilidade `GET /api/financas/lancamentos`
  (limite de 1.000/422 `CONSULTA_MUITO_AMPLA`) — a lista migrou para `/consulta` e não há mais `ScrollView` sem
  virtualização (a `FlatList` da F1-T06 fecha a dívida de performance). A rota legada, o teto de 1.000 e o header
  `Deprecation` continuam na API só para clientes antigos e saem na **F1-T10** (D70/D80).
- F1-T03-mobile (RA8): a captura de tela/app switcher passa a expor **valor e descrição** de lançamentos na lista
  **e no formulário (criação e edição, inclusive antes de salvar)** e a **observação** no formulário, além do
  saldo de Contas e dos nomes de Categoria; risco segue **aceito** (média severidade), decisão do dono sobre
  `expo-screen-capture`/blur/`FLAG_SECURE`, revisão em F2/F1-T10.
- F1-T03-mobile: validação em aparelho físico pendente (teclado sobre o formulário de lançamento, leitor de tela nos
  grupos de tipo/conta/categoria e no switch "Já foi pago", aviso de RN-014, nomes longos na lista e confirmação de
  exclusão). Os testes cobrem comportamento, não o visual.
- F1-T03-mobile: 429 por instância (DD-02), 401 dos providers, cache HTTP, backup do token e chave sem Web Crypto
  seguem com F1-T10-mobile/3.4/LGPD, como nas telas anteriores.
- F1-T04-mobile (2026-12-01): transferências entre contas na aba Lançamentos — criação/edição/exclusão pela unidade
  (`grupoId`), linha consolidada sem sinal, `Idempotency-Key` só no POST, `versao` no PUT, 409/404/401/429, contas
  arquivadas só na edição e aviso de moedas diferentes. `npm run verify` full **verde** (33 suítes / 397 testes,
  typecheck, lint e export Web/iOS/Android); commit local na `fase/F1`, sem push. Fixtures de Lançamentos
  atualizados com os campos novos; nenhuma asserção removida/desativada.
- F1-T04-mobile (F1-T06, **fechado**): a lista deixou a rota de compatibilidade e a falta de virtualização na
  F1-T06 (consulta paginada + `FlatList`); o filtro por conta do RF-03 agora tem caso de uso (bottom sheet de
  filtros). Saldos chegaram na **F1-T05**.
- F1-T04-mobile (RA8): a captura de tela/app switcher passa a expor também **valor/descrição e nomes de conta das
  transferências** na linha e no formulário (criação e edição, antes de salvar); risco segue **aceito** (média),
  sem dependência nova, revisão em F2/F1-T10.
- F1-T04-mobile: validação em aparelho físico pendente (modo Transferência, selects de origem/destino, aviso de
  moedas diferentes, pago/pendente e confirmação de exclusão com leitor de tela). Os testes cobrem comportamento,
  não o visual.
- F1-T04-mobile: 429 por instância (DD-02), 401 dos providers, cache HTTP, backup do token e chave sem Web Crypto
  seguem com F1-T10-mobile/3.4/LGPD; a chave de idempotência em memória (perde ao fechar a aba/app) segue como risco
  aceito (W12 no web).
- F1-T05-mobile (2026-12-01): card de **saldos** na tela de Contas — `GET /api/financas/saldos` somente leitura,
  primeira carga sem `data` e campo com o `hoje` do servidor, "Hoje" sem `data`, toggle de arquivadas, realizado/
  previsto por conta e os dois totais literais do servidor (sem soma no cliente), `errors[data]` no campo, erro
  independente da lista e recarga pós-escrita/pull/"Atualizar". `npm run verify` full **verde** (36 suítes /
  419 testes, typecheck, lint e export Web/iOS/Android); commit local na `fase/F1`, sem push. Nenhum teste
  existente foi alterado/desativado (os mocks de `contas.test.tsx`/`financas.test.tsx` só passaram a responder a
  nova leitura com um corpo vazio válido).
- F1-T05-mobile (rodada 1 de revisão/auditoria, 2026-12-01): toque no campo da data (inclusive parcial) preservado
  na primeira resposta (D65); "Hoje" deixou de fixar a data nas recargas — pós-escrita/"Atualizar" voltam a omitir
  `data` (virada do dia), enquanto "Ver saldo" mantém a data aplicada (D66); `errors[data]` só no campo, com o card
  em contexto genérico (D67); saldo por conta oculto enquanto uma nova consulta corre (D68). 6 testes novos (36
  suítes / **425 testes**), typecheck, lint e `npm run verify` full verdes; nenhum status do threat model mudou.
- F1-T05-mobile (RA8): a captura de tela/app switcher passa a expor também **saldo realizado/previsto por conta e
  os dois totais** na tela de Contas; risco segue **aceito** (média), sem dependência nova, revisão em F2/F1-T10.
- F1-T05-mobile: resposta de saldos fora do contrato vira erro com "Tentar novamente os saldos" (não `—`); o `—` é
  defesa do formatador para valor não seguro/moeda inválida e está em `tests/saldos-dominio.test.ts` (D58/D59).
- F1-T05-mobile (F1-T06/T08, **F1-T06 fechado**): filtros/paginação foram entregues na F1-T06; dashboard/medição de
  p95 e a borda do total
  com uma perna de transferência em conta arquivada (`incluirArquivadas=false`) são de produto/backend da F1-T08 —
  o card mostra o total literal, sem corrigi-lo no cliente (D164 do web).
- F1-T05-mobile: validação em aparelho físico pendente (digitação da data no card, atalho "Hoje", toggle de
  arquivadas, totais em telas estreitas e anúncio da região viva/leitor de tela). Os testes cobrem comportamento,
  não o visual.
- F1-T06-mobile (2026-12-01): a lista usa `GET /api/financas/lancamentos/consulta` (`limite` 50, cursor keyset,
  `FlatList` virtualizada), com pull-to-refresh/"Carregar mais" sem duplicar, filtros em bottom sheet (texto só em
  memória), seleção em lote de lançamentos simples (`{id, versao}`, sem `Idempotency-Key`) e histórico em tela
  própria sem IP/UA. `npm run verify` full **verde** (40 suítes / 488 testes na rodada 1, typecheck, lint e export
  Web/iOS/Android); commits locais na `fase/F1`, sem push. Nenhum teste existente enfraquecido (os mocks da rota
  legada passaram a responder ao envelope da consulta; a assertiva de 422 `CONSULTA_MUITO_AMPLA` virou 400 da
  consulta).
- F1-T06-mobile (rodada 1, D81–D88): **404 de conta/categoria** no filtro é descartado com recarga única e aviso;
  "Filtros" fica habilitado no erro e o `ErrorState` oferece "Limpar filtros" (saída sempre possível). **Par de
  transferência dividido entre páginas** avisa "pode estar na próxima página"/"fora dos filtros" (nunca "suporte")
  e mantém editar/excluir/histórico desabilitados até o par aparecer — resolver a perna por `grupoId` exigiria
  rota nova (F1-T04/T10). **Data parcial** no filtro bloqueia o "Aplicar" (prop aditiva `onValidade` no
  `CampoData`). Alvos de toque ≥48 px nos chips/barra de seleção, `KeyboardAvoidingView` no `AppBottomSheet` e
  "Voltar" do Android fechando o histórico (`useFocusEffect` + `BackHandler`). Testes novos: 401 no
  "Carregar mais" da consulta/histórico, retentativa manual do lote após erro de rede (409 com a versão velha) e
  os cenários acima (+10; 478 → 488).
- F1-T06-mobile (pendências): o keyset não é snapshot (editar a `data`/excluir entre páginas pode pular/duplicar;
  toda escrita recarrega a primeira página); a busca é full scan no servidor e vai na query (`?texto=`) — o access
  log do Nginx pode registrá-la (**R21 do web**, dono infraestrutura/F1-T10); **`AJUSTE` deixou de falhar fechado
  na F1-T07-mobile**; a rota legada/teto/`Deprecation` saem na **F1-T10**; 429 por instância (DD-02), 401 dos
  providers, cache HTTP, backup do token e chave sem Web Crypto seguem com F1-T10-mobile/3.4/LGPD.
- F1-T07-mobile (2026-12-01): **ajuste de saldo** na aba Lançamentos — modo “Ajuste de saldo” no formulário
  existente (direção Entrada/Saída → `POSITIVO`/`NEGATIVO`, valor/data/conta/descrição/observação, `pagoEm`
  opcional = pendente, **sem categoria/moeda**), `POST /financas/ajustes` com `Idempotency-Key` e `PUT`/`DELETE
  /financas/ajustes/{id}` com `versao` (só no PUT; `Location` não seguido); resposta validada com
  `direcaoAjuste`; linha com sinal da direção, “Sem categoria” e badge “Ajuste de entrada/saída”; filtro
  `tipo=AJUSTE`; ajuste **fora do lote** (sem checkbox, “Selecionar todos” e corpo o ignoram); histórico com
  “Direção do ajuste”; 409/404 encerram a edição e recarregam, 422/429 (`Retry-After`)/401 no padrão e storage
  zero. `npm run verify` full **verde** (43 suítes / 522 testes, typecheck, lint e export Web/iOS/Android); commit
  local na `fase/F1`, sem push. Nenhum teste existente enfraquecido — as fixtures ganharam `direcaoAjuste: null` e
  a asserção de falha fechada virou prova de exibição.
- F1-T07-mobile (rodada 1, D98–D101): comentário de `lerConsulta` corrigido; `corpoDoAjuste()` valida e reduz o
  corpo antes do `fetch` (direção/valor/data/conta/`pagoEm`/textos e `versao` só no PUT, sem campo a mais); teste de
  exclusão prova `/api/financas/ajustes/{id}` sem `/lancamentos/`; edição de ajuste pago preserva `pagoEm` e
  desmarcar “Já foi pago” envia `null`; RA8/SM8 citam ajustes sem mudar decisão/severidade. Gate **43 suítes / 527
  testes**.
- F1-T07-mobile (RA8): a captura de tela/app switcher passa a expor também **valor, descrição e direção de
  ajustes** na lista e no formulário; risco segue **aceito** (média), sem dependência nova, revisão em F2/F1-T10.
- F1-T07-mobile: validação em aparelho físico pendente (direção Entrada/Saída no formulário, leitor de tela nos
  chips de tipo/direção, lista com muitos ajustes e confirmação de exclusão). Os testes cobrem comportamento, não o
  visual.
- F1-T07-mobile (pendências): `direcaoAjuste` nulo num `AJUSTE` é **resposta fora do contrato** (retry), enquanto o
  web exibe neutro — a API/DB garantem a direção; a rota legada/teto/`Deprecation` seguem com F1-T10; 429 por
  instância (DD-02), 401 dos providers, cache HTTP, backup do token e chave sem Web Crypto seguem com
  F1-T10-mobile/3.4/LGPD.
- F1-T06-mobile (RA8): a captura de tela/app switcher passa a expor também o **texto de busca**, os **filtros
  aplicados** e o **histórico** (valor/descrição/autor); risco segue **aceito** (média), sem dependência nova,
  revisão em F2/F1-T10.
- F1-T06-mobile: validação em aparelho físico pendente (teclado sobre os bottom sheets — D85, leitor de tela nos
  chips/checkboxes, seleção com 100 itens, rolagem da `FlatList`, alvos de toque — D84 e "Voltar" físico — D86).
  Os testes cobrem comportamento, não o visual.
- F1-T08-mobile (2026-12-01): a aba **Resumo** consome `GET /api/financas/resumo` (somente leitura, sem query, sem
  `Idempotency-Key`) e mostra o dashboard com valores literais do servidor: ativas + previsto no card, arquivadas em
  bloco separado e fora do total (RN-015/D243), fluxos e resultado (negativo destacado), despesas por categoria raiz
  com cor validada e próximas contas na ordem do servidor. `lerResumo` recusa resposta fora do §8 (erro com retry),
  "Atualizar"/pull descartam resposta antiga por geração, 401 chama `expire` e nada vai para storage.
  `npm run verify` full **verde** em 2026-12-01 — **46 suítes / 554 testes**, typecheck, lint e export
  Web/iOS/Android; commit local na `fase/F1`, sem push. Nenhum teste existente enfraquecido (os textos do
  placeholder e o botão "Voltar para Tarefas" viraram dashboard e seletor de módulo; a asserção do RC-06 virou "só
  `/financas/resumo` é consultado"). Rodada 1 de revisão/auditoria: **46 suítes / 558 testes** (4 novos; D110–D113).
- F1-T08-mobile (RA8): a captura de tela/app switcher passa a expor **saldo das ativas, previsto do fim do mês,
  saldo das arquivadas, receitas/despesas/resultado do mês, despesas por categoria e as próximas contas**
  (valor/descrição/conta/categoria); risco segue **aceito** (média), sem dependência nova, revisão em F2/F1-T10.
- F1-T08-mobile (pendências): os links de mês/categoria navegam para `/financas/lancamentos` **sem filtro**, porque a
  aba não recebe params/query (o texto de busca é só em memória) — filtro por mês/categoria/dia/tipo exige mudar a
  tela de Lançamentos (tarefa própria/F1-T10); as próximas contas são apenas exibidas. Validação visual/leitor de
  tela em aparelho físico (região viva, links, telas estreitas) continua com o dono; p95/consulta única/
  `REPEATABLE READ`/teto `2^53-1` seguem com F1-T10/owner; cache HTTP, 401 dos providers, backup do token e chave sem
  Web Crypto seguem com F1-T10-mobile/3.4/LGPD. A flag `app.modulos.financas.habilitado` continua desligada em
  produção até o fechamento da fase (F1-T09/T10).
- F1-T09-mobile (2026-12-01): **lançamento rápido** na aba "+" — despesa/data de hoje/pendente por padrão, conta e
  categoria lembradas apenas em memória (por usuário, ativas e da natureza, fallback para a única conta ativa),
  escrita com `Idempotency-Key`/trava de duplo envio e 401/409/404/422/429/413, "Ver lançamentos" e "Usar formulário
  completo" (abre a criação em branco na aba Lançamentos). Lista e Resumo revalidam no foco por revisão em memória,
  sem cache. `npm run verify` full **verde** (48 suítes / 582 testes, typecheck, lint e export Web/iOS/Android);
  commit local na `fase/F1`, sem push. Nenhum teste existente enfraquecido (mocks de `expo-router` ganharam
  `useFocusEffect`; casos novos em domínio, tela, Lançamentos, Resumo e aba "+").
- F1-T09-mobile (rodada 1 de revisão/auditoria, 2026-12-02): a aba "+" **revalida contas/categorias no foco**
  (primeira conta criada em Planejar aparece ao voltar, preservando rascunho e seleção válida); `AuthProvider.clear`/
  `expire` limpam a memória do rápido e o pedido de "formulário completo" é **por usuário**; `corpoDoLancamento`
  reduz o corpo de criação/edição ao contrato antes do `fetch`; o refoco da descrição acontece no render seguinte
  (campo remontado com `autoFocus`, já editável); o feedback de sucesso tem `role=alert` + região viva; e
  `contaValida`/`categoriaValida` endurecem o nome (80/60, sem `U+202E`). Testes novos de `pagoEm`, 422
  `CHAVE_IDEMPOTENCIA_REUTILIZADA`, revisão no sucesso, guarda do D117 (formulário/seleção), categoria arquivada na
  fixture, deep link da aba com a flag desligada e limpeza de sessão. `npm run verify` full **verde** (48 suítes /
  **590 testes**, typecheck, lint e export Web/iOS/Android); commit de correção na `fase/F1`, sem push.
- F1-T09-mobile (pendências da rodada 1): revalidar **Contas/saldos** no foco (hoje só lista/Resumo revalidam) fica
  como pendência do **dono/F2**; `FinancasPlaceholder.tsx` está **sem imports** e vira legado documentado — a
  remoção física fica com o **dono** (gatilho: próximo wrap-up/build 4.0); o rascunho do "+" não sobrevive à troca
  de módulo/fechar o app (D117).
- F1-T09-mobile (limitações): o rascunho digitado no "+" **não** é transferido para o formulário completo — não há
  canal seguro sem storage/URL/global financeiro (W4); ele continua na aba "+" **enquanto a aba está montada** e a
  tela explica isso. Trocar de módulo (`router.replace('/home')`) ou fechar o app descarta o rascunho (memória, como
  no web). A data padrão é o `hoje` do
  aparelho (`dataHojeApi`), não o fuso do espaço — mesma decisão/pendência da entrega web (F1-T10/owner).
- F1-T09-mobile (RA8): a captura de tela/app switcher passa a expor **valor, descrição, conta e categoria do
  lançamento rápido antes de salvar** (inclusive a conta/categoria lembradas); risco segue **aceito** (média), sem
  dependência nova, revisão em F2/F1-T10.
- F1-T09-mobile: validação em aparelho físico pendente (foco na descrição, teclado sobre o formulário, anúncio da
  dica/feedback/erros, leitura dos radios de tipo/conta/categoria e alvos de toque). Os testes cobrem comportamento,
  não o visual. 429 por instância (DD-02), 401 dos providers, cache HTTP, backup do token e chave sem Web Crypto
  seguem com F1-T10-mobile/3.4/LGPD.
- F1-T10-mobile (2026-12-02): **E2E de tela do MVP** entregue em `tests/financas-mvp-e2e.test.tsx` com a árvore
  real de `app/` e `fetch` no envelope (7 testes; 401 no Resumo/rápido, 409 na conta/lote, flag desligada, deep
  link `/financas` sem sessão (A7) e storage zero), saldos com realizado/previsto **distintos do inicial** (90000/
  95000) e `PUT` de conta validado por corpo completo no servidor falso. Roteiro manual
  `docs/financas/E2E-MOBILE.md`. `npm test -- --silent` verde em **49 suítes / 597 testes**; gate full
  `npm run verify` verde (typecheck, lint, Jest e export Web/iOS/Android); commit local na `fase/F1`, sem push.
  Nenhum status do threat model foi promovido e nenhum teste existente foi enfraquecido.
- F1-T10-mobile (checklist §9/§10): **§9.4 (gate)** tem evidência real do app. **§9.1** tem a **parte funcional
  automatizada** (E2E Jest) como evidência **parcial**; a **execução do fluxo no aparelho permanece pendente do
  dono**, junto de **§9.2/§9.3** (401 nos providers, backup do token iOS, caches locais, guarda de build,
  ATS/HTTPS efetivo) e **§10** (R14/pinning, token/backup, caches, tela sensível, revisão humana), com dono/gatilho
  no roteiro e no threat model. A F1-T10 fica 🟨 até a execução no aparelho, a assinatura e o PR.
- F1-T10-mobile: o roteiro de aparelho **não** foi executado nesta tarefa (modo autônomo): ATS/HTTPS efetivo,
  ausência de campo de servidor, cache HTTP nativo, backup/restauração do Keychain, app switcher/screenshot (RA8),
  teclado/Safe Area/leitor de tela e Hermes/sem Web Crypto continuam pendentes do dono. A flag
  `app.modulos.financas.habilitado` continua `false` em produção.
- F1-T10-mobile: `src/features/financas/FinancasPlaceholder.tsx` (sem imports desde a F1-T09) **continua no
  repositório** — a remoção física não é possível neste ambiente; fica como pendência do **dono**, com gatilho no
  próximo wrap-up/build 4.0 do app. Revalidar Contas/saldos no foco (D120) também segue com o **dono/F2**.

## Notas para a próxima sessão
- Ciclo: `/proxima-tarefa` → `/spec` (no web) → `/feature <ID>-<parte>` → `/testar` → `/review` → `/wrap-up`. Ordem das partes: API → Web → Mobile.
- F0-T01-mobile: `npm run verify` full verde em 2026-11-28 (13 suítes, 59 testes; export Web/iOS/Android). Sem commit/push.
- F0-T04-mobile: commit `06f6822` (implementação) e commit de correções da rodada 1; `npm run verify` full verde em
  2026-11-29 (16 suítes, 83 testes — 24 novos em `modulos`, `moduloProvider` e `financas`; `navigation.test.tsx`
  mantido verde com o mock de `/api/modulos` refletindo o contrato normal; export Web/iOS/Android).
- No teste de navegação, o `fetch` mockado devolve `{tarefas:true,financas:false}` para `/api/modulos`; o caso de
  corpo inválido (falha fechada) é coberto em `tests/modulos.test.ts` (`lerModulos`).
- Limitação aceita: dentro de Finanças > Perfil não há seletor/"Voltar" próprios (volta pela aba Resumo) — ver D38.
- Primeira execução do `CI Mobile` pendente; o secret `DEV_STANDARDS_TOKEN` já existe no repositório.
- F0-T08-mobile: concluída em 2026-11-29 (commits `b14ea6b` e `b1cbdc7`; gate `npm run verify` full verde pelo
  orquestrador — **21 suítes / 172 testes**, typecheck, lint e export Web/iOS/Android). Entregue em
  `src/domain/financas/` (`dinheiro`, `data`, `problema-api`), `src/features/financas/` (`CampoDinheiro`,
  `CampoData`) e `src/services/problem-details.ts` (parser compartilhado; `api.ts` não depende do módulo Finanças);
  `request()` lê `message`/`code`/`errors[]` **só em 4xx** e 5xx/3xx/rede ficam genéricos. Duas rodadas de
  correção (D50–D59): seleção/digitação em centavos, data preenchida preservada (ref `valorEmitido`), colagem
  inválida não altera o valor, negativo rejeitado na coleta, chave de campo sanitizada, data > 8 dígitos rejeitada.
  **Residuais não bloqueantes para a F1/threat model:** corpo de 5xx ainda é lido/parseado por completo em
  `request()` (mover o `response.json()` para o bloco 4xx), teto de itens inválidos em `errors[]`, `code`/`campos`
  preenchidos também em 401/403/404, e `normalizeServer` morto aceitando HTTP/IP (remover na 3.4).
- `normalizeServer` em `src/services/api.ts` é código morto pré-existente (D55) — não mexer nesta tarefa.
- F0-T09-mobile: entregue `docs/financas/THREAT-MODEL-MOBILE.md` (seção 8 revisada contra o código/testes; tabela
  M1–M10, SM1–SM14, riscos R14/RA1–RA7, itens do dono e bloco de assinatura), além de `LEIA-ME.md`, deste
  `PROGRESS.md` e de `docs/auto/DECISOES-F0.md` (D60–D70). Nenhum código, teste, `package.json`, `app.json`,
  `.opencode/`, `AGENTS.md`, `.github/` ou `scripts/` foi alterado; o `../organiza-ai-web` não foi editado.
- F0-T09-mobile (auditoria): a primeira versão (`4c56f67`) foi corrigida sem tocar código. **M1/M10 não são
  `Mitigado`**; ver SM10 (401 em chamadas diretas), SM11 (backup do token), SM12 (caches LGPD), SM13 (R10),
  SM14 (falha ao limpar/logout offline) e RA5–RA7.
- Residuais do app que o threat model reatribuiu na revisão da F1-T01-mobile: `message` de 4xx em telas legadas
  sem `traduzirErroApi` (SM1, F1-T10-mobile), corpo de 5xx ainda parseado em `request()` + limite de bytes (SM2,
  3.4), `code`/`campos` em 401/403/404 (SM3, F1-T10-mobile), flag sem revalidação em sessão aberta (SM5,
  F1-T10-mobile), screenshot/app switcher (SM8 → **Aceito RA8**), notificações/anexos (SM9, F2), 401 em chamadas
  diretas nos providers (SM10, F1-T10-mobile), backup do token (SM11, F1-T10-mobile), caches LGPD (SM12, LGPD),
  R10 (SM13, F1-T10) e falha ao limpar a sessão (SM14, F1-T10-mobile). `normalizeServer` (SM6/RA3) sai na 3.4; o
  token da prévia Web (SM7/RA4) está fora do build de loja.
- F1-T01-mobile: entregue em `src/types/financas.ts`, `src/domain/financas/{contas,idempotencia}.ts`,
  `src/features/financas/{ContasScreen,ContaFormulario,PlanejarScreen}.tsx`, `app/(main)/financas/contas.tsx`,
  serviço em `src/services/financas.ts`, `retryAfterSegundos` em `ApiError` (`src/services/api.ts`) e
  `dataHojeApi`/`traduzirErroDeTransporte` no domínio. A rota `contas` é registrada com `href: null` no
  `_layout.tsx` (as cinco abas continuam iguais) e o Planejar virou hub. Testes novos em
  `tests/{contas,contas-dominio,financas-contas-servico}.test.*` e cenários de rota/aba em
  `tests/financas.test.tsx`; nenhum teste existente foi enfraquecido. Gate `npm run verify` full (typecheck,
  lint, Jest e export) verde em 2026-12-01; suíte em **24 arquivos / 223 testes**.
- F1-T01-mobile (rodada 1 de revisão): `THREAT-MODEL-MOBILE.md` atualizado (M4 `Mitigado` só em Contas; M3
  permanece `Parcial` — F1-T10-mobile; M5/SM8 `Aceito (RA8)`; SM1/SM10 e itens não feitos reatribuídos), validação
  dos itens da API, rótulo "Saldo inicial", erro de `nome` anunciado, `Retry-After` em ações, mensagens genéricas
  e testes de 409/404 no POST, `errors[]` de cor/ícone, `incluirArquivadas=true`, storage zero e duplo envio.
  Decisões D10–D14.
- F1-T01-mobile (rodada 2 de revisão): `PROGRESS.md`/D11 alinhados a **M3 `Parcial`** (só M4 `Mitigado` em Contas);
  401 de ação também descarta a chave; validação de centavos corrigida (`12.5` → “centavos inteiros”); moeda
  validada como ISO de 2 casas e timestamps ISO em `contaValida`, com `—` em vez de `R$` para moeda inválida; o
  `Input` ganhou `invalid` opcional (borda vermelha do `nome`) sem duplicar o texto. Decisões D15–D17.
- F1-T02-mobile: entregue em `src/types/financas.ts` (tipos de categoria), `src/domain/financas/categorias.ts`
  (`nome`/natureza/pai, `agruparCategorias`, `arquivadaComMesmoNome`, `resumoSubcategorias`),
  `src/features/financas/{CategoriasScreen,CategoriaFormulario}.tsx` + `iconesCategoria.ts`,
  `app/(main)/financas/categorias.tsx`, serviço em `src/services/financas.ts` e rota oculta no `_layout.tsx`; o
  hub do Planejar passou a abrir Contas e Categorias. `contas.ts` extraiu `nomeTextoValido(max)` (contas 80,
  categorias 60) sem mudar comportamento. Testes novos em
  `tests/{categorias,categorias-dominio,financas-categorias-servico}.test.*` + cenários de rota/aba em
  `tests/financas.test.tsx`; nenhum teste existente enfraquecido. Gate `npm run verify` full (typecheck, lint,
  Jest e export) verde em 2026-12-01: **27 suítes / 280 testes** (276 na entrega + 4 da rodada 1).
- F1-T02-mobile (rodada 1): testes novos de 401 na carga (contas e categorias), de recusa de id antes do `fetch`
  na guarda `caminhoConta`/`caminhoCategoria` e de ausência da `Idempotency-Key` em `PUT`/`DELETE`/`arquivar`/
  `desarquivar`; confirmação de exclusão alinhada ao 409 real. Decisões D28–D33; gate final 27/280.
- No teste de navegação, o `fetch` mockado devolve `[]` para as rotas financeiras; o estado vazio de Categorias é
  usado para provar a rota oculta e o guard da flag. O estado vazio de Lançamentos prova a aba existente e o guard
  do deep link `/financas/lancamentos`.
- F1-T03-mobile: entregue em `src/types/financas.ts` (tipos de lançamento), `src/domain/financas/lancamentos.ts`
  (texto/valor/`pagoEm`, aviso de RN-014, caminho da categoria e opções de conta/categoria),
  `src/features/financas/{LancamentosScreen,LancamentoFormulario}.tsx`, `app/(main)/financas/lancamentos.tsx`, serviço
  em `src/services/financas.ts` (`lerLancamentos`, CRUD e guarda de id) e `invisiveisPresentes` em `contas.ts`
  (mesmo regex de invisíveis para a observação). Testes novos em
  `tests/{lancamentos,lancamentos-dominio,financas-lancamentos-servico}.test.*` + cenários de aba/flag em
  `tests/financas.test.tsx`; nenhum teste existente enfraquecido. Gate `npm run verify` full (typecheck, lint, Jest e
  export) verde em 2026-12-01: **30 suítes / 349 testes**.
- F1-T03-mobile (rodada 1): `LancamentosScreen` bloqueia o formulário inteiro durante o envio (D41), limpa a chave
  de idempotência ao fechar/abrir o formulário nas três telas (D42), não oferece pull-to-refresh com o formulário
  aberto (D43) e exibe erro tipado/mensagem própria para `TRANSFERENCIA`/`AJUSTE` (D44). RA8 documentado também
  para a criação (D45); lista sem virtualização fica com F1-T06-mobile. Testes novos: 10 (349 no total).
- A chave de idempotência e o `Retry-After` continuam sendo os mesmos utilitários da F1-T01; não há dependência
  nova nesta entrega.
- F1-T05-mobile: entregue em `src/types/financas.ts` (`ContaSaldo`/`SaldosDoEspaco`/`SaldosConsulta`),
  `src/domain/financas/saldos.ts` (`formatarValorSaldo`, com `—` fora do contrato), `src/features/financas/
  SaldosCard.tsx` + integração na `ContasScreen` (leitura própria, recarga pós-escrita/pull/"Atualizar" e valores
  por conta na linha) e `src/services/financas.ts` (`lerSaldos` + `saldos`). Testes novos em
  `tests/{saldos,saldos-dominio,financas-saldos-servico}.test.*` (22) e os mocks de `contas.test.tsx`/
  `financas.test.tsx` passaram a responder a nova leitura com um corpo vazio válido; nenhuma asserção existente
  foi alterada. Gate `npm run verify` full verde em 2026-12-01: **36 suítes / 419 testes**. Decisões D57–D64.
  Rodada 1 de revisão: **425 testes** (6 novos em `tests/saldos.test.tsx`) e D65–D69 (data parcial, "Hoje" sem
  `data` nas recargas, `errors[data]` só no campo, valor por conta oculto durante a consulta).
- F1-T05-mobile (próximas): a resposta de saldos é validada estritamente (resposta fora do contrato → erro com
  retry, não `—`); o `—` é defesa do formatador. A borda do total com perna arquivada e a medição de p95 do
  endpoint seguem com a F1-T08; `data`/`incluirArquivadas` vivem só no estado da tela (sem URL), como no web.
- F1-T06-mobile: entregue em `src/types/financas.ts` (filtros/consulta/histórico/lote), `src/domain/financas/`
  (`consulta-lancamentos` com `FILTROS_VAZIOS`/normalização/erros/resumo, `historico-lancamentos` com campos
  conhecidos/autor/formatação, `lote-lancamentos` com teto/natureza/itens, `formatarDataHoraApi` em `data` e
  `pernaSaidaId`/`pernaEntradaId` em `transferencias`), `src/services/financas.ts` (`consultarLancamentos`,
  `lerConsulta`, `historicoLancamento`, `lerHistorico`, `acoesEmLote`, `lerAcaoLote`; `listarLancamentos` saiu),
  `src/features/financas/{LancamentosScreen,FiltrosLancamentosSheet,CategoriaLoteSheet,HistoricoLancamentoScreen}.tsx`
  e `FilterChip` ganhou `accessibilityLabel` opcional. Testes novos em
  `tests/{consulta-lancamentos-dominio,financas-consulta-servico}.test.ts`,
  `tests/{lancamentos-consulta,lancamentos-historico}.test.tsx` + 2 de `formatarDataHoraApi` em `tests/data.test.ts`;
  os mocks de `lancamentos.test.tsx`/`transferencias.test.tsx`/`financas.test.tsx` passaram a responder
  `/consulta` com o envelope. Gate `npm run verify` full verde em 2026-12-01: **40 suítes / 488 testes** (478 na
  entrega + 10 da rodada 1). Decisões D70–D88. O histórico é uma tela **dentro da aba** (sem rota/deep link) — o id
  opaco não vai para URL.
- F1-T06-mobile (rodada 1): `LancamentosScreen` descarta conta/categoria no 404 e recarrega uma vez; `CampoData`
  ganhou `onValidade` aditivo (data parcial bloqueia o filtro); `FilterChip` ganhou `minHeight` (sheets usam
  `tokens.touch`); `AppBottomSheet` ganhou `KeyboardAvoidingView`; `HistoricoLancamentoScreen` registra
  `BackHandler` com `useFocusEffect`. Testes: 404 conta/categoria/4xx persistente, data parcial, par parcial com
  `temMais` e após "Carregar mais" (domínio + tela), 401 no "Carregar mais" da consulta/histórico, retentativa
  manual do lote após erro de rede e "Voltar" do Android. Decisões D81–D88.
- F1-T06-mobile (revisão): conferir o contrato do lote sem `Idempotency-Key` (D189), o teto de 100 e a natureza
  única (D199), a recarga da primeira página após escrita/lote (D193), o "Carregar mais" sem duplicar e o
  histórico sem IP/UA; o R21 (access log) não muda nesta tarefa.
- F1-T08-mobile: entregue em `src/types/financas.ts` (`ResumoFinanceiro`/`DespesaPorCategoria`/`ProximaConta`),
  `src/domain/financas/resumo.ts` (`corDoResumo`, `sinalDoResumo`, `rotuloDoTipoResumo`, `periodoDoResumo`),
  `src/features/financas/ResumoScreen.tsx` e `app/(main)/financas/resumo.tsx` (a aba deixa o placeholder),
  `src/services/financas.ts` (`lerResumo`, `resumo`, tetos `MAX_PROXIMAS_CONTAS`/`MAX_DESPESAS_POR_CATEGORIA`).
  Testes novos em `tests/{resumo,resumo-dominio,financas-resumo-servico}.test.*` (27) e ajustes em
  `tests/financas.test.tsx` (mock do resumo; dashboard no lugar do texto do placeholder; seletor de módulo no lugar
  do botão "Voltar para Tarefas"; RC-06 vira "só `/financas/resumo`"). Gate `npm run verify` full verde em
  2026-12-01: **46 suítes / 554 testes**; decisões D102–D109. Rodada 1 de revisão/auditoria: **46 suítes / 558
  testes** (link "Ver todos os lançamentos", recarga mantendo o dashboard, provas de campos/ordem, texto da borda e
  moeda do item = envelope); decisões D110–D113.
- F1-T08-mobile (revisão): conferir que nenhum valor é somado (fixture incoerente), o bloco das arquivadas continua
  separado, `lerResumo` recusa o §8 fora do contrato (inclusive cor, texto fora da borda e moeda divergente), o link
  de categoria não inventa filtro e o 401 chama `expire`; a aba Resumo é a única chamada financeira ao abrir.
- F1-T09-mobile: entregue em `src/domain/financas/{lancamento-rapido,revalidacao}.ts`,
  `src/features/financas/{LancamentoRapidoScreen,OpcaoCampo,ErroDoCampo}.tsx`,
  `app/(main)/financas/novoLancamento.tsx`, `inputRef` aditivo no `Input` (foco programático) e `useFocusEffect`
  por revisão em `LancamentosScreen`/`ResumoScreen`. A rodada 1 acrescentou a recarga do rápido no foco
  (`LancamentoRapidoScreen`), a limpeza da memória em `AuthProvider.clear`/`expire`, o `corpoDoLancamento` em
  `src/services/financas.ts` (allowlist de criação/edição) e o endurecimento de `nome` em contas/categorias. Testes
  novos em `tests/{lancamento-rapido,lancamento-rapido-dominio}.test.*` (20), 2 de revalidação/pedido em
  `lancamentos.test.tsx`, 1 em `resumo.test.tsx`, 1 da aba "+" e 1 do deep link com a flag desligada em
  `financas.test.tsx`, mais os casos de `pagoEm`/422/revisão/sessão (18 na tela) e os de corpo/nome nos serviços.
  Gate full verde em **2026-12-02**: **48 suítes / 590 testes**. Decisões D114–D124. Nenhuma dependência nova e
  nenhum arquivo do web editado.
- F1-T10-mobile: entregue `tests/financas-mvp-e2e.test.tsx` (árvore real de `app/` via `renderRouter('./app')`,
  `fetch` no envelope; 7 testes, incluindo A7) e `docs/financas/E2E-MOBILE.md` (roteiro de aparelho M1–M7, **não
  executado**). Valores do resumo seguem o §12.2 da spec `F1-T10`; o E2E confere corpo/`Idempotency-Key`/`versao`,
  cursor, filtro, lote sem chave, histórico sem IP/UA, flag desligada, deep link sem sessão e Authorization sem
  `usuarioId`/`espacoId`. Gate full verde em **2026-12-02**: **49 suítes / 597 testes** (590 + 7). Decisões
  D125–D129 (rodada 1 em D130+). Nenhuma dependência nova, nenhum arquivo do web editado e nenhum status do threat
  model promovido.
