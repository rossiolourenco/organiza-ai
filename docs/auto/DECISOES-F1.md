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
