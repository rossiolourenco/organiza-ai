# Decisões — Fase F1 (modo autônomo, repositório do app)

> Registro das decisões tomadas sem humano respondendo (seção "Modo autônomo" do `AGENTS.md`).
> Contexto, opções, escolha e motivo. Numeração própria desta fase (`D1…`), como no
> `organiza-ai-web/docs/auto/DECISOES-F1.md`; a F0 do app está em `DECISOES-F0.md` (D1–D70).

## F1-T01-mobile (2026-12-01) — tela de contas, idempotência e conflito

### D1 — Contas como rota oculta + atalho no Planejar
- **Contexto:** o app tem cinco abas fixas em `app/(main)/financas/` (ADR-0003) e a primeira tela de
  negócio é Contas (F1-T01). Trocar a primeira aba (`Resumo`) por Contas mudaria o que existe;
  criar uma sexta aba viola o ADR.
- **Opções:** (a) substituir `Resumo` por Contas; (b) rota `contas` existente mas oculta na barra
  (`href: null`) + atalho na aba `Planejar`; (c) modal a partir de `Resumo`.
- **Escolha:** (b). `app/(main)/financas/contas.tsx` é registrada no layout com `href: null` e o
  `Planejar` deixa de ser placeholder: vira um hub com o cartão "Contas" (e "Categorias" marcado
  como "Em breve", sem prometer tela inexistente).
- **Motivo:** mantém exatamente as cinco abas e não muda o destino do seletor de módulo
  (`/financas` → `Resumo`, como hoje); o Planejar já é o lugar de "bases" do módulo e recebe as
  próximas telas sem tocar no shell. (c) esconderia a lista de um deep link e complicaria o retorno.

### D2 — Lista única com `incluirArquivadas=true`
- **Contexto:** RF-03 lista ativas por padrão e `incluirArquivadas=true` inclui as arquivadas; RF-08
  diz que a arquivada mantém histórico e não é editável. A tela mostra os dois grupos.
- **Opções:** (a) duas requisições (padrão + arquivadas); (b) uma requisição e separação no cliente;
  (c) só ativas com filtro que recarrega.
- **Escolha:** (b). A ordem do servidor (nome) é preservada em cada grupo; toda escrita recarrega a
  lista, mantendo o servidor como fonte da ordenação e da `versao`.
- **Motivo:** uma chamada a menos, sem estado de filtro, e o grupo Arquivadas é o histórico com
  Desarquivar/Excluir (sem Editar). Mesma escolha do D28 do web.

### D3 — `Idempotency-Key` por envio, reusada na retentativa do mesmo payload
- **Contexto:** RN-100 exige a chave na criação; replay devolve o mesmo 201 e a mesma chave com
  conteúdo diferente é 422. Um erro de rede pode ter criado a conta no servidor.
- **Opções:** (a) chave nova a cada toque; (b) chave por envio, guardada com uma impressão do
  payload e reusada enquanto ele não muda; (c) chave fixa pela vida do formulário.
- **Escolha:** (b). `chaveDoEnvio` guarda `{chave, impressao: JSON.stringify(dados)}` em `useRef`;
  é descartada após sucesso e no 401, e muda quando qualquer campo muda. O botão fica desabilitado
  durante o envio e um segundo toque com requisição em voo não dispara outra criação. Um 422
  `CHAVE_IDEMPOTENCIA_REUTILIZADA` também descarta a chave (ela já não serve); 5xx/rede/429 a
  preservam para a retentativa.
- **Motivo:** (a) transforma resposta perdida em conta duplicada; (c) devolve 422 quando o usuário
  corrige um campo. É o mesmo comportamento do D29 do web e o do botão da skill do módulo.

### D4 — Saldo inicial negativo: controle de sinal explícito
- **Contexto:** a API aceita `saldoInicialCentavos` negativo (RN-010), mas o `CampoDinheiro` da
  F0-T08 coleta somente magnitude (RC-03) e `lerCentavos` rejeita sinal. Alterar o campo
  compartilhado arriscaria os testes da F0-T08.
- **Opções:** (a) ensinar o campo a aceitar `-`; (b) `ToggleRow` "Saldo inicial negativo" + prévia
  assinada; (c) não permitir negativo no app.
- **Escolha:** (b). O formulário guarda `Math.abs(conta.saldoInicialCentavos)`, o switch define o
  sinal e a prévia mostra `Saldo informado: -R$ 50,00`; no salvar, `magnitude > 0 && negativo` vira
  `-magnitude`. O campo da F0-T08 não mudou.
- **Motivo:** o sinal fica explícito e anunciado (não depende de cor), não mexe na digitação em
  centavos e não impede editar conta negativa criada por outro cliente. Repete o D31 do web.

### D5 — `PUT` sem `moeda`, com a `versao` lida; 409/404 encerram a edição
- **Contexto:** RC-04 exige substituição completa + `versao`; `moeda` é opcional no PUT e só pode
  ser igual à da conta (D20 da API). A moeda é a do espaço até a F4-T03.
- **Escolha:** o corpo envia nome, tipo, saldo, data, cor, ícone e `versao`; **não** envia `moeda`.
  Em 409 (`CONFLITO_CONCORRENCIA`/`CONTA_ARQUIVADA`) e 404, a tela mostra a mensagem do servidor,
  recarrega a lista preservando essa mensagem e encerra o formulário. Em arquivar/desarquivar/
  excluir, o mesmo tratamento vale só para a conta afetada.
- **Motivo:** omitir `moeda` elimina um 422 por divergência de configuração; manter o formulário com
  a versão velha só repetiria o erro. O 404 de conta excluída em outra sessão não pode continuar
  oferecendo "Salvar alterações". Mesmos D30/D32 do web.

### D6 — 429: mensagem do servidor e bloqueio pelo `Retry-After`
- **Contexto:** o rate limit das escritas responde 429 com Problem Details e `Retry-After` (DD-02);
  reenviar durante a janela só gera outro 429.
- **Opções:** (a) só mostrar a mensagem e deixar o usuário tentar; (b) mostrar a mensagem, ler o
  `Retry-After` e desabilitar as escritas pelo tempo informado; (c) contagem regressiva própria.
- **Escolha:** (b). `ApiError` ganhou `retryAfterSegundos` (1–3600; o app não inventa valor): a tela
  exibe a mensagem do servidor e a linha "Aguarde N segundos antes de tentar novamente.", bloqueia
  envio/edição/arquivamento/exclusão e libera quando o timer do próprio header expira. Sem header,
  só a mensagem e nenhum bloqueio.
- **Motivo:** respeita o servidor sem criar número próprio nem timer de UI para uma janela de 60 s;
  a pausa é do tamanho exato que o servidor pediu. (c) poderia mostrar um contador divergente do
  `Retry-After` real. As leituras continuam permitidas (não consomem cota), então "Tentar novamente"
  da lista segue disponível.

### D7 — Chave de idempotência no Hermes: fallback documentado
- **Contexto:** o app não tem dependência de criptografia e o Hermes do React Native 0.81 não
  fornece Web Crypto; o web usa `crypto.randomUUID`/`getRandomValues` (D37). Adicionar
  `expo-crypto` seria dependência nova, fora do escopo autônomo.
- **Opções:** (a) parar e pedir dependência; (b) `randomUUID` → `getRandomValues` → último recurso
  com tempo + contador + aleatório do runtime; (c) chave fixa por sessão.
- **Escolha:** (b), em `src/domain/financas/idempotencia.ts`, com fonte injetável no teste. O
  último recurso é documentado e usado só quando o runtime não oferece Web Crypto.
- **Motivo:** a chave não é segredo nem autentica nada: o servidor a vincula ao espaço + hash do
  payload e uma colisão com conteúdo diferente responde 422, nunca grava outro dado. (a) bloquearia
  a entrega por um identificador não sensível; (c) quebraria a retentativa entre envios do mesmo
  formulário. O risco residual fica registrado em `docs/PROGRESS.md`.

### D8 — 401: defesa em profundidade e fluxo de sessão existente
- **Contexto:** chamadas diretas do módulo não passam pelo `Api` de Tarefas, que chama `expire` em
  401. Um 401 no meio de um formulário financeiro não deve deixar dado digitado/chave em memória.
- **Escolha:** em 401, fechar o formulário, descartar a chave pendente e chamar `expire(token)` do
  `AuthProvider` (que remove a sessão e leva ao login pelo layout raiz). A tela não inventa
  navegação nem tenta ler o token.
- **Motivo:** repete o padrão do `ModuloProvider`/`DataProvider` e o D41 do web, sem alterar o
  fluxo de autenticação. Coberto por teste que confere a limpeza da sessão e o formulário fechado.

### D9 — Moeda exibida no formulário
- **Contexto:** a moeda é a do espaço e o app não tem seletor até a F4-T03; a lista pode estar vazia
  ao criar a primeira conta.
- **Escolha:** usar a moeda da conta em edição, senão a da primeira conta da lista, senão `BRL`
  explícito no código, sem chamar `GET /api/financas/espaco` só para exibir.
- **Motivo:** mesmo fallback documentado do D44 do web (`espacos.moeda_padrao` só aceita `BRL` até
  a F4-T03). Gatilho para revisitar: primeira moeda diferente de BRL / F4-T03.

## Correções da revisão/auditoria da F1-T01-mobile (rodada 1, 2026-12-01)

### D10 — Screenshot/app switcher: risco aceito (RA8), sem dependência nova
- **Contexto:** a primeira tela financeira com saldo (Contas) torna M5/SM8 acionável; o documento do threat model
  dizia que a decisão era desta tarefa. A proteção nativa (`expo-screen-capture`/`FLAG_SECURE`/blur) exige
  dependência nova e teste em aparelho.
- **Opções:** (a) instalar `expo-screen-capture` e proteger a tela; (b) aceitar o risco e registrar; (c) não mostrar
  saldo (não atende o contrato).
- **Escolha:** (b). Risco **RA8** (`docs/financas/THREAT-MODEL-MOBILE.md` §4), severidade média, com mitigações
  existentes (dado só em memória, sem storage financeiro, sessão autenticada, sem valor em notificação) e
  **revisar em F2** (módulo habilitado) + checklist F1-T10-mobile. A alternativa (a) fica explicitamente listada
  como decisão do dono e pendência no `docs/PROGRESS.md`.
- **Motivo:** não adicionar dependência é critério de escalonamento do modo autônomo; (a) mudaria o binário e exigiria
  build/teste em aparelho, fora do escopo da correção. O risco é limitado a captura do próprio aparelho desbloqueado.

### D11 — Assinatura do threat model atualizada sem promoções sem prova
- **Contexto:** o artefato assinado na F0 (§7) manda atualizar na primeira escrita financeira; ele ainda dizia que não
  havia escrita/`Idempotency-Key`, tela com saldo, rota financeira ou 401 fora de `Api.call`/`ModuloProvider`.
- **Escolha:** atualizar M1/M2/M3/M4/M5, SM1/SM8/SM10 e reatribuir os itens não feitos. **M4** foi promovido a
  `Mitigado` **somente para Contas**, com arquivo/teste na linha; **M3** continua `Parcial` (a tela não usa id de
  deep link, mas o 404 alheio é prova do servidor); **M1** continua `Parcial` (providers fora da tela); **M5/SM8**
  viram `Aceito (RA8)`.
- **Reatribuições explícitas:** cache HTTP nativo e SM10/SM11/SM14 → **F1-T10-mobile**; SM2 → **3.4** (núcleo do
  transporte); SM12/RA2/RA6 e caches locais → **LGPD (com F1-T10-mobile)**; M8/R14/RA1 → decisão/checklist
  **F1-T10-mobile**; SM3/SM5 → **F1-T10-mobile**.
- **Motivo:** o documento é evidência de segurança; não promover M1 (o 401 ainda falha em
  `AuthProvider`/`SettingsProvider`/`FocusProvider`) nem esconder o que não foi feito. A promoção de M4 tem
  teste e escopo declarado; M3 permanece `Parcial` (id de deep link ausente, mas 404 alheio é prova do servidor) e
  as próximas telas financeiras repetem o padrão.

### D12 — Validação da resposta e rótulo de tipo sem protótipo
- **Contexto:** o `id` devolvido pela API é interpolado nas URLs de `PUT`/`DELETE`/`arquivar` e o `tipo` indexava
  `ROTULOS_TIPO`; uma resposta truncada/corrompida poderia montar uma URL estranha, quebrar a renderização ou cair
  em `Object.prototype` (`toString`).
- **Escolha:** `lerContas` valida cada item (`id` inteiro seguro e > 0, `tipo` do contrato, `nome` string, centavos
  inteiros seguros, data de calendário, `moeda`, `cor`/`icone`, `arquivada`, `versao`) e **falha a lista inteira**
  com a mensagem genérica + "Tentar novamente"; a tela troca o lookup por `hasOwnProperty` (`rotuloDoTipo`).
- **Motivo:** descartar um item em silêncio esconderia uma conta do usuário; falhar com retry é honesto e mantém a
  autoridade do servidor. O lookup próprio remove a possibilidade de `tipo` desconhecido herdar propriedade do
  protótipo. Coberto por `tests/financas-contas-servico.test.ts` (itens inválidos) e pelos testes da tela.

### D13 — Erros anunciados e `Retry-After` fora do formulário
- **Contexto:** o erro de `nome` vinha do `Input` compartilhado sem `accessibilityRole="alert"`; o aviso de espera do
  429 só existia dentro do formulário, mas arquivar/desarquivar/excluir também podem receber 429 com o formulário
  fechado.
- **Escolha:** renderizar o erro de `nome` fora do `Input` com `accessibilityRole="alert"` +
  `accessibilityLiveRegion="polite"` (sem tocar no `Input` de Tarefas; não há ref encaminhada para focar sem alterar
  o componente compartilhado); mostrar "Aguarde N segundos…" na tela sempre que `esperaSegundos` estiver ativo, e
  dentro do formulário quando ele estiver aberto (sem duplicar). O `Retry-After` continua vindo do servidor.
- **Motivo:** fecha a lacuna de acessibilidade e cumpre o D6 para ações; o foco automático fica pendente de uma
  ref no `Input` compartilhado, que não foi alterado por instrução explícita.

### D14 — Ajustes de mensagem, idempotência e robustez da tela
- **Contexto:** achados baixos da revisão.
- **Escolha:**
  - `problemaDe` não repassa `Error.message` cru: rede usa `traduzirErroDeTransporte({status: 0})` e o resto cai no
    genérico "Não foi possível concluir a ação. Tente novamente.".
  - `CHAVE_IDEMPOTENCIA_REUTILIZADA` passa a dizer "Recarregue a lista e tente novamente." (o app não tem "página").
  - `montado.current = true` no efeito de montagem (StrictMode-safe) e trava síncrona `enviando` em `salvar`.
  - `icone: ""` da API vira "Sem ícone" (`conta.icone || null`); saldo acima de `Number.MAX_SAFE_INTEGER` mostra
    "Saldo acima do limite suportado pelo app…" e mantém o envio bloqueado.
  - Testes novos: POST 409/404 preservando formulário/preenchimento/chave, `errors[]` de `cor`/`icone`, URL com
    `incluirArquivadas=true`, teste negativo de `AsyncStorage`/`SecureStore`, duplo envio no mesmo frame e
    `Retry-After` em ação.
- **Motivo:** são correções de baixo risco que não mudam o contrato da API nem o comportamento de Tarefas; cada uma
  tem teste ou é coberta por um teste existente da tela. O saldo inseguro continua fora da lista (D12), mas o
  formulário mantém a defesa em profundidade e a mensagem correta caso receba o valor por outro caminho.

### D15 — Borda visual do `nome` sem duplicar o texto de erro
- **Contexto:** com o erro do `nome` fora do `Input`, o campo perdeu a borda vermelha; o `Input` compartilhado não
  expõe estado visual sem também renderizar o texto do erro.
- **Opções:** (a) passar `error` e manter o texto duplicado; (b) adicionar uma prop opcional `invalid` que só muda a
  borda; (c) criar um `Input` só para Finanças.
- **Escolha:** (b). `Input` ganhou `invalid?: boolean` (padrão `false`), aplicada apenas ao `borderColor`; o
  `ContaFormulario` passa `invalid={!!erroDoCampo('nome')}` e mantém o `Text` com `role="alert"`/live region.
- **Motivo:** é aditivo e não muda nenhum uso existente de Tarefas (padrão `false`), evita duplicar a mensagem e
  mantém o anúncio acessível. (c) duplicaria o componente por um detalhe visual.

### D16 — 401 em ação também descarta a chave; ordem da validação de centavos
- **Contexto:** a evidência do SM10 dizia que `tratarErroDeEscrita` **e** `tratarErroDeAcao` descartavam a chave,
  mas só o primeiro fazia; além disso, a validação testava `isSafeInteger` antes de `isInteger`, deixando o ramo de
  “centavos inteiros” inalcançável para `12.5`.
- **Escolha:** `tratarErroDeAcao` no ramo 401 também faz `chavePendente.current = null` (além de fechar o formulário
  e chamar `expire`); a validação passou a checar `!Number.isInteger` primeiro e `!Number.isSafeInteger` depois.
  Teste novo em `ContaFormulario` para `12.5` (“Informe o valor em centavos inteiros.”) e o de limite seguro
  continua valendo para `MAX_SAFE_INTEGER + 1`.
- **Motivo:** a chave pendente não pode sobreviver a uma sessão encerrada, mesmo quando o 401 vem de uma ação da
  lista; a ordem das mensagens segue a causa real do valor (não inteiro ≠ fora do intervalo seguro). O teste do
  descarte em ação não é observável (a tela desmonta na sessão expirada), então a prova é o código + o teste de
  `expire`/formulário fechado já existente.

### D17 — Moeda/timestamps validados na resposta; `—` em vez de `R$` inventado
- **Contexto:** `contaValida` prometia `item is ContaFinanceira` sem validar `arquivadoEm`/`criadoEm`/`atualizadoEm`,
  e `saldoFormatado` usava `normalizarMoeda`, que troca moeda inválida por `BRL` — exibiria `R$` para um valor que
  não é em reais.
- **Opções:** (a) estreitar o tipo para só os campos validados; (b) validar os três timestamps e a moeda.
- **Escolha:** (b). `contaValida` exige `moedaValida` (ISO 4217 de 2 casas), `arquivadoEm` nulo ou ISO e
  `criadoEm`/`atualizadoEm` ISO; `saldoFormatado` devolve `—` quando `moedaValida` falha, sem fallback `BRL`.
- **Motivo:** manter o tipo do contrato sem espalhar um subtipo pela tela; uma resposta corrompida vira erro
  visível com retry (ou `—` na defesa em profundidade) em vez de um valor monetário falso. A documentação foi
  alinhada: M4 é o único promovido (`Mitigado` só em Contas); M3 permanece `Parcial` no threat model, D11 e
  `PROGRESS.md`.

## Pendências registradas na F1-T01-mobile

- **Validação em aparelho físico (dono):** conferir teclado sobre o formulário, leitor de tela nos
  grupos de tipo/cor/ícone, switch de saldo negativo e confirmação de exclusão. Os testes cobrem
  comportamento, não o visual.
- **Chave de idempotência sem Web Crypto (D7):** no Hermes o fallback usa tempo + contador +
  `Math.random`; se o app adotar `expo-crypto`/`react-native-get-random-values` (dependência nova,
  decisão do dono), trocar a ordem das fontes e apagar o último recurso.
- **429 por instância:** o contador do servidor é em memória por instância (DD-02); a tela respeita
  o header recebido, mas duas instâncias têm janelas independentes. Pendência de infraestrutura.
- **Lista sem paginação (baixo):** a API devolve todas as contas do espaço; o volume típico é
  pequeno. Paginação é decisão de produto se crescer.
