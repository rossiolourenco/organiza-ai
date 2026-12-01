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
