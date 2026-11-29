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
- **Fora de escopo:** API, RLS, banco, backup, web, operação da VM, provedor de e-mail, telas financeiras de negócio
  que ainda não existem, exportação/importação, anexos, notificações de Finanças, IA e Open Finance. Também não
  substitui o threat model da API/Web nem a revisão humana antes do release.
- **Método:** leitura do documento web e da spec; revisão de cada afirmação contra os arquivos e testes do app;
  **nenhum teste foi enfraquecido, removido ou marcado como skip**. Onde não há controle, o status não foi promovido.
  Cada linha tem **arquivo/linha ou nome de teste** e uma fase dona/revisão — não há ameaça órfã.
- **Commits revisados:**
  - F0-T04-mobile: `06f6822` (entrega), `27ae0af` (rodada 1 de revisão/auditoria), `efc5546` (rodada 2).
  - F0-T08-mobile: `b14ea6b` (entrega), `b1cbdc7` (rodada 1 de revisão/auditoria + regressões).
- **Evidência do gate:** `npm run verify` **full verde** em 2026-11-29 nesta sub-tarefa — **21 suítes / 172
  testes**, typecheck, lint e export Web/Android/iOS. A entrega é **somente documentação**; nenhum teste foi
  alterado. A evidência anterior era a mesma da entrega da F0-T08 (21 suítes/172 testes).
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
| **M1** token | `SecureStore` nativo; memória na prévia Web | Confirmado: o **único** ponto de persistência de sessão é `sessionStorage`; nativo usa `expo-secure-store`, Web mantém em memória; logout/401/exclusão gravam `null` (delete no Keychain/Keystore) | `src/services/sessionStorage.ts:1,5,8-21`; `src/state/AuthProvider.tsx:38-42,53-56,58-65` |
| **M2** dado financeiro local | "só em memória; nada em `AsyncStorage`" | Confirmado no estado atual: **não existe** dado financeiro no app; as únicas chaves em `AsyncStorage` são tema, preferências de planejamento, foco e módulo ativo. A primeira tela financeira (F1) ainda precisa de teste negativo de persistência | `src/state/ModuloProvider.tsx:8`; `src/state/SettingsProvider.tsx:43-44`; `src/state/FocusProvider.tsx:17`; `src/theme/ThemeProvider.tsx:65`; `src/features/financas/FinancasPlaceholder.tsx:7-10` |
| **M3** deep links | ids opacos; nunca `espacoId`/token por parâmetro | Confirmado no que existe: as rotas de `/financas/**` **não leem parâmetro algum** e não há `espacoId` em `src/` ou `app/`; a rota é protegida por sessão e pela flag; a leitura de parâmetro só existe em Tarefas/Foco/Auth (`id`, `date`, `taskId`, `senha`, `conta`) | `app/(main)/financas/_layout.tsx:21-23`; `app/_layout.tsx:22-25`; `app/(main)/_layout.tsx:18`; `src/features/tasks/TaskFormScreen.tsx:42`; `src/features/focus/ConcentrationScreen.tsx:17`; `app.json:45` |
| **M8** MITM/pinning | HTTPS; sem pinning = R14 | Confirmado: HTTPS oficial em `config.ts`; **não há** pinning, `NSAppTransportSecurity` nem network security config no app; o trust store é o do SO | `src/services/config.ts:8,10-26`; `app.json` (sem exceção de ATS); R14 da seção 5 do documento web |
| **M10** servidor arbitrário | `config.ts` HTTPS em produção; sem campo livre | Confirmado: origem oficial por padrão, HTTP remoto é recusado e a sessão antiga é reescrita para `API_ORIGIN`; **não há campo "Servidor" nem campo de IP na UI**. Resíduos: `normalizeServer` morto (aceita IP/HTTP) e a variável de build `EXPO_PUBLIC_API_URL` (itens SM6 e dono) | `src/services/config.ts:8,10-30`; `src/state/AuthProvider.tsx:29-32`; `tests/config.test.ts:4-24`; `tests/navigation.test.tsx:42-60` |