- **Categorias no Planejar (baixo):** o cartão aparece como "Em breve" sem navegação; a tela é da
  F1-T02-mobile.
- **Edição do saldo inicial depois de lançamentos:** regra da F1-T03 (spec §5); a tela hoje permite
  editar como o contrato manda.

## F1-T02-mobile (2026-12-01) — categorias financeiras

### D18 — Categorias na rota oculta + hub do Planejar
- **Contexto:** o app tem cinco abas fixas (ADR-0003) e a tela de categorias é mais uma tela de negócio
  alcançada a partir de "bases" do módulo. O cartão "Categorias — em breve" da F1-T01 existia justamente
  para esta tarefa.
- **Opções:** (a) trocar uma aba; (b) rota `app/(main)/financas/categorias.tsx` com `href: null` e cartão no
  `Planejar`; (c) modal a partir de Contas.
- **Escolha:** (b). O cartão do Planejar vira navegável (`Categorias financeiras — abrir`) e a `_layout` das
  abas registra `categorias` com `href: null`; as cinco abas e o destino de `/financas` não mudam.
- **Motivo:** repete a decisão D1/ADR-0003 sem criar sexta aba nem mudar o shell; o Planejar é o hub das
  telas de configuração do módulo.

### D19 — Lista plana com `incluirArquivadas=true`, filtro de exibição ligado por padrão
- **Contexto:** RF-03 devolve a lista **plana** ordenada por natureza/raiz/nome; o web monta os dois níveis
  no cliente e o filtro "Mostrar arquivadas" vem ligado para explicar o nome reservado (D62/D64 do web).
- **Escolha:** uma chamada `listarCategorias(server, token, true)`; a árvore é montada por
  `agruparCategorias` e o toggle só filtra o que está em memória (não chama a API). A contagem de
  subcategorias de cada raiz usa a lista completa, inclusive as arquivadas (D70 do web); o filtro não
  inventa raiz quando a filha está oculta.
- **Motivo:** menos chamadas, uma única fonte de ordenação/`versao` (o servidor) e o mesmo comportamento do
  web. O toggle é preferência de tela, não dado financeiro: nada é persistido.

### D20 — `PUT` só com nome/cor/ícone + `versao`
- **Contexto:** RC-04 aceita `natureza`/`categoriaPaiId` como opcionais e exige o valor atual quando
  presentes; `categoriaPaiId: null` explícito numa filha é 400. A tela não move categoria de nível.
- **Escolha:** o tipo `CategoriaFinanceiraAtualizacao` tem só `nome`, `cor`, `icone` e `versao`; em edição a
  natureza e o nível aparecem como texto fixo ("Despesa · Subcategoria de X") e não entram no corpo.
- **Motivo:** omitir é permitido e elimina a classe inteira de 400/422 por divergência, sem alterar nada.
  Mesma decisão D63 do web.

### D21 — `Idempotency-Key` por envio (padrão da F1-T01)
- **Contexto:** RN-100/101 exigem a chave na criação e o replay do mesmo conteúdo; a F1-T01 já provou a
  mecânica na tela de Contas.
- **Escolha:** `chaveDoEnvio` guarda `{chave, impressao: JSON.stringify(dados)}`; reusa na retentativa do
  mesmo payload, renova quando qualquer campo muda, descarta após sucesso, no 401 e no 422
  `CHAVE_IDEMPOTENCIA_REUTILIZADA` (5xx/rede/429 preservam). Trava síncrona `enviando` impede duas criações
  no mesmo frame; a chave só é enviada no `POST`.
- **Motivo:** uma única convenção de escrita financeira no módulo (D3/D65 do web); a chave não é segredo e
  um conteúdo divergente responde 422, nunca grava outra categoria.

### D22 — 409 `CATEGORIA_DUPLICADA` explicado com a lista carregada, sem mexer no tradutor
- **Contexto:** a unicidade não libera o nome ao arquivar; o web passou a mostrar as arquivadas por padrão e
  acrescenta ao 409 a explicação de que o nome está reservado (D64/D71 do web). O `traduzirErroApi` do app
  tem precedência de `code` sobre `message` para códigos conhecidos.
- **Opções:** (a) só exibir a mensagem do servidor; (b) acrescentar o sufixo na tela quando existir categoria
  arquivada com o mesmo nome no mesmo nível; (c) criar uma mensagem nova por `code` em `problema-api.ts`.
- **Escolha:** (b). A tela usa `arquivadaComMesmoNome` (NFC + `trim`, sensível a caixa, só para exibição) e
  anexa "O nome está reservado por uma categoria arquivada neste nível: desarquive-a ou use outro nome."
  **somente** quando há correspondência local; a base vem de `errors[nome]`/`message` do servidor. (c) foi
  descartado para não sobrescrever a `message` específica do servidor com um texto genérico.
- **Motivo:** evita o impasse sem mudar o comportamento das Contas e mantém o servidor como autoridade da
  unicidade. Os demais 409 (`CATEGORIA_COM_SUBCATEGORIAS`, `CATEGORIA_ARQUIVADA`, `CATEGORIA_COM_LANCAMENTOS`
  na F1-T03) são exibidos pela `message` do Problem Details, sem inventar regra local.

### D23 — Validação da resposta no rigor das contas, inclusive auto-referência
- **Contexto:** `id`/`categoriaPaiId` são interpolados em URLs e definem a árvore; um item truncado poderia
  esconder a categoria (pai inexistente) ou montar uma URL estranha.
- **Escolha:** `lerCategorias` valida cada item (`id` seguro/positivo, `nome` string, `natureza` do contrato,
  `categoriaPaiId` nulo ou inteiro seguro **diferente do próprio id**, `cor`/`icone` no formato do contrato,
  `arquivada`, `versao` e timestamps ISO) e **falha a lista inteira** com a mensagem genérica + "Tentar
  novamente". Respostas de escrita não são consumidas pela tela (ela recarrega a lista), então não ganharam
  cópia do validador.
- **Motivo:** repetir D12/D17; esconder um item em silêncio seria pior que pedir para recarregar. A
  auto-referência é o `CHECK` da V010 e, sem ela, a categoria sumiria da árvore.

### D24 — Ícones: slug do contrato mapeado para o Feather, desconhecido vira cor
- **Contexto:** o backend grava slugs do vocabulário do web (`home`, `utensils`, `heart`, `shopping-bag`…),
  que não são nomes do Feather; tentar renderizar o slug direto resultaria em ícone vazio.
- **Escolha:** `iconesCategoria.ts` mantém um mapa explícito slug → Feather para o catálogo padrão, a lista de
  opções do formulário usa os mesmos slugs e um slug atual desconhecido é preservado como "Atual (slug)". A
  lista mostra a cor da categoria quando não há ícone conhecido.
- **Motivo:** não inventa vocabulário nem quebra ao editar uma categoria criada por outro cliente; nenhum
  valor/estado é derivado do ícone.

### D25 — Agrupamento puro no domínio e limites registrados
- **Contexto:** a árvore precisa ser testável sem montar a tela e o contrato não pagina (A3).
- **Escolha:** `agruparCategorias(categorias, mostrarArquivadas)` é função pura em
  `src/domain/financas/categorias.ts` (seções despesa → receita, raízes/filhas na ordem do servidor,
  contagens incluindo arquivadas) e `resumoSubcategorias` concentra o plural pt-BR.
- **Motivo:** mesma lógica do `montarSecoes` do web (D62/D70), coberta por teste de domínio. A paginação
  continua fora de escopo: quando entrar, uma filha cuja raiz ficou fora da página não pode desaparecer
  (pendência registrada; hoje a API devolve todas as categorias). Mover categoria de nível também segue fora
  de escopo (a relação é imutável após a criação).

### D26 — 409/404 encerram a edição, 401 descarta a chave e 429 bloqueia pelo `Retry-After`
- **Contexto:** a tela repete as regras de escrita da F1-T01 (D5/D6/D8/D16) numa segunda entidade.
- **Escolha:** em edição, 409 (`CONFLITO_CONCORRENCIA`/`CATEGORIA_ARQUIVADA`/`CATEGORIA_DUPLICADA`) e 404
  fecham o formulário e recarregam preservando a mensagem; em ação, o mesmo encerra a edição da categoria
  afetada. 401 fecha o formulário, descarta a chave e chama `expire(token)` (inclusive nas ações/recarga).
  429 exibe a mensagem do servidor e bloqueia envio/edição/arquivamento/exclusão pelo valor real de
  `Retry-After`; sem header, só a mensagem. Uma trava síncrona (`acaoEmVoo`) impede duas ações da lista no
  mesmo frame (arquivar/excluir duas vezes). Nenhum dado vai para `AsyncStorage`/`SecureStore` (teste
  negativo) e nenhum valor financeiro é calculado.
- **Motivo:** não manter uma versão velha oferecendo "Salvar alterações"; não deixar chave/dado digitado
  vivos após sessão encerrada; respeitar o servidor sem contador inventado. Coberto por testes de 409/404/401/
  429, duplo envio e storage zero.

### D27 — `nomeTextoValido(max)` compartilhado entre contas e categorias
- **Contexto:** a validação de nome (NFC, sem controle/invisíveis/`<`/`>`, ao menos uma letra/número) é
  sensível a segurança e não deve ser copiada; o limite muda (80 em contas, 60 em categorias — RC-03).
- **Escolha:** `src/domain/financas/contas.ts` extrai `nomeTextoValido(nome, max)`; `nomeContaValido` delega
  com 80 e `nomeCategoriaValido` com `NOME_MAXIMO_CATEGORIA = 60`. O fallback sem classes Unicode e as
  mensagens de formulário continuam iguais.
- **Motivo:** uma única implementação da regra, com o teste existente de contas mantido e o de categorias
  cobrindo 60/61; nenhum comportamento de Contas mudou.

## Pendências registradas na F1-T02-mobile

- **Validação em aparelho físico (dono):** conferir teclado sobre o formulário, leitor de tela nos grupos de
  natureza/categoria principal/cor/ícone, chips de raiz longa e a confirmação de exclusão. Os testes cobrem
  comportamento, não o visual.
- **Paginação/teto da lista (A3):** a tela renderiza todas as categorias devolvidas (36 padrão + criação do
  usuário), sem paginação; quando a API paginar, a filha cuja raiz ficou fora da página precisa de raiz
  sintética/seção própria. Gatilho F1-T06/Fase 4 (mesma pendência do web).
- **Mover categoria de nível:** fora de escopo (relação imutável); a tela explica que natureza/nível não mudam
  e oferece excluir + recriar.
- **Categorias com lançamentos (F1-T03):** a tela exibirá a `message` do 409 `CATEGORIA_COM_LANCAMENTOS` como
  qualquer outro 409, sem regra local antecipada.
- **Ícones fora do catálogo:** um slug desconhecido (criado por outro cliente) é preservado na edição, mas a
  lista mostra só a cor até o mapa ganhar o slug.
- **429 por instância:** o contador do servidor é em memória por instância (DD-02); a tela respeita o header
  recebido. Pendência de infraestrutura.
- **401 em chamadas diretas dos providers:** continua com F1-T10-mobile; a tela de Categorias cobre o próprio
  401 como a de Contas.
- **Chave de idempotência sem Web Crypto (D7):** o fallback documentado continua valendo; trocar por fonte
  criptográfica exige dependência nova — decisão do dono.

## Correções da revisão/auditoria da F1-T02-mobile (rodada 1, 2026-12-01)

### D28 — Texto da exclusão alinhado à regra real (arquivar não libera a raiz)
- **Contexto:** o backend conta **qualquer** subcategoria (ativa ou arquivada) para o 409
  `CATEGORIA_COM_SUBCATEGORIAS` na exclusão; o texto anterior ("arquive-as para manter o histórico") sugeria que
  arquivar liberaria a exclusão da raiz, o que não é verdade.
- **Escolha:** a confirmação passou a dizer: "Exclua as subcategorias antes — arquivá-las não libera a exclusão da
  principal. Para manter o histórico, arquive a categoria principal.", com o texto exato fixado em
  `tests/categorias.test.tsx`. A mensagem do servidor (`message`) continua sendo exibida no 409; a ambiguidade
  equivalente do texto do backend ("Exclua ou arquive as subcategorias antes") fica registrada no
  `docs/PROGRESS.md` como observação para o dono/F1-T10, **sem editar o `organiza-ai-web`**.
- **Motivo:** a tela não pode prometer um caminho que a API recusa; a correção é só de texto/UX e mantém o
  servidor como autoridade.

### D29 — Prova de que a `Idempotency-Key` só vai no POST
- **Contexto:** a chave é exigida na criação (RN-100) e não deve vazar para operações que não a usam; a revisão
  pediu prova explícita.
- **Escolha:** os testes de serviço de **categorias** e de **contas** asseguram `headers` sem `Idempotency-Key` em
  `PUT`, `DELETE`, `arquivar` e `desarquivar` (`expect(...).not.toHaveProperty('Idempotency-Key')`); o teste de
  tela de Categorias também captura os headers do `PUT` e das três ações da lista e confirma a ausência.
- **Motivo:** fecha a classe "chave em método errado" sem mudar o transporte; o POST continua com a chave e o
  teste existente.

### D30 — 401 na carga (GET) coberto e SM10 ajustado
- **Contexto:** a auditoria apontou que o 401 em SM10 era provado só em escrita/ação; a carga também chama
  `expire` no código, mas não tinha teste.
- **Escolha:** casos novos em `tests/categorias.test.tsx` e `tests/contas.test.tsx` — "401 na carga encerra a
  sessão e não renderiza a lista": asserção de `sessionStorage.write(null)` e ausência da lista/estado vazio. A
  linha SM10 do threat model passou a separar a prova da carga (sem formulário/chave) da prova de escrita/ação.
- **Motivo:** a evidência do documento tem de corresponder ao comportamento testado; nenhum item foi promovido
  (M1/SM10 seguem `Parcial` pelos providers/demais chamadas).

### D31 — Guarda de id no ponto de interpolação (contas e categorias)
- **Contexto:** o `id` vem da API e é interpolado nas URLs de `PUT`/`DELETE`/`arquivar`/`desarquivar`; a lista
  valida, mas uma ação futura poderia chamar o serviço por outro caminho.
- **Escolha:** `caminhoFinanceiro(base, id)` em `src/services/financas.ts` recusa `id` não inteiro, zero, negativo
  ou acima do inteiro seguro **antes do `fetch`**, com os wrappers `caminhoConta`/`caminhoCategoria` usados pelas
  oito funções de escrita. Testes de serviço de contas e categorias provam a recusa (`0`, `-1`, `1.5`, `NaN`,
  `MAX_SAFE_INTEGER+1`) com `fetch` não chamado.
- **Motivo:** defesa em profundidade no único ponto onde o id vira URL, sem duplicar a regra; a mensagem é
  genérica e não chega crua à UI.

### D32 — RA8 passa a incluir nomes livres de categoria
- **Contexto:** a tela de Categorias não exibe valor, mas mostra nomes digitados pelo usuário (podem revelar dado
  sensível, por exemplo uma condição de saúde numa subcategoria).
- **Escolha:** registrar a ampliação no M5/RA8 do `THREAT-MODEL-MOBILE.md`, mantendo a decisão de **risco
  aceito**, a severidade média e a revisão em F2/F1-T10; nenhuma dependência nova.
- **Motivo:** o documento deve refletir a exposição real sem transformar a entrega numa decisão de plataforma.

### D33 — Ramo inalcançável removido e contagens alinhadas
- **Contexto:** `escolherNatureza` só é chamado quando a natureza não está travada (sem pai), então o
  `setPaiId(null)` era inalcançável; o threat model ainda dizia 222 testes para a F1-T01 e a contagem da F1-T02
  mudou com os testes desta rodada.
- **Escolha:** remover o ramo do `CategoriaFormulario` (comportamento igual) e alinhar as contagens: F1-T01
  **24 suítes/223 testes**; F1-T02 **27 suítes/280 testes** (276 na entrega + 4 desta rodada) em
  `THREAT-MODEL-MOBILE.md`, `docs/PROGRESS.md` e `docs/auto/LOG-F1.md`.
- **Motivo:** código e documentação sem promessa falsa; nenhum teste enfraquecido.

### Pendências desta rodada

- **Mensagem do backend (`CATEGORIA_COM_SUBCATEGORIAS`):** o texto "Exclua ou arquive as subcategorias antes"
  sugere que arquivar libera a exclusão da raiz, mas a regra conta qualquer subcategoria. Observação registrada
  para o dono/F1-T10; **não** foi editado o `organiza-ai-web`.
- **RA8 ampliado:** nomes de categoria agora entram na exposição de screenshot/app switcher; a decisão de aceitar
  o risco (e a alternativa `expo-screen-capture`/blur/`FLAG_SECURE`) continua com o dono, revisão em F2 e no
  checklist F1-T10-mobile.
- As pendências da entrega (paginação A3, mover nível, ícone fora do catálogo, 429 por instância, 401 dos
  providers e chave sem Web Crypto) permanecem válidas.

## F1-T03-mobile (2026-12-01) — lançamentos de receita e despesa

### D34 — A aba existente + carga conjunta das três listas
- **Contexto:** a aba `Lançamentos` já existe na barra de Finanças (ADR-0003) e era placeholder; a tela precisa
  de lançamentos, contas e categorias para a lista e os selects. O web (D108) resolve com uma carga única.
- **Opções:** (a) trocar/adicionar aba; (b) preencher a aba existente e carregar as três listas em paralelo;
  (c) carregar contas/categorias sob demanda ao abrir cada select.
- **Escolha:** (b). `app/(main)/financas/lancamentos.tsx` passa a renderizar `LancamentosScreen`; `carregar()` faz
  `Promise.all` de `listarLancamentos` + `listarContas(true)` + `listarCategorias(true)`. Qualquer falha vira um
  único `ErrorState` com "Tentar novamente" e **esconde lista/formulário** (não há select incompleto); a ação
  "Novo" também fica desabilitada com erro de carga. Nenhuma sexta aba e nenhuma rota nova.
- **Motivo:** menor mudança possível (a aba é o destino esperado do usuário), uma chamada por recurso e o mesmo
  comportamento do web. (c) espalharia estados de carga e deixaria a lista renderizar nomes/caminhos ausentes.

### D35 — Leitura estrita do contrato F1-T03 e rota de compatibilidade
- **Contexto:** o contrato §8 desta tarefa só define `RECEITA`/`DESPESA`, com `contaId` e `categoriaId`
  obrigatórios. A API atual já recebeu `TRANSFERENCIA` (F1-T04) e `AJUSTE` (F1-T07) pelo web, com
  `categoriaId` nulo; as telas mobile desses tipos são tarefas donas próprias.
- **Opções:** (a) alargar o tipo agora e renderizar o que o app ainda não entende; (b) validar estritamente e
  falhar a lista inteira com "Tentar novamente"; (c) descartar em silêncio os itens desconhecidos.
- **Escolha:** (b). `lerLancamentos` exige `tipo` do contrato, `contaId`/`categoriaId` inteiros seguros e
  positivos, centavos inteiros até o teto, `moeda` ISO, `data` de calendário, `pagoEm` nulo/data (sem regra de
  ordem com `data`), `versao` e timestamps; um item fora do contrato falha a lista. **Pendência registrada:** um
  lançamento criado no **web** como transferência/ajuste faz a lista do app falhar fechada até
  **F1-T04-mobile/F1-T07-mobile** (não é escondido em silêncio). A rota continua a de compatibilidade, **sem
  query**; o limite de 1.000 e a consulta paginada/filtrada são **F1-T06** — acima do limite a API responde 422
  `CONSULTA_MUITO_AMPLA`, exibido pela `message` com retry.
- **Motivo:** "falhar fechado" e não inventar exibição para um contrato que a tarefa não cobre (a spec manda não
  criar regra além dela); descartar itens esconderia lançamentos do usuário. A extensão entra com a tarefa dona,
  que já tem os campos de transferência/ajuste no contrato.
- **Continuação (D44, rodada 1 de revisão):** a falha fechada ganhou erro tipado e mensagem própria na tela; a
  flag `app.modulos.financas.habilitado` permanece **`false`** até a **F1-T04-mobile/F1-T07-mobile** tratarem
  `TRANSFERENCIA`/`AJUSTE`, e as duas tarefas são donas de remover a falha fechada (e o teste que a fixa).

### D36 — Pago/pendente por `pagoEm` (sem booleano `pago`)
- **Contexto:** o contrato usa `pagoEm: DATE` nulo = pendente (D75/D109 do web) e o ajuste/transferência futuros
  seguem a mesma fonte. Não há relação obrigatória entre `data` e `pagoEm`.
- **Opções:** (a) booleano `pago` no corpo; (b) `pagoEm` derivado de um toggle "Já foi pago"; (c) campo de data de
  pagamento sempre visível.
- **Escolha:** (b). Ligar o toggle define `pagoEm = dataHojeApi()` (hoje); desligar envia `null`. Ao editar um
  lançamento já pago, a data lida é **preservada** enquanto o status não muda (editar descrição/valor não
  reescreve o pagamento); desmarcar e marcar de novo usa hoje. A tela mostra "Pago em dd/mm/aaaa" ou "Pendente"
  e não envia booleano `pago` nem `moeda`.
- **Motivo:** mantém uma única fonte de verdade e o contrato incremental; o web usa a data do lançamento, mas a
  instrução desta tarefa fixa "hoje quando pago" — a escolha preserva o histórico na edição. A ausência de ordem
  entre `data`/`pagoEm` é do contrato (pagamento antecipado/atrasado é legítimo).

### D37 — Conta/categoria: ativas + a já usada na edição, categoria pela natureza
- **Contexto:** RF-09 permite editar um lançamento que já usa conta/categoria arquivada, mas recusa novo/troca
  (409); RN-071 exige categoria da natureza do tipo.
- **Escolha:** `contasParaLancamento`/`categoriasParaLancamento` (domínio puro) oferecem só as ativas, **mais** a
  conta/categoria do lançamento em edição (marcadas "(arquivada)"). As demais arquivadas não aparecem. A categoria
  é filtrada pela natureza do tipo; trocar o tipo limpa a seleção incompatível. O rótulo mostra o caminho
  `Raiz › Filha` (mesmo `caminhoCategoria` da lista). Sem conta/categoria ativa, a tela avisa e mantém o envio
  bloqueado pela validação local; o servidor continua sendo a autoridade dos 409/422.
- **Motivo:** espelha a regra na UX sem impedir o histórico editável nem oferecer um item retirado para lançamento
  novo; os nomes de conta/categoria vêm da lista completa em memória.

### D38 — Idempotência, conflito e erros no padrão das telas anteriores
- **Escolha:** `Idempotency-Key` por envio com impressão do `JSON.stringify` do payload, reusada só na
  retentativa idêntica e renovada após sucesso, alteração dos dados ou 422 `CHAVE_IDEMPOTENCIA_REUTILIZADA`
  (5xx/rede/429 preservam); trava síncrona `enviando` contra duplo toque. `PUT` completo com a `versao` lida. Na
  **edição**, 409 (`CONFLITO_CONCORRENCIA`/`CONTA_ARQUIVADA`/`CATEGORIA_ARQUIVADA`) e 404 fecham o formulário,
  recarregam e mostram a `message`; no **POST** formulário e chave são preservados. `401` fecha, descarta a chave
  e delega ao `expire` na carga, na escrita e na exclusão. `429` exibe a mensagem e bloqueia pelo `Retry-After`
  real; `413` `CORPO_MUITO_GRANDE` e `422` `NATUREZA_INCOMPATIVEL` (campo `categoriaId`)/
  `MOEDA_INCOMPATIVEL` usam a mensagem do servidor, sem mapa novo em `problema-api.ts`. A exclusão pede
  confirmação, tem trava própria e trata 409/404 como as demais ações. Nada vai para
  `AsyncStorage`/`SecureStore`; nenhum valor é somado/convertido.
- **Motivo:** uma única convenção de escrita financeira no módulo (D3/D21/D26); o servidor é a fonte das
  mensagens e o app não inventa estado após conflito nem mantém dado após sessão encerrada.

### D39 — Domínio compartilhado e aviso de RN-014
- **Contexto:** descrição/observação têm a mesma defesa de texto das contas/categorias, mas a observação aceita
  `\n`/`\t`/`\r` e tem limite próprio (2000); o aviso de RN-014 depende da conta selecionada.
- **Escolha:** `contas.ts` exporta `invisiveisPresentes(texto)` (uma única implementação do regex de invisíveis,
  reusada por `nomeTextoValido`); `lancamentos.ts` tem `descricaoLancamentoValida` (reusa `nomeTextoValido(…,200)`),
  `observacaoLancamentoValida`, `valorLancamentoValido` (teto de R$ 100 bi), `pagoEmValido`, `avisoSaldoInicial`
  e `caminhoCategoria`. O aviso usa o **texto do web**: "Esta data é anterior ao saldo inicial da conta
  (dd/mm/aaaa). O lançamento é aceito, mas não entra no saldo.", comparando `AAAA-MM-DD` sem `Date`/fuso, e não
  bloqueia o envio.
- **Motivo:** mantém uma fonte única para a regra de segurança de texto e evita duplicar a regra do aviso; a
  comparação lexicográfica é correta para datas civis válidas (ano 0001–9999).

### D40 — Validação da resposta, contagens e pendências
- **Escolha:** `lancamentoValido` valida só o que a tela lê (id, tipo, descrição, centavos, moeda, datas, ids,
  observação, versão, timestamps) e **falha a lista inteira** com a mensagem genérica + "Tentar novamente";
  `pagoEm` não é comparado com `data` (o contrato não define ordem). A lista formata o valor no rigor de
  `formatarCentavos` e prefixa `+`/`-` pelo tipo (sinal de exibição, sem aritmética); moeda inválida vira `—`.
  Gate da entrega: `npm run verify` full (typecheck, lint, Jest e export) — **30 suítes / 349 testes** (280
  anteriores + 69 novos: 59 da entrega e 10 da rodada 1 de revisão). Nenhum teste existente foi
  alterado ou enfraquecido.
- **Motivo:** repetir o rigor de D12/D23/D33; uma resposta truncada vira erro visível com retry em vez de um
  lançamento escondido ou de um valor monetário inventado.

### Pendências registradas na F1-T03-mobile

- **Transferência/ajuste na lista (D35):** a API já devolve `TRANSFERENCIA`/`AJUSTE` criados no web, com
  `categoriaId` nulo; até **F1-T04-mobile/F1-T07-mobile**, a lista do app falha fechada com "Tentar novamente"
  ao encontrar um. Não há exibição inventada nem descarte silencioso.
- **Limite de 1.000 (F1-T06):** a rota de compatibilidade devolve no máximo 1.000; acima responde 422
  `CONSULTA_MUITO_AMPLA`, exibido pela `message`. Filtros/busca/paginação/saldos ficam com F1-T06/F1-T05.
- **Validação em aparelho físico (dono):** conferir teclado sobre o formulário, leitor de tela nos grupos de
  tipo/conta/categoria e no switch "Já foi pago", o aviso de RN-014, a lista com nomes longos e a confirmação de
  exclusão. Os testes cobrem comportamento, não o visual.
- **RA8 (screenshot/app switcher):** a tela exibe **valor e descrição** de lançamentos na lista e no formulário
  (criação e edição, inclusive antes de salvar), além da **observação** e dos nomes de conta/categoria; o risco
  segue **aceito** (média severidade, sem dependência nova) — ver `THREAT-MODEL-MOBILE.md`.
- **429 por instância (DD-02), 401 dos providers, cache HTTP, backup do token e chaves sem Web Crypto:** seguem
  com **F1-T10-mobile/3.4/LGPD**, como nas telas anteriores.
- **Mobile × web:** o web já exibe transferência/ajuste e saldos; o app só terá paridade nas tarefas donas
  (F1-T04/T05/T06/T07). Nada disso foi antecipado aqui.

## Correções da revisão/auditoria da F1-T03-mobile (rodada 1, 2026-12-01)

### D41 — Campos bloqueados durante o envio (achado médio)
- **Contexto:** a tela passava `bloqueado={acoesBloqueadas && !salvando}`, então o formulário continuava
  editável enquanto o `POST`/`PUT` estava em voo. O payload já foi capturado no `onSalvar`; alterar um campo
  nesse intervalo não mudava o envio e podia deixar a impressão de que a edição valeu.
- **Opções:** (a) permitir editar e avisar que a alteração não foi salva; (b) desabilitar todos os campos
  enquanto `salvando`/`bloqueado`/`esperaSegundos`.
- **Escolha:** (b). `LancamentosScreen` passa `bloqueado={acoesBloqueadas}` ao formulário (inclui `salvando`) e
  o `LancamentoFormulario` calcula `camposBloqueados` e aplica `editable={false}` nos `Input` (descrição e
  observação), `desabilitado` no `CampoDinheiro`/`CampoData` e no `Opcao` (novo prop, com
  `accessibilityState.disabled` e opacidade) e `disabled` no `ToggleRow`. O botão de envio continua `loading` e o
  "Cancelar" segue desabilitado enquanto salva. Não muda nenhum comportamento dos outros formulários.
- **Motivo:** o que aparece na tela é exatamente o que está sendo enviado; a trava síncrona contra duplo toque
  e o teste de duplo envio continuam valendo. Teste novo "bloqueia todos os campos enquanto o envio está em voo"
  cobre cada campo (mutação: sem o bloqueio, `editable`/`disabled` deixam de ser `false`/`true`).

### D42 — `Idempotency-Key` por sessão do formulário
- **Contexto (baixo/segurança):** a chave pendente sobrevivia ao fechamento do formulário; fechar com
  "Cancelar" e reabrir com o mesmo payload reusava a chave de uma intenção anterior. O reuso só faz sentido na
  retentativa do **mesmo formulário aberto**.
- **Escolha:** `chavePendente.current = null` em `fecharFormulario`, `abrirNova`, `abrirEdicao` (e
  `abrirSubcategoria` nas Categorias) e `removerEdicaoSeFor` nas telas de **Lançamentos**, **Contas** e
  **Categorias**. A retentativa sem fechar continua reusando a mesma chave (a impressão do payload segue
  igual); sucesso/401/422 já a descartavam. Testes nas três telas: reuso sem fechar e chave nova depois de
  fechar/reabrir com payload idêntico.
- **Motivo:** escopo mínimo do reuso, sem mudar o contrato nem o servidor; uma chave antiga de outro formulário
  não deve representar um novo envio.

### D43 — Pull-to-refresh desabilitado com o formulário aberto
- **Contexto (baixo):** o refresh recarregava a tela; uma falha de carga esvazia o branch `erroCarga` e
  descartava o formulário/dados digitados.
- **Escolha:** `onRefresh` só é passado ao `Screen` quando `!formAberto` (`refreshing` também só com o formulário
  fechado). Teste: há `RefreshControl` com a lista e nenhum com o formulário aberto.
- **Motivo:** o gesto de puxar não pode destruir o que o usuário está digitando; "Tentar novamente" continua
  disponível para erros de carga, e a lista recarrega após escrita.

### D44 — D35: falha fechada explícita e condição de liberação
- **Contexto:** a falha fechada de D35 devolvia a mensagem genérica ("Não foi possível concluir a ação...") e o
  usuário não sabia que o app estava desatualizado em relação ao web.
- **Escolha:** `LancamentoNaoSuportadoError` (em `src/services/financas.ts`) é lançado quando a lista traz
  `TRANSFERENCIA`/`AJUSTE` (antes da validação genérica); `LancamentosScreen.problemaDe` exibe, sem vazar dado,
  "Esta versão do app ainda não exibe transferências ou ajustes. Atualize o app para ver todos os lançamentos."
  com "Tentar novamente". Testes de serviço (erro tipado para os dois tipos, genérico para o resto) e de tela
  (mensagem, lista escondida, retry volta a funcionar). **Condição:** a flag
  `app.modulos.financas.habilitado` permanece **`false`** até a **F1-T04-mobile/F1-T07-mobile** tratarem os
  tipos; as duas tarefas são donas de remover a falha fechada, o erro tipado e o teste correspondente. Não há
  implementação de transferência/ajuste nesta rodada.
- **Motivo:** a mensagem explica a condição sem esconder lançamentos em silêncio nem prometer suporte; a flag
  desligada continua sendo o freio de segurança até a paridade.

### D45 — RA8 na criação, `pagoEm` na edição e dívida da lista longa
- **RA8 (baixo/segurança):** a descrição e a observação aparecem no formulário **também na criação**, antes de
  salvar (não só na edição). A redação de M5/SM8/RA8 foi corrigida; a decisão (**aceito**, severidade média) e a
  alternativa nativa seguem iguais.
- **Testes pontuais:** desmarcar "Já foi pago" na edição envia `pagoEm: null`; marcar pago na edição envia
  `pagoEm` = hoje; o 422 `CONSULTA_MUITO_AMPLA` da rota de compatibilidade aparece pela `message` com retry
  (caminho permanente até a F1-T06).
- **Lista longa:** a tela usa `ScrollView` sem virtualização e a rota de compatibilidade pode devolver até 1.000
  itens. **Não** virtualizar agora: a **F1-T06-mobile** substitui a lista pela consulta paginada
  (`/lancamentos/consulta`) e é dona do "carregar mais"/busca. Dívida de performance registrada no
  `PROGRESS.md` e na seção 3.1 do threat model; sem impacto de segurança (dado só em memória).
- **Motivo:** documentação sem promessa falsa; os testes fixam o contrato de `pagoEm` na edição e o caminho
  permanente de lista acima do limite sem antecipar a F1-T06.

### Pendências desta rodada

- **Flag `app.modulos.financas.habilitado` (D44):** só ligar depois de F1-T04-mobile/F1-T07-mobile tratarem
  transferência/ajuste; as duas removem a falha fechada e o teste.
- **Lista longa (D45):** ScrollView sem virtualização até F1-T06-mobile; risco aceito de performance.
- **RA8 (D45):** valor/descrição aparecem na lista e no formulário (criação e edição), inclusive antes de
  salvar; a decisão de proteção nativa continua com o dono.
- As pendências da entrega (aparelho físico, 429 por instância, 401 dos providers/cache/backup e chave sem Web
  Crypto) permanecem válidas.

## F1-T04-mobile (2026-12-01) — transferências entre contas

### D46 — Modo Transferência no formulário da aba Lançamentos
- **Contexto:** a spec §9 diz "opção 'Transferência' em `novoLancamento`" (web) e a sub-tarefa pede a opção no
  fluxo da tela Lançamentos; no app a aba "+" (`app/(main)/financas/novoLancamento.tsx`) é casca e pertence à
  **F1-T09** (lançamento rápido). Criar rota nova ou transformar a aba "+" agora conflitaria com a F1-T09.
- **Opções:** (a) rota `transferencias` nova; (b) formulário na aba "+"; (c) modo no formulário existente da aba
  Lançamentos.
- **Escolha:** (c). O seletor de tipo do formulário ganha **Transferência** na criação; editar um lançamento comum
  não oferece transferência e editar uma transferência trava o seletor (D136 do web). A aba "+" fica intocada.
- **Motivo:** menor mudança possível, sem sexta aba/ADR-0003 e sem antecipar a F1-T09; o formulário já tem
  descrição/valor/data/pago, então só entram origem/destino e a remoção de categoria/observação.

### D47 — Consolidação pura das pernas, espelhando a classificação do web
- **Contexto:** `GET /api/financas/lancamentos` devolve as duas pernas `TRANSFERENCIA` com o mesmo
  `grupoTransferenciaId` (D124 do web); a lista precisa de uma linha por transferência (RF-03).
- **Escolha:** `src/domain/financas/transferencias.ts` com `agruparLancamentos`: linha na posição da primeira
  perna na ordem do servidor, `SAIDA` = origem e `ENTRADA` = destino, valor/estado da perna base; estados
  `completa` (duas direções e mesma versão), `parcial` (falta direção) e `divergente` (versão diferente ou perna
  repetida). `parcial`/`divergente` exibem badge + orientação próprios e ficam **somente leitura**
  (`estado === 'completa'` e `grupoId` presente). Perna sem grupo vira linha parcial (`chave perna-<id>`).
- **Motivo:** o servidor garante o par (V012/serviço) e o cliente não pode escolher perna/versão nem recalcular
  valor; os dois estados têm orientações diferentes (D143 do web), e esconder a inconsistência seria pior.

### D48 — Serviço por unidade, UUID antes do `fetch` e validação da resposta
- **Escolha:** `criarTransferencia` (POST `/financas/transferencias` + `Idempotency-Key`),
  `atualizarTransferencia(grupoId, …)` (PUT com `versao`) e `excluirTransferencia(grupoId)` (DELETE, 204).
  `caminhoTransferencia` recusa `grupoId` fora do UUID canônico **antes** de montar a URL/fetch (mensagem
  genérica "Identificador inválido."). `lerTransferencia` valida a resposta do §8 (UUID, contas positivas e
  distintas, centavos no teto, moeda ISO, datas, descrição string, versão inteira) e falha com "Resposta
  inesperada do servidor."; o corpo do POST/PUT não leva `moeda`, `observacao`, `categoriaId` nem ids de
  espaço/usuário.
- **Motivo:** mesma defesa em profundidade de `caminhoConta`/`caminhoLancamento` e mesma convenção de
  idempotência; o `grupoId` vem da lista e não pode virar path arbitrário. A validação da resposta impede uma
  linha de transferência com valor/moeda inventados.

### D49 — Leitura estrita da perna e a falha fechada de `AJUSTE`
- **Escolha:** `LancamentoFinanceiro` ganha `grupoTransferenciaId`/`direcaoTransferencia` e `categoriaId` passa a
  `number | null`; `lancamentoValido` exige, em `TRANSFERENCIA`, categoria nula, direção `SAIDA`/`ENTRADA` e grupo
  nulo ou UUID; fora dela, categoria positiva e os dois campos de transferência nulos. `lerLancamentos` aceita
  `TRANSFERENCIA` e mantém `LancamentoNaoSuportadoError` **só para `AJUSTE`** (F1-T07-mobile é dona de removê-lo,
  junto do teste).
- **Motivo:** um `AJUSTE` lido como lançamento comum mostraria sinal/saldo errado; uma perna com grupo/direção
  trocados quebraria a consolidação. A transferência agora tem contrato e tela dona, então a falha fechada dela
  cai — a de ajuste continua até a tarefa dona.

### D50 — Formulário de transferência e validação local
- **Escolha:** origem, destino, valor (`CampoDinheiro`), data (`CampoData`), descrição e "Já foi pago" → `pagoEm`;
  **sem** categoria/observação. Origem/destino iniciais na criação: primeira conta ativa e primeira diferente;
  destino não oferece a origem; origem = destino é recusada no formulário em `contaDestinoId` ("Escolha contas
  diferentes.") além do 422 `TRANSFERENCIA_MESMA_CONTA` do servidor no mesmo campo. Aviso **informativo** (não
  bloqueante) quando as moedas diferem, com o texto do web; a autoridade é o 422 `MOEDAS_DIFERENTES`.
  Contas arquivadas só continuam selecionáveis se a transferência em edição já as usa (D77). RN-014 não se aplica
  (a transferência não entra no saldo como lançamento; F1-T05 calcula).