**Leitura da mudança:** a seção 8 foi escrita quando o app não tinha Finanças e sem revisão do código. No app atual,
M1 e M10 têm controle implementado e verificável; M2 e M3 têm o comportamento correto **para o que existe**, mas o
teste/garantia que os mantém nas telas financeiras só nasce na F1-T01-mobile. Por isso só M1 e M10 são promovidos a
`Mitigado`.

## 2. Tabela M1–M10 — revisão e assinatura

| ID | Ameaça específica do app | Controle revisado | Status revisado | Evidência rastreável | Fase dona / revisar em |
|---|---|---|---|---|---|
| **M1** | Token em armazenamento inseguro (`AsyncStorage`/backup do aparelho), log ou notificação | Token só em `SecureStore` nativo (Keychain/Keystore), nunca em `AsyncStorage` ou log; memória na prévia Web; logout, 401 e exclusão limpam o armazenamento | `Mitigado` | `src/services/sessionStorage.ts:1,8-21` (único ponto de sessão; `deleteItemAsync` no logout); `src/state/AuthProvider.tsx:38-42,53-56,58-65`; `tests/navigation.test.tsx` "login real da interface protege rotas e abre as cinco áreas" (grava só via `sessionStorage.write`); `tests/api.test.ts` "envia credencial, preserva usuarioId e expira sessão em 401"; `tests/moduloProvider.test.tsx` "401 em /api/modulos encerra a sessão e falha fechado"; `grep` de `console.*` em `src/` só encontra o aviso de configuração (`src/services/config.ts:23`), sem token | Revisar se a autenticação mudar (F1-T01-mobile/F1-T10) e no release 4.0 |
| **M2** | Saldo/lançamento persistido no aparelho (perda/roubo, backup, aparelho compartilhado) | Dado financeiro só em memória/estado; nada em `AsyncStorage` sem ADR (SEGURANCA-LGPD §2) | `Parcial (F1-T01-mobile)` | Hoje não há dado financeiro para persistir: `AsyncStorage` só guarda `organiza.theme`, `organiza.settings.v1`, `organiza.plan.v1:*`, `organiza.focus.v2:*` e `organiza-modulo-ativo` (`src/theme/ThemeProvider.tsx:65`; `src/state/SettingsProvider.tsx:43-44`; `src/state/FocusProvider.tsx:17`; `src/state/ModuloProvider.tsx:8`); a casca não chama `/api/financas/**` (`src/features/financas/FinancasPlaceholder.tsx:7-10`; `tests/financas.test.tsx` "flag ligada: seletor aparece (grupo rotulado e estado selecionado) e leva à casca honesta", que verifica ausência de fetch para `/financas`). **Falta** o teste negativo (nenhuma chave financeira) com a primeira tela | F1-T01-mobile (teste negativo e revisão de qualquer cache/estado financeiro) |
| **M3** | Deep link (`expo-router`) abre tela/ID de outra pessoa ou injeta `espacoId`/token | Deep link só com ids opacos; nunca aceitar `espacoId`/token por parâmetro; toda leitura resolve o espaço no servidor; rota protegida por sessão e flag | `Parcial (F1-T01-mobile)` | As rotas financeiras não usam `useLocalSearchParams` e não há `espacoId` no app (grep); `/financas` é protegida por `Stack.Protected`/sessão (`app/_layout.tsx:22-25`, `app/(main)/_layout.tsx:18`) e pelo guard da flag (`app/(main)/financas/_layout.tsx:21-23`; `tests/financas.test.tsx` "flag desligada: seletor ausente e /financas volta para o Início" e "carregando o guard não revela 'Finanças' antes do redirect"). As únicas leituras de parâmetro do app são `id`/`date` em Tarefas, `taskId` em Foco e os sinalizadores pós-ação `senha`/`conta` do login (não são credenciais; `src/features/auth/AuthScreen.tsx:24,89-95`). **Falta** a primeira tela/rota com id financeiro: id opaco, 404 de recurso alheio e nenhum `espacoId` de cliente | F1-T01-mobile (primeira rota financeira com id) |
| **M4** | Offline/retry cria lançamento duplicado ou "finge" sucesso | Escrita financeira só online; uma `Idempotency-Key` por envio, reutilizada no retry; sem fila offline de escrita; erro visível quando não há rede | `Planejado (F1-T01-mobile)` | Não há escrita financeira nem `Idempotency-Key` no app: `src/services/financas.ts:24-26` só expõe `GET /api/modulos`; grep por `Idempotency-Key` em `src/` não retorna nada; nenhuma tela financeira de escrita existe (`src/features/financas/` tem apenas seletor, casca e os dois campos) | F1-T01-mobile (primeira criação financeira) |
| **M5** | Screenshot/app switcher expõe valores | Proteção de tela sensível é decisão de UX/plataforma; por padrão, não persistir e não colocar valor em notificação | `Futuro (F1-T01-mobile)` | Não há tela financeira com valor; não há `expo-screen-capture`/`FLAG_SECURE`; plugins em `app.json:32-38` não incluem proteção de captura. O controle de captura só faz sentido com a primeira tela de saldo | F1-T01-mobile (decisão UX + se necessário `expo-screen-capture`/flag nativa) |
| **M6** | Câmera/anexos (F2-T11) com URL pública, tipo falso ou EXIF | Armazenamento privado autenticado, validação de tipo real/tamanho, remoção de EXIF/GPS | `Futuro (F2-T11)` | Não há câmera, `expo-image-picker`, upload ou anexo no app; `app.json:32-38` não declara permissão de câmera/galeria e `src/features/financas/` não tem fluxo de anexo | F2-T11 |
| **M7** | Notificação/lembrete (F2-T09) mostra valor/descrição na lock screen | Notificação sem valor/descrição; abrir o app para ver o detalhe | `Futuro (F2-T09)` | Hoje o app só agenda lembrete de **tarefa** (`content: { title: 'Tarefa se aproximando', body: task.titulo }`) e foco (`src/services/reminders.native.ts:54-90`; `src/features/notifications/ReminderSync.tsx:12-25`); não há push externo nem notificação financeira. A regra vale para a F2: nada de valor/descrição de lançamento | F2-T09 (com teste de conteúdo da notificação) |
| **M8** | MITM no app (Wi-Fi hostil, proxy) | HTTPS obrigatório em produção; sem pinning | `Aceito (R14)` | `src/services/config.ts:8,10-26` usa `https://organizaai.evox.net.br` e recusa HTTP remoto (`tests/config.test.ts` "mantém desenvolvimento local, mas não permite downgrade HTTP remoto"); não há pinning/ATS customizado no app. O risco R14 foi assumido no documento web e revisado aqui | Revisar em F1-T01-mobile (decidir pinning ou manter aceito com revisão anual) e no release 4.0 |
| **M9** | Aparelho com root/jailbreak ou malware | Fora do controle da aplicação; `SecureStore` e não persistir dado financeiro reduzem o impacto | `Aceito (RA1)` | Sem controle de integridade de dispositivo (SafetyNet/DeviceCheck) no app; `sessionStorage` usa `SecureStore` (`src/services/sessionStorage.ts:11,18-19`) e o estado atual não persiste finanças (M2). Risco de plataforma, registrado em RA1 | Revisar em F1-T01-mobile (avaliar atestação) e no release 4.0 |
| **M10** | App aponta para servidor arbitrário (dev/build errado) | `config.ts` com HTTPS em produção; sem campo livre de servidor no build de produção | `Mitigado` | `src/services/config.ts:8,10-30` fixa a origem oficial e recusa HTTP remoto (`tests/config.test.ts:4-24`); não existe campo "Servidor" na UI (`tests/navigation.test.tsx:42-60`, que também prova a reescrita da sessão para `https://organizaai.evox.net.br`); `AuthProvider` força `API_ORIGIN` (`src/state/AuthProvider.tsx:29-32`). **Resíduos:** `normalizeServer` morto (SM6) e conferência da `EXPO_PUBLIC_API_URL` no build (item do dono) | Revisar no checklist de build/release 3.4 e ao remover `normalizeServer` |