- **Motivo:** evita ida à API nos erros previsíveis sem duplicar regra de moeda/saldo; manter a conta histórica é
  o mesmo padrão revisado de Lançamentos/Contas.

### D51 — Escrita, concorrência, 429/401 e storage
- **Escolha:** `Idempotency-Key` por impressão do payload, reusada na retentativa idêntica e renovada após
  sucesso/alteração/422 `CHAVE_IDEMPOTENCIA_REUTILIZADA` (5xx/rede/429 preservam), com trava síncrona contra duplo
  toque e formulário bloqueado durante o envio (D41/D42). Na edição, `409 CONFLITO_CONCORRENCIA`/`CONTA_ARQUIVADA`
  e `404` encerram e recarregam; na criação, formulário e chave são preservados. Exclusão pela unidade com
  confirmação, trava própria e a mesma recarga em 409/404. `429` usa o `Retry-After` real; `401` descarta a
  chave/formulário e chama `expire` na carga, escrita e exclusão. Nada em `AsyncStorage`/`SecureStore`; nenhum
  valor somado/convertido.
- **Motivo:** uma única convenção de escrita financeira no módulo (D3/D21/D26/D42) e o servidor como autoridade do
  par; dado financeiro não sobrevive à sessão.

### D52 — Evidência e limites
- **Escolha:** testes novos em `tests/transferencias-dominio.test.ts` (8), `tests/financas-transferencias-servico.test.ts`
  (16) e `tests/transferencias.test.tsx` (20), total **44**; fixtures de Lançamentos ganharam os campos novos e o
  teste de falha fechada passou a cobrir só `AJUSTE` (nenhuma asserção removida). Gate `npm run verify` **full
  verde** em 2026-12-01 — **33 suítes / 393 testes** (349 anteriores + 44), typecheck, lint e export
  Web/iOS/Android. Sem dependência nova; nenhum arquivo do web editado.
- **Limites:** a lista continua a rota de compatibilidade (1.000 itens, sem virtualização) até F1-T06; o filtro por
  conta (RF-03) não tem caso de uso sem filtros; saldos/totais são F1-T05; a chave de idempotência em memória
  (fechar o app perde a retentativa) segue como risco aceito (W12 do web) e a validação em aparelho físico segue
  com o dono.

## Correções da revisão/auditoria da F1-T04-mobile (rodada 1, 2026-12-01)

> `reviewer`: **APROVADO COM RESSALVAS** (5 baixos); `security-auditor`: **SEM ACHADO BLOQUEANTE/ALTO/MÉDIO**
> (2 baixos). Correções aplicadas em um commit, sem enfraquecer teste e sem tocar em backend/banco/Tarefas.

### D53 — Exclusão de transferência exige o par canônico (defesa em profundidade)
- **Contexto:** a ação de excluir já nascia desabilitada em `parcial`/`divergente`, mas `executarExclusaoTransferencia`
  só checava `grupoId`. Entre a confirmação e o envio o estado pode mudar (recarga/edição concorrente), e a
  auditoria pediu a guarda explícita como no web (`podeEditarTransferencia`).
- **Escolha:** `onExcluir` só abre a confirmação com `estado === 'completa'` **e** `grupoId`; a função de exclusão
  repete a checagem (`estado !== 'completa' → return`) antes de qualquer `DELETE`. Teste novo: consolidação
  `parcial` mantém a ação desabilitada, não abre a confirmação e não dispara `DELETE`.
- **Motivo:** o servidor garante o par (V012/serviço), mas o cliente não deve enviar uma exclusão de perna
  inconsistente por estado obsoleto; a guarda é barata e não muda o caminho feliz.

### D54 — Lacunas de teste da rodada 1
- **Escolha:** `tests/transferencias.test.tsx` ganhou 4 cenários: (a) `409 CONTA_ARQUIVADA` na edição (o
  `CONFLITO_CONCORRENCIA` já estava coberto) encerra e recarrega; (b) `413 CORPO_MUITO_GRANDE` no POST exibe a
  `message` e preserva descrição/valor no formulário; (c) `401` na **exclusão** fecha a confirmação e chama
  `expire`; (d) `parcial` não dispara `DELETE`. Nenhuma asserção existente foi removida/alterada.
- **Motivo:** fechar os caminhos de erro que a auditoria apontou como não provados, mantendo o custo baixo
  (mesmo padrão de mock das demais telas).

### D55 — Evidência do threat model corrigida (sem promoção de status)
- **Contexto:** a revisão F1-T04 citava `tests/transferencias.test.tsx` com o nome do teste de **carga** de
  `tests/lancamentos.test.tsx`; a tela de transferências usa a mesma `carregar` de Lançamentos, mas não tem teste
  próprio de 401 na carga.
- **Escolha:** a linha de M1/SM10 passou a citar a carga em `tests/lancamentos.test.tsx` (a tela de transferências
  reusa a mesma função) e a **exclusão** em `tests/transferencias.test.tsx` (novo teste); o resumo da revisão
  (`:54-55`) e a seção 3.1 foram alinhados. **Nenhum status promovido**: M1/SM10 continuam `Parcial
  (F1-T10-mobile)` e M4 segue `Mitigado`; RA8 continua **aceito**. Contagens atualizadas para **33 suítes / 397
  testes** (44 da entrega + 4 da rodada).
- **Motivo:** evidência rastreável é requisito da assinatura; citar um teste inexistente no arquivo seria prova
  falsa.

### D56 — Limpeza explícita na troca de sessão
- **Contexto:** a tela zerava listas/formulário no efeito de sessão, mas `chavePendente`, a confirmação de
  exclusão, a espera do 429 e o timer só eram limpos no unmount ou no fluxo de 401 que fechava o formulário.
- **Escolha:** o efeito que depende de `carregar` (sessão/token) agora invalida a geração em voo
  (`geracao.current += 1`) e limpa **explicitamente** `chavePendente.current`, `enviando`/`acaoEmVoo`, o timer de
  espera e `setConfirmando(null)`/`setEsperaSegundos(null)` antes de recarregar. Sem teste direto novo: a troca de
  sessão no harness derruba a árvore pelo `AuthProvider`; o caminho observável segue coberto pelos testes de 401.
- **Motivo:** evita carregar estado da sessão anterior (chave/timer/confirmação) para uma nova sessão, mesmo que
  hoje a tela seja desmontada pelo guard de sessão; é higiene de estado, sem mudança de comportamento no caminho
  feliz.

## F1-T05-mobile (2026-12-01) — saldos realizado e previsto

### D57 — Card de saldos na tela de Contas, sem rota nem aba nova
- **Contexto:** a spec §9/§13 coloca o card de saldos na tela de contas (o web o pôs em `/financas/contas`) e o app
  tem cinco abas fixas (ADR-0003) com Contas em rota oculta (D1).
- **Opções:** (a) aba/tela nova de saldos; (b) card na tela de Contas com os valores por conta nas linhas existentes;
  (c) card no Resumo.
- **Escolha:** (b). `SaldosCard` entra na `ContasScreen` (depois do formulário e antes da lista), os totais ficam no
  card e o **realizado/previsto de cada conta** entra na linha que já mostra o saldo inicial; nenhuma rota, aba ou
  item de menu mudou. O Resumo segue com a casca honesta até a F1-T08.
- **Motivo:** mesma escolha do web (D166): o usuário vê "o que tem" junto das contas que alimentam o cálculo, sem
  antecipar o dashboard (F1-T08) nem criar sexta aba.

### D58 — Totais e valores são os do servidor; `—` só para valor fora do contrato
- **Contexto:** RN-015/D153 definem o total como a soma **exata** das contas devolvidas e a D168 do web proíbe
  recalcular no cliente. A resposta pode trazer um total que não "fecha" com as linhas (perna arquivada, D164).
- **Escolha:** os totais do card e o par realizado/previsto de cada linha vêm **literalmente** do corpo; nenhuma
  soma/subtração/conversão existe no app. `formatarValorSaldo` (domínio) formata centavos + moeda e devolve `—`
  apenas para moeda fora do contrato (não ISO 4217 de 2 casas) ou valor fora do intervalo seguro — nunca troca a
  moeda por `BRL`. O serviço valida inteiros seguros antes de renderizar, então `—` é defesa em profundidade (mesma
  do D177 do web), coberta em teste de domínio.
- **Motivo:** o servidor é a autoridade do saldo (ADR-0003); exibir um total recalculado esconderia a regra de
  arquivadas/transferências e inventaria um valor que o backend não afirmou.

### D59 — Serviço `saldos`: query só do que existe e leitura estrita do §8
- **Contexto:** a rota é somente leitura e o contrato aplica `data` aos dois saldos, com `hoje`/`data` devolvidos
  pelo servidor (RN-080) e `incluirArquivadas` explícito (RN-015).
- **Escolha:** `saldos(server, token, { data?, incluirArquivadas? })` monta a query com `incluirArquivadas`
  (`true`/`false`, padrão `false`) e só inclui `data` quando ela existe e é `AAAA-MM-DD`; valor fora do formato é
  recusado **antes** do `fetch`. `lerSaldos` valida o envelope (`hoje`/`data` de calendário, `moeda` ISO de 2 casas,
  `contas[]`) e cada item (`contaId` seguro/positivo, `nome`, `tipo` do contrato, `moeda`, `arquivada` booleana,
  `saldoInicialCentavos`/`saldoRealizadoCentavos`/`saldoPrevistoCentavos` inteiros seguros **inclusive negativos**,
  `dataSaldoInicial` válida) e os dois totais; um item fora do contrato **falha a resposta inteira** com "Tentar
  novamente". Sem `Idempotency-Key`, corpo, `versao` ou id de espaço/usuário.
- **Motivo:** repetir o rigor de D12/D23/D40 e a defesa de `caminhoConta` (id/URL) sem inventar regra; falhar a
  resposta é mais honesto que esconder uma conta ou exibir centavos corrompidos. Totais são lidos do corpo (D58).

### D60 — Primeira carga sem `data`; "Hoje" reconsulta sem `data`; campo recebe o `hoje` do servidor
- **Contexto:** RN-080: o "hoje" é o do fuso do espaço; a data do aparelho pode estar em outro fuso e nunca deve ser
  usada como referência. O web grava a data **pedida** separada da **aplicada** (D167/D171/D174).
- **Escolha:** `carregarSaldos(data)` grava `dataSolicitada` antes do request; a primeira carga passa `null` (query
  sem `data`) e, ao responder, preenche o `CampoData` com o `data` do servidor **somente se o usuário não tocou no
  campo** (ajustado em D65). "Hoje" passa `null` e atualiza o campo; "Ver saldo" passa a data do campo; retry,
  toggle de arquivadas, pull-to-refresh, "Atualizar" e recargas pós-escrita repetem a **data pedida** — `null` em
  "Hoje" continua omitindo `data` (ajustado em D66) — e não sobrescrevem a digitação em andamento.
- **Motivo:** o servidor decide o fuso; a recarga de fundo não pode descartar um "Ver saldo" em voo nem repetir uma
  data antiga; o campo nunca mostra uma data parcial inventada.

### D61 — Erros dos saldos independentes da lista; `errors[data]` no campo
- **Contexto:** o card convive com a lista e as escritas de conta; um 400 de data não pode derrubar a lista nem
  esconder o que o servidor respondeu (ADR-0007/D170 do web).
- **Escolha:** estados próprios (`saldosCarregando`, `erroSaldos`, `erroSaldosCampo`). Erro de leitura limpa os
  números antigos e mostra o problema com "Tentar novamente os saldos" (rótulo próprio para não colidir com o
  "Tentar novamente" da lista). `400 VALOR_INVALIDO` põe `errors[data]` no `CampoData` e o card mostra só o contexto
  genérico (ajustado no D67); `404` e falha de rede usam a mensagem já traduzida; `401` chama `expire`. Campo vazio
  não chama a API e pede a data ou "Hoje".
- **Motivo:** o card é uma leitura independente da lista (a tabela de contas e as ações continuam utilizáveis) e o
  texto por campo é o que o usuário corrige; o prefixo evita anúncio duplicado pelo leitor de tela.

### D62 — Arquivadas sob demanda: toggle próprio e leitura só do que a tela precisa
- **Contexto:** a lista de contas já carrega com `incluirArquivadas=true` (D2) e mostra o bloco Arquivadas; o saldo
  segue a RN-015 (fora da lista e do total por padrão).
- **Escolha:** o toggle "Incluir contas arquivadas no saldo" começa **desligado**, guarda o valor em `useRef` (a
  consulta não muda de identidade quando ele muda) e reconsulta com a última data pedida; ao ligar, a resposta passa
  a trazer a arquivada e o total do servidor a inclui; ao desligar, volta ao padrão. A linha da arquivada continua no
  bloco Arquivadas e só ganha o texto de realizado/previsto quando a resposta a devolve.
- **Motivo:** espelha a RN-015/D153 e a UX do web sem manter duas listas; o bloco separado (já existente) deixa
  claro que a arquivada não entra no total padrão.

### D63 — Evidência, contagens e limites
- **Escolha:** testes novos em `tests/saldos-dominio.test.ts` (2), `tests/financas-saldos-servico.test.ts` (9) e
  `tests/saldos.test.tsx` (11), total **22**; `tests/contas.test.tsx` e `tests/financas.test.tsx` passaram a
  responder `/api/financas/saldos` com um corpo vazio válido no mock (a tela agora consulta ao lado da lista) — a
  única mudança é o roteamento do mock, **nenhuma asserção existente foi alterada ou removida**. Gate `npm run
  verify` full verde em 2026-12-01 — **36 suítes / 419 testes** (397 anteriores + 22), typecheck, lint e export
  Web/iOS/Android. Sem dependência nova; nenhum arquivo do web editado.
- **Limites:** validação estrita faz resposta corrompida virar erro com retry (o `—` fica como defesa do
  formatador); filtros/paginação continuam com F1-T06; dashboard e medição de p95 são F1-T08; ajuste é F1-T07; a
  borda do total com perna arquivada é de produto da F1-T08 (D164 do web); validação em aparelho físico (leitor de
  tela/data/totais) segue com o dono. RA8 ampliado (D64).

### D64 — RA8 passa a incluir o saldo realizado/previsto e os totais
- **Contexto:** a tela de Contas já expunha o saldo inicial (RA8); a F1-T05 acrescenta **realizado e previsto por
  conta** e os **dois totais** do espaço — mais números de dinheiro na mesma tela, inclusive nas arquivadas quando o
  toggle está ligado.
- **Escolha:** registrar a ampliação no M5/SM8/RA8 do `THREAT-MODEL-MOBILE.md`, mantendo a decisão de **risco
  aceito**, a severidade média e a revisão em F2/F1-T10; nenhuma dependência nova, nenhum dado em storage e nenhum
  valor em notificação.
- **Motivo:** o documento deve refletir a exposição real (a captura mostra mais valores) sem transformar a entrega
  numa decisão de plataforma (`expo-screen-capture`/`FLAG_SECURE`/blur seguem com o dono).

## Correções da revisão/auditoria da F1-T05-mobile (rodada 1, 2026-12-01)

> `reviewer`: **aprovado com ressalvas** (4 baixos + observações); `security-auditor`: **sem achado
> bloqueante/alto/médio** (1 baixo). Correções em um commit, sem enfraquecer teste e sem tocar em backend/banco/
> Tarefas/web.

### D65 — Toque no campo da data, inclusive parcial, preservado na primeira resposta
- **Contexto:** a primeira carga preenche o `CampoData` com o `hoje`/`data` do servidor só quando o usuário "não
  digitou". A prova usada era `dataDigitada.current === null`, mas o `CampoData` emite `null` para uma data
  **parcial** (ex.: `15`) — a resposta em voo apagava o que estava sendo digitado.
- **Escolha:** `alterarDataReferencia` marca um ref independente do valor (`dataTocada.current = true`), inclusive
  quando o campo emite `null`; a primeira resposta só preenche o campo se ele **não foi tocado**. A digitação
  continua preservada nas recargas de fundo (`atualizarCampo=false`, como antes).
- **Motivo:** o toque é o fato observável (o valor parcial não carrega informação de "não tocou"); não sobrescrever
  digitação em voo é a regra do D174 do web. Teste: primeira resposta suspensa + `15` digitado + liberar resposta →
  o texto permanece.

### D66 — "Hoje" volta a omitir `data` em toda recarga (virada do dia)
- **Contexto:** após uma leitura, `dataSolicitada` era substituída pela `data` aplicada. Isso fixava o "hoje" da
  primeira consulta nas recargas seguintes: um app aberto às 23:59 podia continuar mostrando/consultando o dia
  anterior às 00:05, sem perguntar o novo hoje ao servidor (RN-080).
- **Escolha:** o ref só recebe a `data` aplicada quando a consulta levou uma **data explícita** (`data !== null`,
  "Ver saldo"); "Hoje"/carga inicial mantêm `dataSolicitada = null`, então retry, toggle, pull-to-refresh,
  "Atualizar" e recargas pós-escrita voltam a omitir `data`. O campo continua recebendo a `data` aplicada nas
  consultas explícitas (rótulo e campo iguais ao que o servidor devolveu).
- **Motivo:** "hoje" é uma **pergunta** ao servidor, não um valor a ser congelado; "Ver saldo" com data digitada é
  um período escolhido e deve ser mantido. Mesmo comportamento do D174 do web. Testes: virada 23:59→00:05 com
  recarga pós-escrita sem `data`; "Ver saldo" mantendo a data aplicada no "Atualizar".

### D67 — `errors[data]` só no campo; card com contexto genérico
- **Contexto:** com 400 `VALOR_INVALIDO`, a mensagem específica aparecia **duas vezes** (card e campo) e o leitor de
  tela anunciava o mesmo texto em dois lugares.
- **Escolha:** quando há `errors[data]`, o card mostra só o contexto ("Não foi possível carregar os saldos.") e a
  frase do servidor fica exclusivamente no `CampoData`; sem erro de campo, o card mantém a mensagem traduzida do
  Problem Details (rede/404/etc.). O retry "Tentar novamente os saldos" continua disponível.
- **Motivo:** corrige a duplicação do D61 sem esconder o motivo; o campo é onde o usuário corrige. Teste ajustado
  (mensagem específica única + card genérico).

### D68 — Saldo por conta escondido enquanto uma nova consulta corre (achado baixo)
- **Contexto:** os totais sumiam durante `saldosCarregando`, mas a linha de cada conta continuava exibindo o
  realizado/previsto da **data anterior** enquanto a nova data/filtro era consultado — número de outro período ao
  lado do rótulo novo.
- **Escolha:** o mapa `saldosPorConta` só é montado quando a leitura terminou (`!saldosCarregando`); durante a
  consulta a linha não mostra o par realizado/previsto (os totais já ficavam ocultos). Nada é inventado/`—` na
  linha — o bloco simplesmente aguarda a resposta.
- **Motivo:** mesma regra dos totais (D61): dado de um período não pode ser lido como se fosse do período novo.
  Teste: com a resposta pendente, o valor por conta da leitura anterior não aparece.

### D69 — Evidência e contagens da rodada
- **Escolha:** 6 testes novos em `tests/saldos.test.tsx` (data parcial preservada, resposta fora de ordem,
  falha depois de leitura boa, valor por conta oculto durante a consulta, recarga após "Hoje" sem `data` na virada
  do dia e "Ver saldo" mantendo a data no "Atualizar"); o teste de `errors[data]` e o de recarga pós-escrita foram
  ajustados à nova regra (D66/D67), sem remover asserções. Gate `npm run verify` full verde — **36 suítes /
  425 testes** (419 + 6), typecheck, lint e export Web/iOS/Android. Nenhum status do threat model mudou (M1/M4
  `Parcial`/`Mitigado`, M5/SM8/RA8 seguem **aceitos**).