## 3. Ameaças e riscos específicos descobertos na F0 (SM)

| ID | Risco/ameaça descoberta | Estado | Evidência | Mitigação/ação | Dona |
|---|---|---|---|---|---|
| **SM1** | `ApiError.message` de 4xx é exibido por telas legadas; `traduzirErroApi` existe, está testado, mas **ainda não é consumido** por nenhuma tela | `Parcial (F1-T01-mobile)` | `src/services/api.ts:39-44` sanitiza/limita `message` a 300 caracteres; `src/services/problem-details.ts:24-39` remove controles/bidi; `traduzirErroApi` só aparece em `src/domain/financas/problema-api.ts:41` e nos testes (`grep`); telas fazem `setError(e.message)` (ex.: `src/features/tasks/TaskFormScreen.tsx:81`, `src/state/DataProvider.tsx:68`); `tests/api.test.ts` "4xx sanitiza e limita message (bidi/controles e 300 caracteres)" e "5xx não expõe message/detail/errors do servidor (texto genérico)" provam o transporte | Mitigação atual: texto sanitizado, sem HTML/`innerHTML`, `detail` nunca lido; 5xx/rede genéricos. Ação F1: telas financeiras usarem `traduzirErroApi` (mensagem por código + `campos`) e teste de que 4xx não vaza texto cru | F1-T01-mobile |
| **SM2** | Corpo de 5xx ainda é lido/parseado por completo em `request()` | `Parcial (F1-T01-mobile)` | `src/services/api.ts:35-46`: o `await response.json()` ocorre antes do `if` de 4xx; o corpo de 500 é parseado, embora `message`/`code`/`campos` não sejam usados (`tests/api.test.ts:91-107` prova que 5xx não expõe texto) | Mitigação atual: nada do 5xx é exibido; timeout de 10 s. Ação F1: mover o parse para o ramo 4xx (residual registrado no fechamento da F0-T08, `docs/PROGRESS.md`) e testar que 5xx não é lido | F1-T01-mobile |
| **SM3** | `code`/`campos` são preenchidos também em 401/403/404 (a `message` é fixa) | `Parcial (F1-T01-mobile)` | `src/services/api.ts:39-50`: `code`/`campos` são atribuídos para qualquer 4xx antes da troca de mensagem fixa de 401/403/404; `traduzirErroApi` ainda não é consumido (SM1) | Mitigação atual: `code`/`campos` são sanitizados (`problem-details.ts:45-73`) e nenhuma tela os usa hoje. Ação F1: restringir a leitura a 400/409/422 ou documentar que só `message` é exibida | F1-T01-mobile |
| **SM4** | Preferência `organiza-modulo-ativo` em `AsyncStorage` sobrevive a logout e exclusão de conta | `Aceito (RA2)` | `src/state/ModuloProvider.tsx:8,66-74` grava a preferência; `src/state/AuthProvider.tsx:53-56` (`clear`) só apaga a sessão, sem tocar no `AsyncStorage`; `tests/moduloProvider.test.tsx` "selecionar módulo grava e expõe a preferência" prova o conteúdo gravado (apenas `tarefas`/`financas`) | Dado não pessoal e não financeiro (módulo visível); decisão LGPD registrada em RA2. Ação F1: decidir se limpa no logout/exclusão por minimização e, se limpar, testar | F1-T01-mobile (decisão LGPD) |
| **SM5** | Flag de Finanças fica cacheada até novo cold start; o servidor é a autoridade | `Parcial (F1-T01-mobile)` | `src/state/ModuloProvider.tsx:36-53` lê `GET /api/modulos` uma vez por sessão/montagem, falha fechado e não revalida ao voltar do background; `src/state/RevalidateOnActive.tsx:11-25` revalida só `DataProvider` (Tarefas), não módulos; `app/(main)/financas/_layout.tsx:21-23` redireciona com a flag desligada | Mitigação atual: default `false`, leitura única por sessão e guard. Ação F1: toda chamada financeira tratar 404 como módulo desligado (redirecionar/limpar estado) e teste de flag desligada em sessão já aberta | F1-T01-mobile |
| **SM6** | `normalizeServer` morto aceita HTTP e IP/host arbitrário | `Aceito (RA3)` | `src/services/api.ts:12-21` aceita `http://` e adiciona porta 8080; **nenhuma chamada de produção** usa a função (`grep` só encontra a definição e `tests/api.test.ts:1-10`); a sessão usa `config.ts`/`API_ORIGIN` | Código inalcançável hoje; risco de uso futuro. Ação: remover na 3.4 (junto da limpeza do núcleo) e apagar o teste correspondente | 3.4 (limpeza do núcleo) |
| **SM7** | Token em memória na prévia Web | `Aceito (RA4)` | `src/services/sessionStorage.ts:5,10,17`: `Platform.OS === 'web'` mantém a sessão só em `webSession` (memória do processo), sem `localStorage`/`sessionStorage` | Fora do build de loja (a prévia Web é desenvolvimento); sem dado financeiro persistido. Ação: se a prévia Web virar produto, exige decisão de autenticação (R1 do web) e teste de storage | 3.4 (se a prévia for publicada) |
| **SM8** | Screenshot/app switcher expõe valores financeiros | `Futuro (F1-T01-mobile)` | Não há valor financeiro em tela; `app.json:32-38` não inclui `expo-screen-capture`; nenhum `FLAG_SECURE`/blur no app | Ação F1: decidir proteção (blur no app switcher, `expo-screen-capture` ou aceitar) e testar no aparelho; nunca colocar valor em notificação | F1-T01-mobile |
| **SM9** | Notificações/anexos de Finanças (F2) podem vazar valor/descrição ou expor arquivo | `Futuro (F2-T09/F2-T11)` | Hoje só há lembrete de tarefa/foco (`src/services/reminders.native.ts:54-90`; `src/features/notifications/ReminderSync.tsx:12-25`) e nenhum anexo/câmera (`app.json:32-38`) | Ação F2: notificação sem valor/descrição; anexo em armazenamento privado autenticado, validação de tipo/tamanho e remoção de EXIF (M6/M7 do web) | F2-T09 e F2-T11 |

## 4. Riscos aceitos do app

> R14 mantém o ID do documento web. `RA1`–`RA4` são riscos **novos, específicos do app**, registrados nesta
> assinatura; ao fechar a fase, o dono pode refleti-los na seção 8 do `organiza-ai-web` (o executor não edita o web).

| ID | Risco | Severidade | Aberto no lançamento 4.0? | Motivo | Revisar em |
|---|---|---|---|---|---|
| **R14** | App sem certificate pinning | Baixo | Sim (aceito) — pinning adiado para a F1-T01-mobile | HTTPS + trust store do SO é o padrão atual; pinning exige rotação de certificado e processo de release. O web marcava "Não — F0-T09-mobile"; a revisão manteve o risco aceito porque o app ainda não tem tela financeira, e a decisão final fica na F1 | F1-T01-mobile (decidir pinning ou manter) e revisão anual/release 4.0 |
| **RA1** | Aparelho com root/jailbreak ou malware lê o que está em memória/`SecureStore` comprometido | Médio | Sim (aceito) | Fora do controle da aplicação; `SecureStore` e não persistir finanças reduzem o impacto. Atestação de dispositivo tem custo e falso negativo | F1-T01-mobile (avaliar atestação) e release 4.0 |
| **RA2** | Preferência `organiza-modulo-ativo` sobrevive ao logout/exclusão de conta | Baixo | Sim (aceito) | Guarda apenas `tarefas`/`financas`, sem dado pessoal ou financeiro; apagar no logout é decisão de minimização, não de segurança | F1-T01-mobile (decisão LGPD; limpar se o RIPD exigir) |
| **RA3** | `normalizeServer` morto aceita HTTP/IP e pode ser reintroduzido por engano | Baixo | Não — remover na 3.4 | Código inalcançável; `config.ts` é a única configuração real. O risco é de manutenção, não de exploração atual | 3.4 (remover e apagar o teste) |
| **RA4** | Token em memória na prévia Web | Baixo | Não — fora do build de loja | A prévia Web é ambiente de desenvolvimento, sem persistência em `localStorage`; não é distribuída nas lojas | 3.4 (se a prévia for publicada) e decisão de autenticação do web (R1) |