- **Motivo:** cada correção tem prova observável; a evidência do threat model só foi atualizada onde o
  comportamento/citção mudou, sem promoção sem prova.

### Pendências registradas na F1-T05-mobile (atualizadas na rodada 1)

- **Validação em aparelho físico (dono):** conferir a digitação da data no card, o atalho "Hoje", o toggle de
  arquivadas, os totais em telas estreitas e o anúncio da região viva/leitor de tela. Os testes cobrem
  comportamento, não o visual.
- **Resposta fora do contrato:** vira erro com "Tentar novamente os saldos" (não `—`); o `—` fica como defesa do
  formatador para valor não seguro/moeda inválida e é coberto em `tests/saldos-dominio.test.ts`.
- **F1-T08:** a borda do total com uma perna de transferência em conta arquivada (`incluirArquivadas=false`) e a
  medição de p95 do endpoint são do dashboard/backend — o card mostra o total literal, sem corrigi-lo no cliente.
- **F1-T06:** filtros/paginação da lista não mudam o contrato de saldos; `data`/`incluirArquivadas` continuam só no
  estado do componente (sem query string), como no web (D176).
- **401 dos providers, cache HTTP, backup do token e chave sem Web Crypto:** seguem com **F1-T10-mobile/3.4/LGPD**,
  como nas telas anteriores; a tela de Contas cobre o próprio 401 também na leitura de saldos.

## F1-T06-mobile (2026-12-01) — consulta paginada, filtros, lote e histórico

> Spec `F1-T06-lista-de-lancamentos` (§8 é o contrato; `-api`/`-web` concluídas). A lista de Lançamentos migra da
> rota legada para `/consulta`, com *pull to refresh*, "Carregar mais", filtros em bottom sheet, seleção com as
> quatro ações em lote e histórico em tela própria. Tarefa de risco (dinheiro/contrato/sessão): decisões abaixo,
> sem espera de aprovação (modo autônomo), com `reviewer`/`security-auditor` e gate full obrigatórios.

### D70 — Escopo e migração para `/consulta`; `listarLancamentos` sai do serviço
- **Contexto:** a tela chamava `GET /api/financas/lancamentos` (array, teto de 1.000 e 422 acima disso). A spec
  §8.1 manda os clientes novos usarem `/consulta`; a rota legada continua na API só para clientes antigos até a
  F1-T10 (D194/D202 do web).
- **Opções:** (a) manter as duas leituras e escolher em tempo de execução; (b) migrar a tela e remover
  `listarLancamentos` do serviço; (c) manter `listarLancamentos` morto como fallback.
- **Escolha:** (b). `lerLancamentos` **permanece** como validador dos itens (a consulta e o histórico reutilizam o
  mesmo rigor, inclusive a falha fechada de `AJUSTE` até a F1-T07-mobile — removida em D94); `consultarLancamentos`,
  `historicoLancamento` e `acoesEmLote` entram no serviço. Nenhum caminho do app chama a rota legada.
- **Motivo:** evita um segundo caminho sem paginação e o 422 de 1.000 itens; a validação de item é compartilhada
  em vez de duplicada. A rota antiga e o teto saem na limpeza/F1-T10, quando o contrato permitir.

### D71 — Query da consulta: só filtros presentes, `limite` explícito e cursor opaco como veio
- **Contexto:** o §8.2 define `de`/`ate` inclusivos, `contaId`/`categoriaId` positivos (raiz inclui filha no
  servidor), `status`/`tipo` do contrato, `texto` NFC/`strip` até 100 e `cursor` opaco válido para os mesmos filtros.
- **Escolha:** `consultarLancamentos(server, token, filtros, { limite?, cursor? })` sempre envia `limite` (padrão
  50, validado em 1..100 antes do `fetch`) e só acrescenta cada filtro quando ele existe; `texto` em branco não
  vira parâmetro, texto > 100 é recusado antes da rede, datas são validadas e `de > ate` falha no cliente; ids
  precisam ser inteiros seguros positivos; `status`/`tipo` passam por allowlist; o cursor precisa ser string não
  vazia e é devolvido **como veio** (só `encodeURIComponent`, que preserva base64url). Nenhum `usuarioId`/
  `espacoId`; nenhum `Idempotency-Key` (GET).
- **Motivo:** espelha a borda e o D193 sem enviar consulta que já nasce 400, sem descartar filtro em silêncio e
  sem alterar o cursor que o servidor emitiu.

### D72 — Leitura estrita do envelope; `temMais`/`proximoCursor` coerentes; AJUSTE continua fechado
- **Contexto:** a consulta/histórico devolvem `{itens, proximoCursor, temMais}`; a tela usa `temMais` para o botão
  e o cursor para a próxima página. Um envelope inconsistente (cursor nulo com `temMais=true`, ou cursor com
  `temMais=false`) travaria ou faria o botão mentir.
- **Escolha:** `lerConsulta`/`lerHistorico` recusam a resposta inteira fora do contrato: `itens` como lista (cada
  item pelo rigor do DTO da F1-T03), `temMais` booleano, cursor nulo **exatamente** quando `temMais=false` e
  obrigatório quando `temMais=true`. Os eventos do histórico exigem `id`/`autorUsuarioId` seguros (autor pode ser
  nulo), `ocorridoEm` ISO-8601, `operacao` não vazia e `antes`/`depois` objeto ou nulos. `AJUSTE` continua
  disparando `LancamentoNaoSuportadoError` na consulta até a F1-T07-mobile.
- **Motivo:** falhar fechado é mais honesto que esconder um item ou exibir um "Carregar mais" sem próxima página;
  o DTO da F1-T03 é reutilizado, sem novo contrato de item.

### D73 — Lista em `FlatList`: página 50, dedupe por id e recarga da primeira página
- **Contexto:** a F1-T03 deixou a lista em `ScrollView` sem virtualização (dívida D45) e a rota legada podia
  devolver 1.000 itens; o keyset não é snapshot (D193).
- **Escolha:** primeira carga sem cursor com `limite=50`; "Carregar mais lançamentos" envia o `proximoCursor` como
  veio, **anexa** os novos itens e deduplica por id (defesa contra repetição/edição entre páginas); o botão
  desaparece em `temMais=false`. Qualquer recarga (pull-to-refresh, filtros aplicados/limpos, pós-escrita e
  pós-lote) carrega a **primeira página sem cursor** e limpa a seleção (as versões foram relidas). O resumo diz
  "N lançamentos carregados" (D197 do web), nunca um total. A lista é uma `FlatList` com header
  (`keyExtractor` por lançamento/`grupoId`), resolvendo a dívida de virtualização; o formulário aberto fica no
  header da lista e o pull-to-refresh continua desabilitado com ele aberto (D43).
- **Motivo:** cumpre RF-03/CA1 sem `COUNT`, limita o que é montado na tela e não deixa a lista voltar à rota sem
  teto. A recarga da primeira página é a operação que o cliente já faz depois de escrever (D189/D193).

### D74 — Filtros em bottom sheet: rascunho em memória, validação local e `errors[]` no campo
- **Contexto:** a spec §9 pede filtros em *bottom sheet*; o texto busca descrição/observação e é dado do usuário
  (W4/D196 do web). `de > ate` é 400 em `ate`; `texto` > 100 é 400 no campo.
- **Escolha:** sheet com período (`CampoData`), conta (as arquivadas carregadas também são filtro — RN-015),
  categoria (caminho; raiz inclui filhas no servidor), status, tipo e texto; "Aplicar filtros" recarrega a primeira
  página e fecha o sheet no sucesso; "Limpar filtros" volta ao estado inicial. A validação local espelha a borda
  (`de`/`ate` válidos, `de > ate` no campo `ate`, texto até 100). Um 400 com `errors[]` mantém o sheet aberto com
  a mensagem no campo **e** mantém o recorte/lista anterior (não aplica um filtro inválido); o servidor continua a
  autoridade. Os filtros vivem só no estado da tela e o texto só em memória — nada em `AsyncStorage`/
  `SecureStore` (teste negativo). Um `CampoData` parcial emite nulo (como no formulário): não vira filtro e o
  campo sinaliza "Data inválida." no blur — a data incompleta nunca é enviada.
- **Motivo:** evita uma consulta que já nasce 400, deixa o erro onde o usuário corrige e não persiste busca/dado
  financeiro. O recorte anterior permanece visível enquanto o sheet está aberto, sem "piscar" uma lista vazia.

### D75 — Seleção em lote: só lançamentos simples, teto 100, natureza única e versão lida
- **Contexto:** o lote é atômico, aceita 1..100 `{id, versao}` e `MUDAR_CATEGORIA` exige a natureza de cada item;
  a transferência é uma unidade em par (D198) e não pode ser editada por lançamento.
- **Escolha:** checkbox só nos lançamentos simples (a linha de transferência não tem, e "Selecionar todos" ignora
  o par); teto de 100 no cliente com aviso ao selecionar o 101º e ao "Selecionar todos" (seleciona os primeiros
  100 e avisa); `MUDAR_CATEGORIA` só habilita com **uma** natureza na seleção e oferece as categorias **ativas**
  daquela natureza (D199 do web); o corpo `itens[{id, versao}]` é montado na ordem da lista a partir dos itens
  carregados (versão atual) e tem o teto reaplicado no domínio/serviço; sem `Idempotency-Key` (D189) — a `versao`
  é a barreira.
- **Motivo:** evita lote que nasce 400/422 e nunca reaplica uma versão velha; a transferência continua sendo
  editada/excluída em par pela rota própria. Os testes cobrem o teto, a exclusão da transferência e o corpo exato.

### D76 — Ações e erros do lote
- **Escolha:** "Marcar pago" usa a data civil de **hoje** do aparelho (`dataHojeApi`, como o web) em `pagoEm`;
  "Marcar pendente"/"Excluir" não enviam `pagoEm`/`categoriaId`; "Mudar categoria" envia só `categoriaId`;
  "Excluir selecionados" pede confirmação e a operação é atômica. Sucesso mostra `afetados`, limpa seleção e
  recarrega a primeira página. `409`/`404` limpam a seleção, saem do modo de seleção, recarregam e explicam;
  `429` mantém a seleção e bloqueia as ações pelo `Retry-After` (o servidor decide a cota por item); `422` de
  `MUDAR_CATEGORIA` mantém a seleção e o sheet aberto com `errors[categoriaId]`; `400`/5xx mantêm a seleção e
  mostram a mensagem; `401` descarta formulário, chave, seleção, lista, filtros, histórico e chama `expire`.
- **Motivo:** cumpre D200 do web sem reaplicar versões velhas; o 429 é o único erro em que tentar de novo com a
  mesma seleção faz sentido. O sucesso só traz `afetados`, então a recarga é obrigatória.

### D77 — Histórico em tela própria, sem rota/deep link
- **Contexto:** a RN-112 pede o histórico de alterações por lançamento/perna; a trilha devolve snapshots
  `antes`/`depois` e nunca IP/UA. A spec §9 pede "histórico em tela própria".
- **Opções:** (a) diálogo (como o web); (b) rota/stack nova com `id` em deep link; (c) tela própria **dentro da
  aba** (header e "Voltar" próprios, como o formulário), sem URL.
- **Escolha:** (c). O botão "Histórico" abre a tela daquele lançamento/perna; a linha consolidada de transferência
  abre a perna `SAIDA` (ou `ENTRADA`, se faltar), agora disponível em `pernaSaidaId`/`pernaEntradaId` do objeto
  consolidado (fixture exata de `transferencias-dominio.test.ts` acrescentada com os dois campos, sem remover
  asserção). A tela mostra operação, `ocorridoEm` no fuso do aparelho, autor (`Você`/`Usuário #id`/`Autor não
  disponível`) e **só** os campos conhecidos com `antes → depois` (`—` para nulo; dinheiro com a moeda do evento;
  conta/categoria como `#id`), com "Carregar mais histórico" pelo cursor. `404` tem mensagem própria ("Este
  lançamento não existe mais...") e retry; `401` chama `expire`; nada em storage. Os snapshots são reduzidos aos
  campos conhecidos **no serviço**: `ip`/`userAgent`/`espacoId` não entram no modelo e nunca são renderizados.
- **Motivo:** não muda navegação/deep link existente (critério de escalonamento) nem coloca id opaco em URL (M3);
  a tela fica independente de rotas e o estado da lista é preservado no "Voltar" (sem recarregar). Os campos
  conhecidos evitam JSON cru e ampliação de PII.

### D78 — Acessibilidade e nomes de controles
- **Escolha:** checkboxes com `accessibilityRole="checkbox"` e estado `checked/disabled`; chips dos filtros com
  `accessibilityLabel` próprio do grupo ("Filtrar por status …", "Filtrar pela conta …", "Filtrar pela categoria
  …") para não colidir com os badges da lista; ações "Selecionar" / "Concluir seleção" / "Cancelar seleção" /
  "Selecionar todos" com rótulos distintos; o botão de confirmar exclusão do lote é "Confirmar exclusão" (o da
  barra é "Excluir selecionados"), evitando dois controles com o mesmo nome acessível; mensagens em região viva.
- **Motivo:** WCAG 2.4.3/3.3.1 e o padrão das telas anteriores; um leitor de tela não deve encontrar dois botões
  com o mesmo nome para ações diferentes.

### D79 — Migração dos testes/fixtures, sem enfraquecer cobertura
- **Contexto:** os testes da F1-T03/T04/F1-T05 mockavam a rota legada em array e o texto do resumo "N lançamentos".
- **Escolha:** os mocks de `lancamentos.test.tsx`/`transferencias.test.tsx`/`financas.test.tsx` passaram a
  responder `/api/financas/lancamentos/consulta` com `{itens, proximoCursor, temMais}` (novo helper `consulta`);
  os testes de `listarLancamentos` viraram `consultarLancamentos` com a **mesma** cobertura de URL/validação/401/
  429; o teste do `422 CONSULTA_MUITO_AMPLA` da rota legada virou um `400 VALOR_INVALIDO` da consulta mantendo as
  assertivas (mensagem do servidor + sem lista + retry); o texto do resumo virou "N lançamentos carregados" (D197)
  nos dois pontos que o asserted. Nenhuma asserção foi removida ou afrouxada; a cobertura subiu de 425 para **478
  testes** (53 novos) em **40 suítes**.
- **Novos testes:** `tests/consulta-lancamentos-dominio.test.ts` (12: normalização/validação de filtros, resumo,
  histórico/autor/campos/valores, seleção/teto/natureza/itens do lote), `tests/financas-consulta-servico.test.ts`
  (14: query/cursor/limites, envelope, histórico sem PII, lote por ação/sem chave/erros), `tests/data.test.ts`
  (+2 de `formatarDataHoraApi`), `tests/lancamentos-consulta.test.tsx` (18: paginação/refresh/virtualização,
  filtros/limpar/`de>ate`/`errors[ate]`, seleção/teto/transferência, as quatro ações com corpo exato, 409/404/
  422/400/429/401 e storage zero) e `tests/lancamentos-historico.test.tsx` (7: antes/depois sem IP/UA, perna da
  transferência, cursor, 404/401, Voltar sem recarregar e storage zero).
- **Motivo:** os testes acompanham o contrato que a tarefa migra; a cobertura de comportamento existente continua
  inteira e ganha os cenários novos.

### D80 — Evidência, limites e pendências
- **Evidência:** `npm run verify` **full verde** em 2026-12-01 — **40 suítes / 478 testes**, typecheck, lint e
  export Web/iOS/Android; nenhum teste existente enfraquecido; sem dependência nova e sem arquivo do web editado.
- **Limites/pendências:** o keyset não é snapshot — editar a `data`/excluir entre páginas pode pular/duplicar e
  por isso toda escrita recarrega a primeira página (D193); a busca é full scan no servidor e vai na query
  (`?texto=`) — o access log do Nginx pode registrá-la (**R21 do web**, dono infraestrutura/F1-T10, sem mudança de
  contrato); `AJUSTE` continua falhando fechado até a **F1-T07-mobile** (removido na F1-T07-mobile, D94); a rota
  legada, o teto de 1.000 e o header
  `Deprecation` saem na **F1-T10**; a validação em aparelho físico (teclado/sheets, leitor de tela, seleção com
  100 itens e hits de toque) segue com o dono; o 429 continua por instância (DD-02) e os gaps de 401 dos
  providers/cache/backup seguem com **F1-T10-mobile/3.4/LGPD**.
- **Motivo:** registrar o que não foi provado evita promoção sem prova e deixa as tarefas donas explícitas.

## Correções da revisão/auditoria da F1-T06-mobile (rodada 1, 2026-12-01)

> `reviewer`: **aprovado com ressalvas** (2 médios + baixos 4–7); `security-auditor`: **sem achado
> bloqueante/alto** (2 baixos de prova). Correções em um commit, sem enfraquecer teste e sem tocar em backend/
> banco/rotas/Tarefas/web.

### D81 — 404 de filtro: descarta conta/categoria, recarrega uma vez e nunca deixa a tela presa
- **Contexto:** um 404 da consulta com `contaId`/`categoriaId` (registro excluído/outro espaço) colocava a tela em
  `erroCarga`, que escondia a `FlatList` (inclusive o card "Filtros aplicados") e desabilitava "Filtros"/"Novo";
  o retry repetia o mesmo 404. O web já descartava o recorte de link (D206/D207) e avisava.
- **Opções:** (a) só trocar a mensagem; (b) manter o 404 e deixar o usuário abrir "Filtros" para limpar; (c)
  descartar o recorte de conta/categoria, recarregar **uma** vez e explicar, mantendo saídas sempre disponíveis.
- **Escolha:** (c). `carregar` ganhou `opcoes { preservarMensagem?, descartarRecorteEm404? }`; no 404 com
  conta/categoria ele zera **os dois** ids, limpa a seleção, chama a recarga uma vez com
  `descartarRecorteEm404: false` e `preservarMensagem: true` (sem laço) e registra em `erro` qual filtro caiu
  ("Não encontramos a conta/categoria do filtro. O recorte foi removido e a lista, recarregada."). O botão
  **"Filtros" do header não depende mais de `erroCarga`** (só de `acoesBloqueadas`/formulário aberto) e, quando há
  filtros aplicados, o `ErrorState` mostra **"Limpar filtros"**. "Novo" continua desabilitado em `erroCarga` (sem
  listas não há formulário completo).
- **Motivo:** o usuário sempre tem uma saída (aplicar outro recorte ou limpar), o 404 de um filtro morto não vira
  um beco sem saída e o retry deixa de repetir o erro. A recarga única evita laço; um segundo 404 (ex.: flag
  desligada) mostra o erro e não descarta mais nada. O descarte dispara em qualquer 404 da carga conjunta (a
  consulta e as listas vão no mesmo `Promise.all` e não há como distinguir a origem) — uma tentativa só.

### D82 — Par de transferência dividido entre páginas: "pode estar na próxima página"; histórico só com o par
- **Contexto:** um par cortado pelo cursor aparecia como `parcial` com o texto "a outra perna não veio na lista…
  avise o suporte"; o histórico abria a perna única. O par é uma unidade (`grupoId`) e a mensagem não apontava a
  ação certa ("Carregar mais").
- **Opções:** (a) buscar a perna por `grupoId` numa rota nova; (b) só mudar o texto; (c) texto correto conforme
  `temMais` + manter as ações de par desabilitadas até o par aparecer.
- **Escolha:** (c). Domínio `avisoTransferenciaParcial(haMaisPaginas)`: com `temMais`, "a outra perna pode estar na
  próxima página. Carregue mais lançamentos para completar o par"; sem `temMais`, "pode estar fora dos filtros
  aplicados. Ajuste os filtros ou recarregue a lista"; **nunca** "suporte". `LinhaTransferencia` recebe
  `haMaisPaginas={temMais}`; editar/excluir continuam desabilitados (par não completo) e o **histórico passa a
  ficar desabilitado enquanto `estado === 'parcial'`** (habilitado no `completa` e no `divergente`, que tem o par
  carregado). Resolver a perna por `grupoId` exigiria **rota nova** — fora do escopo; registrado em D88.
- **Motivo:** a orientação casa com o que o usuário pode fazer na própria tela e o par nunca é tratado como
  lançamento simples. Esconder a linha perderia dado; habilitar o histórico de meia unidade contradizia a RN-021.

### D83 — Data parcial no filtro bloqueia "Aplicar" (prop aditiva no `CampoData`)
- **Contexto:** o `CampoData` emite `null` para uma data parcial e sinaliza "Data inválida." só no `blur`; o
  "Aplicar filtros" fechava/aplicava **sem** o período, transformando uma data incompleta em "sem filtro".
- **Opções:** (a) mudar o default do `CampoData` (afeta o formulário de lançamento); (b) prop aditiva
  `onValidade` chamada pelo campo e bloqueio no sheet; (c) validar no `onAplicar` com o texto do campo (não
  exposto).
- **Escolha:** (b). `CampoData` ganhou `onValidade?: (invalida: boolean) => void` (efeito sobre o texto exibido:
  vazio = válido; qualquer texto que não feche `dd/mm/aaaa` = inválido), **sem mudar o comportamento de quem não
  passa a prop** (o formulário de lançamento continua com a validação `data === null`). O sheet acompanha
  `deIncompleta`/`ateIncompleta`, mostra "Informe a data completa (dd/mm/aaaa) ou deixe o campo em branco." no
  campo e desabilita "Aplicar filtros"; `aplicar()` também retorna cedo (defesa).
- **Motivo:** uma data incompleta nunca vira "sem período" em silêncio, e o campo compartilhado não muda de
  semântica para as outras telas.

### D84 — Alvos de toque ≥44 px nos controles novos
- **Contexto:** `FilterChip` tem `minHeight` 38 e os botões `compact` 40; os chips dos filtros e a barra de seleção
  são controles novos de Finanças (WCAG 2.5.5/2.5.8).
- **Escolha:** `FilterChip` ganhou `minHeight?: number` (padrão **38 preservado** — Tarefas usa); os chips de
  `FiltrosLancamentosSheet`/`CategoriaLoteSheet` passam `tokens.touch` (48). Na barra de seleção e nos botões
  "Filtros"/"Selecionar/Concluir seleção" o `compact` continua, mas com `style={{ minHeight: tokens.touch }}` (o
  padrão global do `compact` não muda). `tokens.touch` é 48, acima dos 44 pedidos.
- **Motivo:** alvos confortáveis só nas telas novas, sem regressão visual em Tarefas. O repositório não tem teste
  de estilo; a cobertura fica com o visual em aparelho (pendência do dono) e a convenção registrada aqui.

### D85 — Teclado no bottom sheet
- **Escolha:** `AppBottomSheet` passou a envolver o overlay em `KeyboardAvoidingView` (`padding` no iOS; Android
  usa o resize da janela), de forma **aditiva**. `ConfirmDialog` usa o mesmo componente, mas não tem campos — sem
  mudança de comportamento. O `ScrollView` já tem `keyboardShouldPersistTaps="handled"`.
- **Motivo:** o teclado não deve cobrir o período/busca do sheet; a mudança é central e não duplica sheets. A
  validação visual em aparelho físico (teclado sobre `CampoData`/`Input`, sheet pequeno) segue com o dono.

### D86 — "Voltar" do Android fecha o histórico
- **Contexto:** o histórico é uma tela própria **dentro da aba** (sem rota); o botão físico do Android sairia da
  aba em vez de voltar à lista.
- **Escolha:** `HistoricoLancamentoScreen` registra `BackHandler.addEventListener('hardwareBackPress', handler)`
  em `useFocusEffect(useCallback(...))`, chama `onVoltar` e devolve `true` (evento consumido); o cleanup remove a
  inscrição. O componente só é montado quando o histórico está ativo, então o efeito de foco cobre exatamente o
  período visível; o "Voltar" do header continua chamando o mesmo `onVoltar`. O teste mocka `useFocusEffect` como
  efeito (não há navegador no Jest) e invoca o handler capturado, provando `true` e a lista de volta.
- **Motivo:** paridade com o botão físico sem criar rota/deep link; o `useFocusEffect` mantém o comportamento
  correto se o histórico passar a ser uma rota no futuro.

### D87 — Evidência e testes da rodada
- **Escolha:** **10 testes novos** (478 → **488** em **40 suítes**), sem remover/afrouxar asserção: 404 de conta,
  404 de categoria e 4xx persistente (com "Limpar filtros" no erro) em `tests/lancamentos-consulta.test.tsx`;
  data parcial bloqueando o "Aplicar" no sheet; par parcial com `temMais` completando ao "Carregar mais" e
  histórico/edição liberados, em `tests/transferencias.test.tsx`; texto do aviso parcial no domínio em
  `tests/transferencias-dominio.test.ts`; 401 no "Carregar mais" da consulta; 401 no "Carregar mais" do
  histórico; retentativa manual do lote após erro de rede (409 com a versão velha, sem reenvio automático); e
  "Voltar" do Android no histórico. A asserção fraca de `tests/lancamentos.test.tsx` virou
  `accessibilityState.disabled === true` no erro e `false` após o retry (D34); o teste de par parcial existente
  passou a checar o texto novo e o histórico desabilitado.
- **Evidência:** `npm run verify` **full verde** em 2026-12-01 — **40 suítes / 488 testes**, typecheck, lint e
  export Web/iOS/Android; sem dependência nova e sem arquivo do web editado.
- **Motivo:** cada achado tem prova observável; a contagem sobe só com comportamento novo.

### D88 — Pendências da rodada
- **Perna por `grupoId`:** um par `parcial` que não se completa nem com "Carregar mais"/filtros continua visível,
  mas sem editar/excluir/histórico (a unidade é o par). Resolver a perna exigiria rota nova (ex.:
  `GET /transferencias/{grupoId}`) — **F1-T04/T10**, fora desta correção.
- **Retentativa do lote:** após erro de rede a seleção é mantida e a retentativa é **manual**; com as versões
  lidas ela vira 409 (nada é reenviado automaticamente) e a tela limpa/recarrega. Não há fila offline.
- **404 de filtro:** o descarte é uma tentativa única e também ocorre se o 404 vier da flag desligada (as listas
  vão no mesmo `Promise.all`); um segundo 404 mostra o erro, sem laço. A rota legada/teto/`Deprecation` seguem
  para a F1-T10; `AJUSTE` continua fechado até a F1-T07-mobile (**removido em D94**); R21 (access log) não muda.
- **Aparelho físico:** teclado sobre os sheets (D85), alvos de toque (D84), leitor de tela, seleção com 100 itens e
  "Voltar" físico (D86) continuam com o dono; os testes cobrem comportamento, não o visual.

## F1-T07-mobile (2026-12-01) — ajuste de saldo no app

### D89 — Rota própria `/financas/ajustes` e leitura estrita da direção
- **Contexto:** a §8 não tem `GET` próprio; o ajuste chega na consulta com `tipo=AJUSTE` e `direcaoAjuste`, e a
  rota individual de lançamento recusa escrita de ajuste com 422 `AJUSTE_EM_ROTA_PROPRIA` (D221).
- **Escolha:** `criarAjuste` (`POST /financas/ajustes` + `Idempotency-Key`), `atualizarAjuste`
  (`PUT /financas/ajustes/{id}` com `versao`) e `excluirAjuste` (`DELETE /financas/ajustes/{id}`), com a mesma
  guarda de id antes do `fetch` (`caminhoFinanceiro`). O `Location` do 201 não é seguido e a resposta de
  criação/edição passa por `lerLancamento` (strict).
- **Direção:** `AJUSTE` exige `direcaoAjuste` `POSITIVO`/`NEGATIVO`, `categoriaId` nulo, `grupoTransferenciaId`
  nulo e `direcaoTransferencia` nula; os tipos comuns e a transferência exigem `direcaoAjuste` nulo. Um ajuste com
  direção nula/fora do contrato recusa a resposta inteira (retry), porque o `CHECK` da V013 garante a direção; o
  web exibe neutro, mas o app mantém a leitura estrita (registrado como limitação em PROGRESS).
- **Motivo:** um único caminho de escrita por recurso (como a transferência, D123/D236), sem provocar o 422
  previsível, e nenhuma linha sem sinal por um campo do contrato.

### D90 — Modo “Ajuste de saldo” no formulário existente, sem rota nova
- **Contexto:** a lista onde o ajuste é exibido/editado/excluído é a aba Lançamentos; o web adicionou um quarto modo
  no formulário (D233).
- **Escolha:** `LancamentoFormulario` ganhou o modo `AJUSTE` (quarto chip de tipo) com direção Entrada/Saída,
  valor (`CampoDinheiro`), data (`CampoData`), conta, descrição, observação e “Já foi pago”. No modo ajuste somem
  categoria e moeda; a edição mantém o tipo travado em `AJUSTE` e a direção lida.
- **Direção:** `Entrada (soma ao saldo)` → `POSITIVO`; `Saída (subtrai do saldo)` → `NEGATIVO`; a dica diz que a
  magnitude é sempre positiva e o sinal é da direção. `pagoEm` continua sem default de pagamento (pendente) — o
  usuário escolhe “Já foi pago” (D238).
- **Motivo:** reaproveita validação, idempotência por sessão do formulário, bloqueio de campos no envio e erros por
  campo já provados; nenhuma rota/tela nova e nenhuma categoria inventada.

### D91 — Exibição com sinal da direção, “Sem categoria”, filtro e histórico
- **Contexto:** o ajuste é neutro em relação a receita/despesa; sem tratamento, a lista usaria o sinal de despesa e
  “—”, e o filtro não alcançaria o tipo.
- **Escolha:** `sinalDoLancamento` dá `+`/`-` por `direcaoAjuste` (nulo = neutro), badge “Ajuste de entrada/saída”
  (tone success/danger), meta “Sem categoria”, `AJUSTE` no chip de tipo do bottom sheet (`tipo=AJUSTE` na consulta)
  e “Direção do ajuste” (`Entrada`/`Saída`) no histórico. Nenhuma soma/valor é recalculado.
- **Motivo:** é o que o web faz (D237) e evita leitura errada do realizado; o filtro e a trilha ficam coerentes com
  a API.

### D92 — Ajuste fora da seleção e das ações em lote
- **Contexto:** a API recusa `MARCAR_PAGO`/`MARCAR_PENDENTE`/`MUDAR_CATEGORIA`/`EXCLUIR` sobre ajuste com 422
  `AJUSTE_EM_ROTA_PROPRIA` (D221); o ajuste tem caminho próprio de edição/exclusão.
- **Escolha:** a linha de ajuste não renderiza checkbox; `alternarSelecao` o ignora; `linhasSelecionaveis`/
  `selecionarTodos` só consideram `RECEITA`/`DESPESA`; `itensDoLote` repete o filtro (defesa em profundidade); a
  nota da barra de seleção cita “ajustes”.
- **Motivo:** um 422 previsível não deve ser alcançável pela interface, e a unidade do ajuste é o próprio id na
  rota `/ajustes` (D235).

### D93 — Idempotência, erros e sessão no padrão das telas
- **Escolha:** a chave é gerada por sessão do formulário (reusa na retentativa do mesmo payload e renova ao
  fechar/abrir ou mudar os dados); 422 `CHAVE_IDEMPOTENCIA_REUTILIZADA` descarta a chave, 422 `MOEDA_INCOMPATIVEL`
  mostra a `message`/campos, 409 (`CONFLITO_CONCORRENCIA`/`CONTA_ARQUIVADA`) e 404 em edição/exclusão encerram a
  edição/confirmação e recarregam a primeira página, 429 inicia a espera pelo `Retry-After` e 401 limpa o estado e
  delega ao `expire`. Nenhum valor/direção vai para `AsyncStorage`/`SecureStore`.
- **Motivo:** mesma barreira e mesmos textos das F1-T03/T04/T06; o servidor continua a autoridade de moeda, status
  e conflito.

### D94 — Remoção da falha fechada de `AJUSTE`
- **Contexto:** a F1-T03 deixou `TIPOS_NAO_SUPORTADOS = ['AJUSTE']` e `LancamentoNaoSuportadoError` (D35/D44) até
  esta tarefa; a API/DB agora garantem o tipo com direção e a tela sabe exibi-lo/editá-lo.
- **Escolha:** o erro tipado e a lista de tipos não suportados foram removidos; `lerLancamentos`/`lerConsulta`
  aceitam `AJUSTE` e o `problemaDe` da tela perdeu o ramo especial. Os testes que exigiam a falha fechada passaram a
  provar a exibição/aceitação, e o tipo inválido do filtro virou `PAGAMENTO_FATURA`.
- **Motivo:** remover uma barreira que só escondia dado válido; nenhuma asserção de contrato/erro foi relaxada.

### D95 — Evidência de testes e gate
- **Escolha:** **34 testes novos** (488 → **522** em **43 suítes**): domínio (direção/sinal/rótulos, lote e
  histórico), serviço (rotas/headers/`Location`/guarda de id/leitura) e tela (lista com sinal e “Sem categoria”,
  ajuste fora da seleção, criação entrada/saída com `pagoEm` nulo/hoje, idempotência, edição pela rota própria com
  `versao`, 409/404 recarregando, exclusão própria com 404, filtro `tipo=AJUSTE`, histórico, 429, 401 e storage
  zero). Fixtures de lançamento ganharam `direcaoAjuste: null`; nenhum teste existente perdeu asserção.
- **Evidência:** `npm run verify` **full verde** em 2026-12-01 — **43 suítes / 522 testes**, typecheck, lint e
  export Web/iOS/Android; sem dependência nova e sem arquivo do web editado.
- **Motivo:** cada comportamento novo tem teste nomeado; a contagem sobe só com comportamento novo.

### D96 — Condição da flag D231/D35 fecha para o app; fase segue aberta
- **Contexto:** a D231 (web) condicionou ligar `app.modulos.financas.habilitado` ao tratamento de
  `AJUSTE`/`direcaoAjuste` nas telas; a F1-T07-web fechou a parte web e a D241 manteve a flag desligada até a
  `-mobile`.
- **Escolha:** a exigência está atendida nas **duas superfícies** — as partes `-mobile` de F1-T04 e F1-T07 tratam
  transferência e ajuste (exibição com sinal, filtro, edição/exclusão pela rota própria e fora do lote). A flag
  continua **`false` em produção** até o fechamento da fase (F1-T08/T09/T10) e nenhum status do threat model é
  promovido sem prova.
- **Motivo:** registrar que a condição mudou sem transformar a conclusão de uma sub-tarefa em liberação de
  produção.

### D97 — Pendências da tarefa
- **Aparelho físico:** direção Entrada/Saída, chips de tipo/direção, leitor de tela, lista com muitos ajustes e
  confirmação de exclusão continuam com o dono; os testes cobrem comportamento, não o visual.
- **`direcaoAjuste` nulo:** é resposta fora do contrato no app (retry), enquanto o web exibe neutro; a API/DB
  garantem a direção e a decisão está registrada em D89.
- **F1-T10:** rota legada/teto/`Deprecation`, 429 por instância (DD-02), 401 dos providers, cache HTTP, backup do
  token e chave sem Web Crypto seguem com F1-T10-mobile/3.4/LGPD.

## Correções da revisão/auditoria da F1-T07-mobile (rodada 1, 2026-12-01)

### D98 — Texto de contrato da consulta e provas de rota/pagamento da edição
- **Contexto:** o `reviewer` achou (baixo) o comentário de `lerConsulta` dizendo que `AJUSTE` continuava em falha
  fechada; o teste de exclusão aceitava qualquer `DELETE` (uma regressão para `/lancamentos/{id}` passaria) e a
  edição de ajuste pago não provava a preservação/limpeza de `pagoEm`.
- **Escolha:** o comentário passa a dizer que `TRANSFERENCIA` (F1-T04) e `AJUSTE` (F1-T07) são aceitos; o mock de
  exclusão captura a URL e exige `/api/financas/ajustes/{id}` **sem** `/lancamentos/` (a rota individual responde
  422 `AJUSTE_EM_ROTA_PROPRIA`); novos cenários editam um ajuste com `pagoEm` preenchido (preserva a data no `PUT`)
  e desmarcam “Já foi pago” (`pagoEm: null`), ambos com a `versao` lida.
- **Motivo:** provar o caminho único de escrita e o status que o usuário vê, em vez de confiar no mock.

### D99 — `corpoDoAjuste()` valida e reduz o corpo antes do `fetch`
- **Contexto:** o `security-auditor` apontou (baixo) que `criarAjuste`/`atualizarAjuste` enviavam o objeto da tela
  sem a defesa em profundidade que o lote já tinha (`corpoDoLote`).
- **Escolha:** `corpoDoAjuste(dados, exigirVersao)` valida `direcao` (`POSITIVO`/`NEGATIVO`), `valorCentavos`
  (>0 e teto), `data` civil, `contaId` positivo, `pagoEm` nulo/data civil, `descricao`/`observacao` com os mesmos
  limites/defesa de texto do lançamento e, no `PUT`, `versao` inteira segura (0+). Devolve **só** os campos do
  contrato (sem `moeda`, categoria, tipo ou ids de espaço/usuário), então campo a mais não vira corpo de escrita;
  a recusa acontece antes do `fetch` com mensagem genérica.
- **Motivo:** consiste com `corpoDoLote` e não confia só no formulário (defesa em profundidade); o servidor continua
  sendo a autoridade.

### D100 — RA8/SM8 incluem ajustes, sem mudar decisão ou severidade
- **Contexto:** o threat model já listava ajustes em M5/§1, mas as linhas SM8/RA8 ainda falavam só de lançamentos e
  transferências.
- **Escolha:** SM8 e RA8 passam a citar **valor/descrição/direção de ajustes** na lista e no formulário e a
  ampliação da F1-T07-mobile; a decisão (**aceito**) e a severidade (**média**) continuam as mesmas, sem dependência
  nova.
- **Motivo:** manter a evidência de screenshot/app switcher coerente entre M5, SM8 e RA8.

### D101 — Evidência da rodada
- **Escolha:** **5 testes novos** (522 → **527**), sem remover/afrouxar asserção: 3 de serviço (corpo inválido no
  `POST`/`PUT`, `versao` inválida e corpo reduzido sem campos a mais) e 2 da tela (URL do `DELETE` na rota própria;
  edição preservando/limpando `pagoEm`).
- **Evidência:** `npm run verify` **full verde** em 2026-12-01 — **43 suítes / 527 testes**, typecheck, lint e
  export Web/iOS/Android; sem dependência nova e sem arquivo do web editado.
- **Motivo:** cada achado tem prova observável; a contagem sobe só com comportamento novo.

## F1-T08-mobile (2026-12-01) — resumo/dashboard na aba Resumo

### D102 — A aba Resumo deixa de ser placeholder; mesma rota e mesma aba
- **Contexto:** `app/(main)/financas/resumo.tsx` era `FinancasPlaceholder` e a F1-T08 é a tarefa que preenche a tela.
  Trocar a aba inicial, criar sexta aba ou rota nova mudaria a navegação existente (ADR-0003).
- **Opções:** (a) dashboard em rota oculta + atalho no Planejar; (b) preencher a aba **Resumo** já existente;
  (c) mudar `/financas` para abrir Contas.
- **Escolha:** (b). `resumo.tsx` passa a renderizar `ResumoScreen`; o `_layout` continua com as cinco abas
  (`Resumo` como `initialRouteName`), Contas/Categorias seguem rotas ocultas e `/financas` continua abrindo Resumo.
- **Motivo:** é a tela que a RF-060/RF-060.1 descreve e o lugar que o usuário já encontra; não muda o destino do
  seletor de módulo nem cria deep link. A entrada do módulo em `contas` (D27/D257 do web) não se aplica ao app, que
  já abre em Resumo desde a casca.

### D103 — `resumo()` sem parâmetros e leitura estrita do §8 (fora do contrato → erro com retry)
- **Contexto:** a rota não aceita query/corpo e devolve números agregados prontos; uma resposta truncada ou com tipo
  errado deixaria a tela sem saída (meia página com valor inventado).
- **Escolha:** `lerResumo` valida `hoje`/`mesInicio`/`mesFim` (calendário real, sem `Date`), `moeda` ISO de 2 casas,
  os seis `*Centavos` como inteiros seguros — negativos aceitos em `saldoTotal`, `saldoArquivadas`,
  `saldoPrevistoFimMes` e `resultadoMes`; ≥ 0 em `receitasMes`/`despesasMes` —, `despesasPorCategoria` (id positivo,
  nome, `cor` `#RRGGBB`/nula, `centavos` ≥ 0) e `proximasContas` (id positivo, `RECEITA`/`DESPESA`, valor > 0 até o
  teto, moeda ISO, data civil, `contaId`/`categoriaId` positivos ou nulos/omitidos), com os tetos 10/1.000. Os
  opcionais `null`/omitidos são normalizados para `null`.
- **Motivo:** é o mesmo rigor de `lerSaldos`/`categoriaValida` e a defesa A4/D260-D262 do web; o erro genérico com
  "Tentar novamente" é melhor que exibir um número inventado. Diferença consciente: o web aceita cor fora do
  `#RRGGBB` e cai no neutro, o app trata como **resposta fora do contrato** (erro com retry) para nunca renderizar
  meia página — a cor crua também nunca é aplicada como estilo (`corDoResumo`).

### D104 — Nenhum cálculo: ativas e previstas no card, arquivadas em bloco separado, resultado literal
- **Contexto:** ADR-0003/RN-001/RN-015 e a D243 do web: o dashboard exibe os blocos como vieram e **não** soma
  ativas + arquivadas; o `resultadoMesCentavos` pode ser negativo e não é recalculado.
- **Escolha:** card "Quanto você tem hoje" com `saldoTotalCentavos` e `saldoPrevistoFimMesCentavos` (realizado de
  hoje, só ativas) e, **separado por divisor**, `saldoArquivadasCentavos` com a frase "bloco separado, fora do
  total" e a nota da RN-015; "Receitas e despesas do mês" mostra `receitasMesCentavos`, `despesasMesCentavos` e
  `resultadoMesCentavos` literais (negativo em `danger`, zero neutro); despesas por categoria raiz na ordem do
  servidor com a cor validada; próximas contas com data, tipo, descrição, conta, categoria e valor com o sinal de
  **exibição** do tipo (RN-012), na ordem do servidor.
- **Motivo:** a prova em teste usa fixture incoerente (totais que não fecham e resultado diferente de receitas −
  despesas) e continua exibindo o que veio; qualquer soma no cliente apareceria como número novo na tela.

### D105 — Links abrem a aba Lançamentos **sem filtro**; filtro por item fica como pendência
- **Contexto:** o web linka para a lista filtrada (`de`/`ate`/`tipo`/`categoriaId` e dia/tipo/conta/categoria). No
  app, `LancamentosScreen` não lê `useLocalSearchParams`/query — os filtros vivem no estado da tela e o texto de
  busca nunca vai para URL (F1-T06).
- **Opções:** (a) inventar deep link/params e alterar a tela de Lançamentos nesta tarefa; (b) navegar para
  `/financas/lancamentos` sem filtro e registrar a pendência; (c) não oferecer link.
- **Escolha:** (b). O mês e cada categoria têm um link acessível que chama `router.push('/financas/lancamentos')`;
  as próximas contas são **apenas exibidas** (sem navegação). A tela informa que os links abrem a lista completa e a
  pendência está registrada no `PROGRESS.md`/PR para uma tarefa que possa aceitar filtros na aba Lançamentos.
- **Motivo:** o escopo proíbe mudar a navegação existente e o texto de busca/filtros não pode virar URL sem decisão;
  prometer filtro inexistente seria placeholder silencioso.

### D106 — Estados, 401, acessibilidade e storage zero
- **Escolha:** carga com `LoadingSkeleton` ("Carregando resumo…"), erro com `ErrorState` + "Tentar novamente",
  401 chama `expire` (mesmo fluxo das telas anteriores) e nenhuma escrita/dado em `AsyncStorage`/`SecureStore`.
  "Atualizar" e pull-to-refresh usam uma geração (`geracao`) que descarta resposta antiga/fora de ordem; troca de
  sessão zera o resumo. Valores com `fontVariant: ['tabular-nums']`, região viva (`accessibilityLiveRegion`) no
  bloco de números, erro com `role=alert`, links com `accessibilityRole="link"` + nome acessível próprio e alvos de
  44 px (links) / 48 px (`tokens.touch` no "Atualizar").
- **Motivo:** mesmos padrões de Contas/Saldos (D65–D69), com a prova de descarte por geração e do 401 na carga.

### D107 — Testes existentes da aba foram atualizados, não enfraquecidos
- **Contexto:** `tests/financas.test.tsx` esperava "Resumo chega em breve" (placeholder) e o botão "Voltar para
  Tarefas", que existia só na casca.
- **Escolha:** as esperas passam a ser o texto estável do dashboard ("Quanto você tem hoje"); o `mockFetch` responde
  `/api/financas/resumo` com corpo vazio válido; o caso de voltar para Tarefas usa o **seletor de módulo** (presente
  em todas as telas reais) no lugar do botão do placeholder; a asserção do RC-06 vira "a única chamada financeira ao
  abrir é `/api/financas/resumo`, sem query". As asserções de cinco abas, preferência local e deep links com a flag
  desligada continuam.
- **Motivo:** a mudança de tela torna o texto antigo inválido; nenhuma verificação de navegação/flag foi removida e a
  nova asserção cobre mais (rota exata consumida).

### D108 — Threat model: evidência sem promoção de status
- **Escolha:** `THREAT-MODEL-MOBILE.md` registra a leitura pura do resumo (401 na carga → `expire`, storage zero,
  request sem `espacoId`/`usuarioId`/parâmetros) e amplia **M5/SM8/RA8** aos saldos do mês, arquivadas, previsto,
  resultado, categorias e próximas contas (valor/descrição/conta/categoria), **sem** mudar decisão (aceito) ou
  severidade (média); M1/M2/M3 recebem a nova tela na evidência e M4 continua `Mitigado` (a rota é somente leitura).
- **Motivo:** a tela exibe mais dinheiro na captura de tela; nenhum controle novo (screenshot, cache HTTP) foi
  implementado, então não há prova para promover nada.

### D109 — Evidência e pendências
- **Evidência:** `npm run verify` **full verde** em 2026-12-01 — **46 suítes / 554 testes** (527 da F1-T07 + 27
  novos: 9 de serviço, 5 de domínio, 13 da tela), typecheck, lint e export Web/iOS/Android. Nenhum teste existente
  removido/desativado; sem dependência nova, sem arquivo do web editado e sem mudança em `package.json`/`app.json`.
- **Pendências:** filtros por categoria/mês/dia/tipo nos links (D105); validação visual/leitor de tela em aparelho
  físico; p95/consulta única/`REPEATABLE READ` e teto `2^53-1` seguem com a F1-T10/owner; cache HTTP, 401 dos
  providers, backup do token e chave sem Web Crypto seguem com F1-T10-mobile/3.4/LGPD. A flag
  `app.modulos.financas.habilitado` continua desligada em produção até o fechamento da fase (F1-T09/T10).
- **Motivo:** a entrega tem prova observável e o que não foi feito está explícito.

## F1-T08-mobile — rodada 1 de revisão/auditoria (2026-12-01)

### D110 — Texto do servidor no resumo passa pelo endurecimento da borda
- **Contexto:** `lerResumo` só conferia o tipo de `nome`/`descricao`/`contaNome`/`categoriaNome`; um texto vindo
  de resposta corrompida poderia trazer controle/invisível/bidi ou `<`/`>` para a tela (spoofing/HTML), ainda que
  o React Native não interprete HTML.
- **Escolha:** os quatro campos passam pela regra já usada nas contas/categorias/lançamentos: `nome` de
  categoria/conta com `nomeTextoValido(…, 80)` (não vazio, até 80, conteúdo real, sem C0/C1, invisíveis/bidi ou
  `<`/`>`) e `descricao` com `descricaoLancamentoValida` (mesma defesa, limite 200). Nomes opcionais continuam
  aceitando `null`/omitido; um texto inválido recusa a **resposta inteira** (erro com retry, política do D103).
- **Motivo:** a autoridade continua sendo o servidor, mas o cliente não renderiza um texto fora da regra da borda —
  é o mesmo endurecimento das outras telas (D19/D24 da F1-T02), agora aplicado ao resumo. Testes com `U+202E`,
  controle, `<b>` e acima de 80/200.

### D111 — `moeda` do item de `proximasContas` precisa ser a do envelope
- **Contexto:** o §8.2 diz que há uma moeda por espaço e que o item repete a moeda; o validador aceitava qualquer
  ISO de 2 casas e a tela formataria um item em outra moeda no meio do resumo.
- **Opções:** (a) aceitar e formatar cada item com a própria moeda; (b) exigir `item.moeda === resumo.moeda` e
  recusar a resposta inteira; (c) formatar sempre com a moeda do envelope.
- **Escolha:** (b). `proximaContaValida(item, moeda)` exige igualdade com a moeda já validada do envelope; um item
  em `USD` num envelope `BRL` é resposta fora do contrato (erro com retry). Nenhuma reescrita/conversão no cliente.
- **Motivo:** preserva a RN-005/F4-T03 (uma moeda por espaço) e evita misturar moedas silenciosamente; (a) esconderia
  um dado incoerente e (c) exibiria o valor errado sem avisar. Teste com `USD` no envelope `BRL`.

### D112 — Teto de 1.000 de `despesasPorCategoria` é defensivo e fica fora do §8
- **Contexto:** o contrato não impõe teto à lista de categorias; o web usa 1.000 como limite defensivo (D262) para
  uma resposta truncada não virar tela infinita.
- **Escolha:** o app mantém `MAX_DESPESAS_POR_CATEGORIA = 1000` como teto **fora do §8**, documentado no serviço e
  provado no teste (1.000 aceito, 1.001 recusado); `MAX_PROXIMAS_CONTAS = 10` continua sendo o teto do contrato
  (RF-060.8).
- **Motivo:** espelha o web e protege a renderização sem inventar requisito novo; o volume real (categorias raiz do
  espaço) é muito menor.

### D113 — Rodada 1: rótulo do link, recarga com dashboard visível e provas
- **Escolha:** o link do mês passa a **"Ver todos os lançamentos"** (nome acessível "Ver todos os lançamentos na aba
  Lançamentos"), porque a navegação não aplica filtro (D105); "Atualizar"/pull mantêm o **último resumo válido** na
  tela (`exibido = dados`) e o skeleton só aparece sem dados, com a geração descartando a resposta antiga e o erro
  limpando os valores. Provas novas: `R$ 300,00` (receitas) e `R$ 120,00` (despesas) na fixture, ordem e valores de
  `despesasPorCategoria` (`Moradia R$ 100,00` antes de `Alimentação R$ 50,00`, sem `sort`), recarga mantendo os
  valores antigos até a resposta e as respostas inválidas de texto/moeda.
- **Evidência:** `npm run verify` **full verde** em 2026-12-01 — **46 suítes / 558 testes** (554 da entrega + 4
  novos: 2 de serviço e 2 da tela), typecheck, lint e export Web/iOS/Android; nenhum teste enfraquecido, sem
  dependência nova e sem arquivo do web editado.
- **Motivo:** o rótulo deixa de prometer filtro; o dashboard não some numa recarga; os campos/ordem têm prova
  explícita e o endurecimento de texto/moeda é observável.

## F1-T09-mobile (2026-12-01) — lançamento rápido na aba "+"

### D114 — A aba "+" vira o lançamento rápido, com tela compacta própria na mesma aba
- **Contexto:** `app/(main)/financas/novoLancamento.tsx` era `FinancasPlaceholder` e a F1-T09 é a tarefa que a
  preenche. Modal, rota nova ou sexta aba mudariam a navegação do ADR-0003; reusar o `LancamentoFormulario` completo
  traria 10+ campos e não entregaria a meta de ≤ 15 s.
- **Opções:** (a) modal/floating action com formulário duplicado; (b) tela compacta na aba "+" já existente;
  (c) preparar o formulário completo da aba Lançamentos (forma do web).
- **Escolha:** (b). `novoLancamento.tsx` passa a renderizar `LancamentoRapidoScreen`; as cinco abas, a ordem, o
  ícone "＋" e o destino do seletor de módulo continuam iguais; nenhuma rota/deep link novo.
- **Motivo:** o app não tem teclado físico global (`Alt+N` do web) e a aba "+" já é a descoberta do fluxo. A tela
  compacta tem tipo (só Receita/Despesa), descrição com foco, valor (`CampoDinheiro`), data (`CampoData`), conta,
  categoria e "Já foi pago" — o caminho diário é descrição → valor → salvar.

### D115 — Defaults e memória: despesa, hoje, pendente; ids só em memória, por usuário
- **Contexto:** a spec §4/§12 e as D264/D269 do web pedem despesa, data de hoje, `pagoEm` nulo, conta/categoria da
  última criação simples (só ativas e da natureza) e fallback para a única conta ativa; nada financeiro em storage.
- **Escolha:** `dataHojeApi()` (calendário do aparelho) é a mesma fonte do formulário completo — o servidor não
  expõe "hoje" fora de saldos/resumo e o rápido não faz chamada extra; alinhar ao fuso do espaço fica com a
  F1-T10/owner (pendência já registrada na entrega web). `src/domain/financas/lancamento-rapido.ts` mantém
  `{contaId, categorias: {DESPESA, RECEITA}}` **em memória do processo**, vinculada ao `usuarioId` da sessão:
  - conta lembrada só vale se ainda estiver **ativa**; sem ela, a **única** conta ativa vira o padrão; senão vazio;
  - categoria lembrada só vale se existir, estiver ativa e for da natureza do tipo; não há fallback de categoria;
  - só uma criação **simples bem-sucedida** atualiza a memória; ids inválidos não apagam o padrão;
  - trocar a natureza limpa a categoria incompatível e **reaplica a lembrada da nova natureza** (D269 do web);
  - 401/logout/troca de usuário limpam a memória (`limparMemoriaLancamentoRapido`/`iniciarMemoria...`); desde a
    rodada 1 também o `AuthProvider.clear`/`expire` chamam a limpeza (D121).
- **Motivo:** nenhum valor/descrição/moeda vai para `AsyncStorage`/`SecureStore`/URL/log (W4), o padrão é sempre
  revalidado contra a lista do servidor e a conta arquivada nunca é oferecida — o teste de domínio cobre cada caso.

### D116 — Escrita reusa o contrato da F1-T03: `Idempotency-Key`, trava de duplo envio e 401/W4
- **Escolha:** `criarLancamento` com `Idempotency-Key` por **sessão do formulário** (`chaveDoEnvio` reusa a chave
  na retentativa do mesmo payload, renova após sucesso/alteração/422 `CHAVE_IDEMPOTENCIA_REUTILIZADA`), trava
  síncrona (`enviando`) contra dois toques no mesmo frame, campos bloqueados enquanto salva e/ou em espera. Corpo
  exatamente `tipo`, `descricao` (trim), `valorCentavos`, `data`, `pagoEm`, `contaId`, `categoriaId` e
  `observacao: null` — sem `moeda`, `versao`, `pago` nem ids de espaço/usuário. Erros pela `problemaDe`:
  `errors[]` por campo, 409/404/413/422/429 (`Retry-After` com contagem) e 401 encerra a sessão, descarta
  formulário/chave/memória e não deixa dado em memória. Validação local reusa `descricaoLancamentoValida`,
  `valorLancamentoValido`, `dataApiValida`, `pagoEmValido`, `contasParaLancamento`/`categoriasParaLancamento`.
- **Motivo:** nenhuma regra de dinheiro/datas é duplicada; o rápido é o mesmo `POST` da F1-T03 (RN-100) e a
  idempotência impede lançamento duplicado em retry (M4/W12).

### D117 — "Usar formulário completo": intenção de UI em memória e rascunho preservado na aba "+"
- **Contexto:** o rápido só oferece Receita/Despesa; transferência e ajuste vivem no formulário da aba Lançamentos.
  Não há canal seguro para levar descrição/valor entre abas sem storage/URL/global financeiro (W4), e a orientação
  da sub-tarefa é registrar a limitação quando esse canal não existir.
- **Opções:** (a) mandar o rascunho por storage/URL/estado global; (b) só navegar para a lista; (c) navegar e pedir
  ao foco da lista que abra a criação em branco, sem transferir nada.
- **Escolha:** (c). `solicitarFormularioCompleto()` grava **um booleano de intenção** em memória; a aba Lançamentos
  consome no foco e, após a carga, abre a criação simples em branco (despesa) se não houver formulário/edição/
  histórico aberto. Nenhum valor, descrição, conta ou categoria vai junto. O rascunho digitado no "+" continua na
  aba **enquanto ela está montada** (trocar de módulo com `router.replace('/home')` ou fechar o app descarta) e não é
  copiado nem transmitido; a própria tela explica isso. A rodada 1 ligou o pedido ao usuário e o `AuthProvider`
  passou a limpar a memória no logout/expire (D121).
- **Motivo:** cumpre "leva ao formulário completo" sem violar W4 nem mudar deep links; se a lista já tem um
  formulário/edição aberto, o pedido não substitui o rascunho existente (defesa contra perda de digitação).

### D118 — Lista e Resumo revalidam no foco por uma revisão em memória (sem cache)
- **Contexto:** o rápido cria em outra aba; `LancamentosScreen`/`ResumoScreen` carregam uma vez e não tinham gatilho
  de foco. A sub-tarefa pede que a lista/resumo reflitam a criação quando o usuário voltar, sem criar cache.
- **Escolha:** `src/domain/financas/revalidacao.ts` mantém um contador de revisão de processo; o rápido marca
  `marcarFinancasAlteradas()` só no sucesso. As duas telas usam `useFocusEffect` e recarregam **somente** quando a
  revisão mudou desde o último foco — sem escrita, o foco não dispara requisição; os dados continuam vindo do
  servidor (nenhum cache financeiro). O efeito usa refs para `carregar`/filtros e não muda a identidade a cada render.
- **Motivo:** é o mesmo padrão de recarga pós-escrita das outras abas, agora disparado pelo foco; testes provam a
  recarga com revisão e a **ausência** de requisição sem escrita.

### D119 — Evidência, testes e pendências
- **Evidência:** `npm run verify` **full verde** em 2026-12-01 — **48 suítes / 582 testes** (558 da F1-T08 +
  24 novos: 6 de domínio, 14 da tela, 2 de Lançamentos, 1 do Resumo e 1 da aba "+"), typecheck, lint e export
  Web/iOS/Android. Nenhum teste existente foi enfraquecido: os mocks de `expo-router` das telas que agora usam foco
  passaram a fornecer `useFocusEffect` (sem remover asserções) e `tests/financas.test.tsx` ganhou o caso da aba "+".
- **Pendências:** validação visual/leitor de tela em aparelho físico (foco, teclado sobre o formulário, anúncio das
  mensagens, alvos de toque); data do rápido continua o `hoje` do aparelho (decisão da F1-T10/owner, como no web);
  o rascunho do "+" não é transferido para o formulário completo (D117); 429 por instância (DD-02), 401 dos
  providers, cache HTTP, backup do token e chave sem Web Crypto seguem com F1-T10-mobile/3.4/LGPD. A flag
  `app.modulos.financas.habilitado` continua desligada em produção até o fechamento da fase (F1-T10).
- **Motivo:** a entrega tem prova observável, o que não foi feito está explícito e nenhum status do threat model foi
  promovido sem controle novo.

## F1-T09-mobile — rodada 1 de revisão/auditoria (2026-12-02)

### D120 — A aba "+" revalida contas/categorias no foco, preservando rascunho e seleção
- **Contexto (médio do reviewer):** a tela carregava contas/categorias só na montagem. Quem abria o módulo, criava a
  primeira conta em Planejar › Contas e voltava ao "+" continuava com as listas vazias e não conseguia salvar.
- **Opções:** (a) botão "Atualizar contas e categorias" quando as listas estão vazias; (b) recarga no foco com
  preservação de estado.
- **Escolha:** (b). `LancamentoRapidoScreen` usa `useFocusEffect` + `revalidarNoFoco` (reusa `geracao`/`montado`): o
  primeiro foco é ignorado (coincide com a carga inicial) e os seguintes releem as duas listas **sem resetar o
  formulário**. Descrição/valor/data/pendente ficam como estão; `contaId`/`categoriaId` continuam selecionados se o
  id ainda existir, estiver ativo e (na categoria) for da natureza atual; só então cai nos padrões
  (`contaPadraoLancamentoRapido`/`categoriaPadraoLancamentoRapido`). A recarga mostra "Atualizando contas e
  categorias…" em região viva, mantém o formulário montado e, em falha com dados já na tela, mostra o erro sem
  esconder o rascunho; 401 limpa a memória e encerra a sessão.
- **Motivo:** resolve o fluxo real (a tela pode ter sido montada antes de a conta existir) sem transformar a recarga
  em perda de digitação; o teste simula a conta aparecendo "em outra tela" e prova que "Almoço"/"R$ 42,90" continuam
  e a seleção lembrada é reaplicada.
- **Pendência do dono/F1-T10:** `ContasScreen`/saldos ainda não revalidam no foco (só a lista e o Resumo têm a
  revisão em memória); ligar o mesmo padrão lá é decisão de escopo da F1-T10.

### D121 — Memória do rápido ligada à sessão: `AuthProvider` limpa, pedido é por usuário
- **Contexto (baixo de segurança):** a memória era vinculada ao `usuarioId` na tela, mas `AuthProvider.clear`/`expire`
  não a limpavam; o pedido de "Usar formulário completo" era um booleano global e podia vazar de A para B.
- **Escolha:** `expire` e `clear` chamam `limparMemoriaLancamentoRapido()` (import aditivo; logout/deleteAccount usam
  `clear`). O pedido de formulário passa a guardar `{ usuarioId }`: `solicitarFormularioCompleto(usuarioId)` e
  `consumirSolicitacaoFormularioCompleto(usuarioId)` só devolvem `true` para o mesmo usuário e o pedido é consumido
  uma vez; `iniciarMemoriaLancamentoRapido(outroUsuário)` descarta o pedido alheio.
- **Motivo:** o W4/D115 fala em limpar no 401/logout, e um pedido de UI não pode abrir o formulário de outra pessoa.
  Testes: domínio com troca de usuário + `tests/lancamento-rapido.test.tsx` com uma sonda do `AuthProvider`
  (`expire` e `clear` limpam conta/categoria e o pedido).

### D122 — `corpoDoLancamento` (allowlist) e nomes de conta/categoria endurecidos
- **Contexto (baixo de segurança):** `criarLancamento`/`atualizarLancamento` serializavam o objeto recebido; um campo
  a mais (`moeda`, `pago`, `versao` no POST) chegaria ao `fetch`. `contaValida`/`categoriaValida` só conferiam
  `typeof nome === 'string'`.
- **Escolha:** `corpoDoLancamento(dados, exigirVersao)` (molde de `corpoDoAjuste`) valida tipo RECEITA/DESPESA,
  descrição/observação na regra da borda, centavos positivos até o teto, data civil, `pagoEm` nulo/data, conta e
  categoria positivas e, no PUT, `versao` inteira segura; devolve **só** os campos do contrato (observação vazia vira
  `null`), recusando o resto antes do `fetch`. `criarLancamento` e `atualizarLancamento` passam a usar a função (o
  `POST` do rápido não afrouxou: o teste de corpo exato continua igual). Os nomes lidos do servidor passam por
  `nomeContaValido` (80) e `nomeCategoriaValido` (60), recusando vazio/controle/bidi/`U+202E`/`<`/`>`.
- **Motivo:** o cliente não envia campo fora do contrato nem renderiza nome fora da regra da borda; testes de corpo
  com `moeda`/`pago`/`versao` descartados, 18 dados inválidos antes do `fetch` e `U+202E`/nome longo em contas e
  categorias.

### D123 — Refoco real na descrição, feedback acessível e lacunas de teste
- **Escolha:** o `focus()` da descrição só roda depois que `salvando` vira `false` (antes o campo ainda estava
  `editable={false}`); além do `focus()`, o `Input` é remontado com `autoFocus` e uma chave de versão, garantindo o
  refoco nativo no render seguinte. O teste captura o campo antes/depois do envio e prova que é **outro** campo,
  editável e com `autoFocus` (o renderizador de teste não expõe o foco nativo; o `autoFocus` é o pedido real ao RN).
  O feedback "Lançamento criado." passa a ter `accessibilityRole="alert"` + região viva, como os erros.
- **Lacunas fechadas:** `pagoEm` do "Já foi pago" no corpo (`dataHojeApi()`), 422 `CHAVE_IDEMPOTENCIA_REUTILIZADA`
  renovando a chave e mantendo o formulário, revisão (`marcarFinancasAlteradas`) afirmada no sucesso (sem chamada
  manual), guarda do D117 com formulário aberto/seleção em voo, fixture com categoria arquivada presente provando o
  descarte do padrão, e deep link `/financas/novoLancamento` com a flag desligada.
- **Motivo:** cada achado tem prova observável e nenhum teste existente foi enfraquecido.

### D124 — Evidência da rodada 1 e pendências
- **Evidência:** `npm run verify` **full verde** em 2026-12-02 — **48 suítes / 590 testes** (582 da entrega + 8:
  4 na tela do rápido, 1 em Lançamentos, 1 em Finanças, 2 no serviço de lançamentos; os casos de nome entraram nas
  suítes existentes de contas/categorias), typecheck, lint e export Web/iOS/Android. Nenhuma dependência nova e
  nenhum arquivo do `organiza-ai-web` editado; o threat model não promoveu status.
- **Pendências:** revalidar **Contas/saldos** no foco fica com o dono/F1-T10 (D120); remover
  `src/features/financas/FinancasPlaceholder.tsx` na F1-T10 (está sem imports, com comentário de legado — a remoção
  física não é permitida no ambiente do executor); o rascunho do "+" não sobrevive à troca de módulo/fechar o app
  (D117); validação em aparelho físico e os itens de F1-T10/3.4/LGPD continuam abertos.
- **Motivo:** a correção tem prova observável e o que continua pendente está explícito.

## F1-T10-mobile — E2E de tela, roteiro de aparelho e checklist de release (2026-12-02)

### D125 — E2E de tela com a árvore real de `app/` e `fetch` no envelope, sem dependência nova
- **Contexto:** a Fase 1 provou cada tela isoladamente, mas não havia um teste que percorresse o MVP no app pelas
  rotas/abas reais. A spec `F1-T10` §5 deixa o app para a parte `-mobile`; Detox/Playwright exigiriam dependência e
  build nativo, o que é critério de escalonamento.
- **Opções:** (a) Jest + Testing Library com `renderRouter('./app')` (árvore real) e `fetch` mockado no envelope;
  (b) Detox/E2E nativo; (c) só o roteiro manual.
- **Escolha:** (a). `tests/financas-mvp-e2e.test.tsx` monta os layouts, tabs e telas **de verdade** a partir de
  `./app` (sem recriar o mapa de rotas) e mocka só a borda HTTP com os corpos do contrato (`{itens,proximoCursor,
  temMais}`, `{afetados}`, Problem Details). São **7 testes**: fluxo completo (seletor/flag → Resumo → Contas →
  Categorias → Lançamentos → consulta/filtro/"Carregar mais" → lote → histórico → "+" → Planejar), 409 na edição de
  conta, 409 no lote, 401 na leitura do resumo, 401 na escrita do rápido, flag desligada (`/financas` volta ao
  Início sem chamar rota financeira) e deep link `/financas` sem sessão (A7).
- **Motivo:** (b) adicionaria dependência/build nativo e ficaria fora do gate local; (c) não protege contra
  regressão nem entra no `npm run verify`. O caminho escolhido exercita a navegação/abas reais, o contrato de rede
  (corpo exato, `Idempotency-Key`, `versao`, ausência de `usuarioId`/`espacoId`) e o estado da tela no mesmo teste,
  como o E2E do web (D280).

### D126 — Valores e pontos-chave do E2E: §12.2, filtros/paginação/pontos de 401 e 409
- **Contexto:** o E2E precisa de valores exatos sem recalcular no cliente e de casos de sessão/concorrência nos
  pontos em que uma pessoa realmente é interrompida.
- **Escolha:** o resumo usa os valores do E2E da API (§12.2: 396000/231000/300000/176500/123500; arquivadas 1500;
  Moradia/Alimentação/Saúde; Aluguel/Freela) e a tela prova que **não** soma os blocos (a soma das ativas com as
  arquivadas, `R$ 3.975,00`, não aparece).
  Contas são criadas de verdade pelo app (`Corrente` inicial 100000, realizado 90000 e previsto 95000; `Poupança`
  0) e o card mostra os valores **literais e distintos** do inicial, com totais 90000/95000 (não a soma dos
  iniciais); a categoria `Restaurante` é criada como subcategoria de `Alimentação`; lançamentos
  despesa/receita pagos, transferência e ajuste pendentes são criados e conferidos no corpo exato; a consulta é
  paginada com `cursor=cursor-2`, filtrada por `status=PENDENTE`, limpa de volta a `?limite=50`; o lote envia
  `{acao:'MARCAR_PENDENTE', itens:[{id, versao}]}` **sem** `Idempotency-Key`; o histórico lê `?limite=50`, mostra
  "Alterado/Pagamento/Você" e **não** renderiza `ip`/`userAgent` presentes no snapshot; o rápido cria `Café` com
  `pagoEm` nulo e `Idempotency-Key`. **401:** leitura do Resumo e escrita do rápido encerram a sessão e levam ao
  login. **409:** edição de conta e lote limpam o estado e recarregam com a mensagem do servidor.
- **Motivo:** são os critérios de aceite da parte mobile (§9/§10) e os mesmos valores do E2E HTTP da `-api`, o que
  detecta divergência de contrato/regressão de tela sem inventar cálculo no cliente.

### D127 — Prova de storage zero no E2E e o que depende do aparelho
- **Contexto:** "nada vai para `AsyncStorage`/`SecureStore`" precisa de prova observável; a sessão do teste é
  mockada como nas demais suítes, então o E2E consegue provar que **as telas financeiras** não gravam, mas não o
  comportamento do Keychain/NSURLSession do aparelho.
- **Escolha:** spy em `AsyncStorage.setItem` e `SecureStore.setItemAsync` durante todo o fluxo; ao final, as chaves
  gravadas são apenas `organiza-modulo-ativo` e `organiza.focus.v2:*`, e nenhum valor contém nomes/valores/
  descrições/filtros do cenário (M2/W4); `SecureStore.setItemAsync` não é chamado. A sessão é mockada por
  `sessionStorage` (padrão das suítes) e o 401 prova `sessionStorage.write(null)`.
- **Motivo:** o teste precisa ser determinístico e não depender de Keychain real. A prova em aparelho (backup do
  token, cache HTTP e app switcher) fica no roteiro D128 e **não** é apresentada como feita.

### D128 — Roteiro manual `docs/financas/E2E-MOBILE.md`: só o aparelho, pendente do dono
- **Contexto:** ATS/HTTPS efetivo, cache nativo, backup do Keychain, app switcher, teclado/Safe Area/leitor de
  tela e Hermes sem Web Crypto não são provados por Jest/TL; a decisão de pinning/RA8/SM11/SM12 é do dono.
- **Escolha:** criar o roteiro com pré-condições de segurança (build de produção em ensaio, conta `@demo.invalid`,
  nunca produção), M1–M7 (ATS/origem, cache, backup iOS, app switcher/RA8, teclado/acessibilidade, Hermes/D7,
  sessão/caches fora das telas), a tabela do que **não** é automatizado com dono/gatilho e um registro de execução
  vazio. O documento afirma em duas seções que **nada foi executado nesta tarefa** e que §9.2/§9.3/§10 seguem
  pendentes do dono.
- **Motivo:** o modo autônomo pode documentar e cobrar, não assinar no lugar do dono. Sem esse roteiro, o checklist
  §9/§10 ficaria com itens de aparelho sem instrução reproduzível.

### D129 — Fechamento da F1 mobile: evidência, status honesto e pendências do dono
- **Contexto:** é a última parte `-mobile`; não pode promover status do threat model sem prova nem implementar
  decisões do dono (pinning/ATS/backup/blur/flag).
- **Escolha:** `npm test -- --silent` fecha **49 suítes / 597 testes** (590 + 7 do E2E) e `npm run verify` full
  (typecheck, lint, Jest e export Web/iOS/Android) fecha verde — os números finais estão no PROGRESS e no PR.
  O checklist **§9.4 (gate)** passa a ter evidência real; **§9.1** tem apenas a **parte funcional automatizada**
  (evidência **parcial**) e a **execução no aparelho** segue pendente do dono, junto de **§9.2/§9.3 e §10**
  (R14/ATS/backup/caches/guarda de build/revisão humana), com dono/gatilho no roteiro e no threat model. **Nenhum status** de M1/M2/M3/M5/M8/M10/SM10/SM11/SM12/SM14/RA5/RA6/RA7/RA8 foi promovido.
  `FinancasPlaceholder.tsx` continua no repositório: a remoção física não é executada neste ambiente (o mesmo
  limite da D124); fica como pendência do dono. A flag `app.modulos.financas.habilitado` continua `false` em
  produção. Nenhuma dependência nova, nenhum arquivo do `organiza-ai-web` editado e nenhum arquivo de
  Tarefas/shell alterado.
- **Motivo:** fecha a fase com prova observável e uma lista explícita do que depende de build/aparelho/decisão do
  dono, sem transformar risco aceito em mitigação.

## F1-T10-mobile — rodada 1 de revisão/auditoria (2026-12-02)

### D130 — §9.1 é evidência parcial: execução no aparelho continua pendente do dono
- **Contexto (médio do reviewer):** o checklist §9.1 fala do **fluxo do MVP no aparelho**; o E2E Jest prova a parte
  funcional, não a execução no dispositivo. Dizer que §9.1 estava “evidenciado” seria evidência falsa.
- **Escolha:** `docs/PROGRESS.md`, `docs/financas/THREAT-MODEL-MOBILE.md` e `docs/financas/E2E-MOBILE.md` passam a
  dizer que **§9.4 (gate)** tem evidência real e **§9.1** tem apenas a **parte funcional automatizada** (Jest),
  evidência **parcial**. A **execução no aparelho** entra na mesma lista de pendências de **§9.2/§9.3 e §10**, com
  dono (QA/produto/mobile) e gatilho (ensaio com a flag ligada/assinatura antes do 4.0).
- **Motivo:** o modo autônomo não assina no lugar do dono; a evidência tem de corresponder ao item literal do
  checklist.

### D131 — Endurecimento do E2E: saldos não derivados, `PUT` completo validado no servidor falso e leituras estritas
- **Contexto (médios/baixos do reviewer):** a fixture de saldos repetia o inicial em realizado/previsto (uma
  regressão de soma/troca passaria), o `PUT` de conta usava `toMatchObject` e o 409 vinha antes de qualquer
  validação de corpo, e as leituras do servidor falso aceitavam qualquer método/query.
- **Escolha:** `saldosDoEspaco` passa a devolver **realizado 90000 e previsto 95000** para a Corrente (inicial
  100000) e totais **90000/95000** — valores distintos e não deriváveis; o E2E confere as duas linhas e os dois
  totais. O `PUT` de conta é comparado por `toEqual` (nome/tipo/saldo/data/cor/ícone/versão) e o handler valida o
  corpo (sem `moeda`/`usuarioId`/`espacoId`) **antes** de responder 409. As leituras exigem `GET` em `/modulos`,
  `/resumo`, `/saldos`, `/contas`, `/categorias`, `/consulta` e `/historico`, com a query mínima
  (`incluirArquivadas`, `limite=50`) e lançam para método/rota inesperados. A aba "+" aguarda o campo de descrição
  antes de digitar e as asserções de saldo esperam a recarga (`findByText`).
- **Motivo:** cada asserção passa a falhar se o cliente somar/trocar valores, enviar campo fora do contrato ou usar
  uma rota/método errado; a corrida de digitação deixa de ser possível.

### D132 — A7 coberto por teste e fase dona do threat model reatribuída
- **Contexto (médio/baixo do reviewer):** o A7 estava descrito como “guard só no layout `(main)`”, mas o guard real
  é `Stack.Protected` + `if (!session)`; e as linhas de M1/M3/M5/M8/SM10/SM11/SM12/SM14/R14 ainda apontavam
  `F1-T10-mobile` como fase dona, mesmo com a tarefa encerrada.
- **Escolha:** novo teste em `tests/financas-mvp-e2e.test.tsx` prova que `/financas` sem sessão mostra o login, não
  abre a casca e não chama rota financeira (A7 `[x]`, com a descrição corrigida). No threat model, as fases donas
  passam a ser: **dono/3.4** (SM10/SM14/SM1/SM3/SM5), **mobile/segurança — build 4.0** (M8/R14/SM11/RA5/M9/RA1),
  **LGPD** (SM12/RA6/SM4/RA2), **F2/4.0** (M5/SM8/RA8) e **servidor/ADR-0006 + F4** (M3); `F1-T10-mobile` fica
  apenas no histórico da revisão (§6).
- **Motivo:** elimina dono inexistente e mantém a rastreabilidade com dono/gatilho reais, sem promover status.

### D133 — Evidência da rodada 1 e fechamento honesto
- **Escolha:** `npm test -- --silent` fecha **49 suítes / 597 testes** (590 + 7 do E2E, com A7) e `npm run verify`
  full (typecheck, lint, Jest e export Web/iOS/Android) fecha verde. O `PROGRESS` registra **F1-T10-mobile entregue
  (🟨)** — partes técnicas fechadas, com **SM10/cache/backup/caches** e **§9.1 no aparelho** ainda com o dono
  (3.4/LGPD/F2). `FinancasPlaceholder.tsx` continua no repositório (remoção física indisponível neste ambiente) e
  a linha do PROGRESS deixa de prometer “remoção na F1-T10”, registrando dono/gatilho (próximo wrap-up/build 4.0).
  A flag `app.modulos.financas.habilitado` continua `false` em produção.
- **Motivo:** a rodada 1 corrige o que a evidência prometia a mais, sem enfraquecer teste e sem mudar contrato.