## 5. Itens que dependem do dono

1. **Assinatura humana antes do release 4.0:** esta assinatura foi feita no modo autônomo. O dono deve revisar e
   linkar `docs/financas/THREAT-MODEL-MOBILE.md` na seção 8 do `../organiza-ai-web/docs/financas/THREAT-MODEL.md`
   ao fechar a F0; a seção web continua marcada como pendente até lá.
2. **Upgrade do Expo SDK (P0 do 3.4):** advisories de DoS em dependências de build/deep link; exige
   `npx expo install`/upgrade e novo gate. Não foi feito nesta tarefa (critério de escalonamento).
3. **Proteção de screenshot/app switcher (M5/SM8):** decisão de UX/plataforma na F1-T01-mobile; se adotada, exige
   dependência nativa/permissão e teste em aparelho.
4. **Certificate pinning (R14):** decidir na F1-T01-mobile; se mantiver o risco, definir revisão anual e processo de
   rotação.
5. **LGPD — preferência de módulo após logout/exclusão (RA2):** decidir se a minimização exige limpar
   `organiza-modulo-ativo`; não há dado financeiro nessa chave.
6. **Build de produção — `EXPO_PUBLIC_API_URL`:** conferir no checklist de release que o build de loja usa a origem
   HTTPS oficial; `IS_PRODUCTION_API` existe (`src/services/config.ts:30`) mas não é usado como guarda de build.
7. **Notificações/anexos de Finanças (F2):** manter a regra de não exibir valor/descrição e de anexo privado; decidir
   fornecedor/armazenamento na F2.

## 6. Assinatura

**F0-T09-mobile assinada em 2026-11-29 no modo autônomo pelo orquestrador `/auto-fase F0`, sem revisão humana.**

- **O que esta assinatura cobre:** a seção 8 do threat model do módulo (M1–M10) revisada contra o código e os testes
  do app; as ameaças/riscos descobertos na F0 (SM1–SM9); os riscos aceitos R14 e RA1–RA4; e a evidência do gate de
  referência (21 suítes/172 testes, `npm run verify` full). Ela declara o que o app **já controla**, o que está
  **parcial** e o que depende de fase.
- **O que esta assinatura não cobre:** o documento web §8 **continua marcado como pendente** de revisão/assinatura
  até o dono linkar este arquivo; nenhum arquivo do `organiza-ai-web` foi editado. Não cobre telas financeiras que
  ainda não existem (F1), anexos/notificações (F2), exportação/importação (F3), IA/Open Finance (F4), a prova em
  PostgreSQL/CI do documento web, nem substitui a revisão humana antes do release 4.0.
- **Decisão registrada:** `docs/auto/DECISOES-F0.md` — seção F0-T09-mobile (D60–D66). O commit local desta assinatura
  segue o `npm run verify` full verde, na branch `fase/F0`; sem push.
- **Revisores:** o `reviewer` e o `security-auditor` são chamados pelo orquestrador depois desta entrega (modo
  Desktop, etapa pulada pelo executor).

## 7. Manutenção

Atualizar este documento quando:

- nascer o **primeiro endpoint de escrita** financeira no app (F1-T01-mobile: `Idempotency-Key`, erro de 404 de
  módulo desligado, telas usando `traduzirErroApi`);
- entrar **modo offline/fila de escrita** (hoje proibido; exige ADR e teste de duplicidade);
- houver **anexos** (F2-T11) ou **notificações** de Finanças (F2-T09);
- mudar **autenticação/sessão** (`SecureStore`, prévia Web, cookie/BFF, expiração) ou o pinning (R14);
- mudar a **configuração da API** (`config.ts`, `EXPO_PUBLIC_API_URL`, `normalizeServer`);
- a proteção de **screenshot/app switcher** for decidida ou implementada (M5/SM8);
- houver **exportação/importação** (F3), **espaço compartilhado** (F4), **IA** (F4-T02) ou **Open Finance** (F4-T05);
- o **Expo SDK** for atualizado (3.4) ou uma dependência de segurança mudar.

Regra: toda ameaça aqui tem **mitigação com teste/arquivo**, **fase dona** ou **risco aceito com "revisar em"**.
Ameaça sem um dos três não entra. O documento web continua sendo a fonte da verdade da API/Web; este arquivo é a
assinatura mobile da seção 8 e deve ser linkado por ele ao fechar a F0.
