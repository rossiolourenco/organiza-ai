# E2E manual do app — Finanças no aparelho (F1-T10-mobile)

> **Status: roteiro criado na F1-T10-mobile (2026-12-02) e NÃO executado nesta tarefa.** Nenhum item deste
> documento foi verificado em aparelho físico no modo autônomo. Todos os itens continuam **pendentes do dono**
> (mobile/QA/segurança) e são bloqueadores do release 4.0 enquanto não tiverem evidência registrada no §11.
>
> O fluxo funcional de tela é **automatizado** por `tests/financas-mvp-e2e.test.tsx` (Jest + Testing Library,
> árvore real de `app/`, `fetch` mockado no envelope do contrato) e entra no gate `npm run verify`. Isso é
> evidência **parcial** do §9.1: a **execução do fluxo no aparelho** continua pendente do dono. Este roteiro
> cobre **somente o que o aparelho prova** — configuração de build, comportamento do sistema operacional e
> acessibilidade real — e não substitui o E2E automatizado nem o checklist `CHECKLIST-RELEASE-4.0.md` (§9–§10 do
> repositório web, sem edição neste repositório).

## 1. Pré-condições e segurança

- **Build de produção** instalado em aparelho físico (iPhone e Android), gerado por EAS com as credenciais do
  dono. Não publicar em loja: ensaio interno/TestFlight interno ou distribuição ad hoc.
- **Ambiente de ensaio** com `app.modulos.financas.habilitado=true` e uma conta de teste (`@demo.invalid`). Nunca
  usar a conta de produção nem dados reais; a flag de produção **não** é ligada por este roteiro.
- API de ensaio em **HTTPS**, em host de **staging/ensaio** com certificado válido e conta `@demo.invalid`.
  **Nunca** usar a origem/API de produção, nem para leitura, nem para escrita; a flag de produção **não** é ligada
  nem desligada por este roteiro.
- Ter à mão: acesso ao console do build, um proxy HTTPS (ex.: Charles/Proxyman) para observar headers, um segundo
  aparelho iOS para o teste de restauração de backup e o gravador de tela do sistema para evidências.
- Nada de `.env`, token, senha ou valor real em print/gravação. Os prints de tela entram na evidência **com os
  valores de teste**, nunca com valores pessoais. **Nunca copiar o valor do `Authorization`/Bearer para a
  evidência**; registre só método, rota, host e status.
- **Não** implementar/alterar código durante o roteiro; achado vira bug com dono, não correção silenciosa.

## 2. O que já é automatizado (não repetir aqui)

`tests/financas-mvp-e2e.test.tsx` percorre, com a árvore real de rotas e `fetch` no envelope do contrato:

1. seletor de módulo/flag (com a flag ligada; o caso desligado prova que `/financas` volta ao Início e nenhuma rota
   financeira é chamada) → Resumo (valores literais, arquivadas fora do total) → Planejar → Contas (criação com
   `Idempotency-Key`, saldos realizado/previsto **distintos** do inicial) → Categorias (subcategoria) → Lançamentos
   (receita/despesa, transferência, ajuste, consulta com filtro, "Carregar mais", lote e histórico) → "+" (rápido)
   → Planejar;
2. **401** na leitura do resumo e na escrita do rápido (sessão encerrada e redirecionamento ao login);
3. **409** `CONFLITO_CONCORRENCIA` na edição de conta e no lote (edição encerrada/seleção limpa e recarga);
4. **deep link `/financas` sem sessão** (A7): o `Stack.Protected`/guard do layout `(main)` leva ao login e nenhuma
   rota financeira é chamada;
5. **storage zero**: nenhum valor/nome/descrição financeira em `AsyncStorage`/`SecureStore`; a preferência
   `organiza-modulo-ativo` é a única chave não financeira do fluxo (e o foco do aparelho).

O que **não** é coberto pelo automatizado: **a execução do fluxo no aparelho (§9.1)** — renderização, teclado,
leitor de tela, app switcher e o sistema operacional só se provam no aparelho, e o E2E Jest é evidência **parcial**
do §9.1; Tarefas não é exercitada de ponta a ponta neste arquivo (as suítes existentes e o gate cobrem); o backend
é mockado (o E2E HTTP real é da `F1-T10-api`).

## 3. M1 — ATS/HTTPS efetivos e ausência de campo livre de servidor (M8/M10, checklist §9.3 e §10.2)

**Objetivo:** provar que o build de produção só fala HTTPS com a origem do **ensaio** e que não existe campo para o
usuário digitar outro servidor/IP.

1. Instalar o build de produção e entrar com a conta de teste. Conferir que a tela de login **não** tem campo
   "Servidor"/"IP"/"Endereço" (nem em Perfil/Configurações).
2. Com o proxy configurado como proxy do aparelho (e o certificado do proxy **não** confiado no aparelho),
   abrir o app e navegar por Resumo/Contas/Lançamentos: a conexão deve falhar (certificado não confiável). O app
   **não** pode cair para HTTP nem para outro host. Registrar o erro na tela (mensagem genérica, sem detalhe
   interno).
3. Sem o proxy, conferir no console do proxy (quando o certificado do proxy é confiado apenas para o ensaio) que
   todas as chamadas vão para a origem HTTPS do ensaio, com `Authorization: Bearer` e sem `espacoId`/`usuarioId` na
   URL financeira. **Na evidência, registre só método/rota/host — nunca copie o valor do token/Bearer.**
4. No build iOS, inspecionar o `Info.plist` gerado (`NSAppTransportSecurity`): não pode haver
   `NSAllowsArbitraryLoads=true` nem exceção para domínio/IP. No Android, conferir o
   `network_security_config`/manifest: sem `usesCleartextTraffic=true`.
5. Trocar o `EXPO_PUBLIC_API_URL` para outra origem HTTPS num build de teste **não** é permitido no 4.0: a guarda
   `!IS_PRODUCTION_API` (M10) continua pendente do dono/3.4. Registrar o resultado do build real, sem alterar
   configuração de produção.

**Evidência esperada:** print da tela de login sem campo de servidor, print do `Info.plist`/manifest do build,
print/erro do proxy e a lista de hosts observados. Se o app abrir HTTP ou outra origem, é **bug bloqueador**.

## 4. M2 — Cache HTTP nativo (M2/A5, checklist §9.2 e §10.4)

**Objetivo:** provar que uma resposta financeira não é servida do cache do sistema após sair/voltar ou ficar
offline.

1. Com rede, abrir Resumo e Contas e anotar os valores de teste.
2. Fechar o app (app switcher → fechar) ou ativar o modo avião e reabrir. As telas devem mostrar carregamento e
   depois o erro com "Tentar novamente" — **nunca** os valores da sessão anterior vindos de cache.
3. Repetir com Lançamentos (lista, filtros e "Carregar mais"): nenhum item/filtro anterior pode reaparecer sem
   rede.
4. No proxy, conferir que as respostas financeiras têm `Cache-Control: no-store` (quando o backend devolver) e que
   o cliente não reutiliza a resposta sem uma nova requisição. A ausência de `no-store` no app não é corrigível
   pelo cliente; registrar como achado do backend/infra.

**Evidência esperada:** gravação curta (abrir → fechar → modo avião → reabrir) e print do erro, sem valores
antigos. Se houver valor antigo, é **bug bloqueador** (M2/RA6).

## 5. M3 — Backup/restauração do token no iOS (SM11/RA5, checklist §10.3)

**Objetivo:** provar que o token não migra para outro aparelho via backup do iCloud/iTunes.

1. No iPhone A, entrar no app com a conta de teste e confirmar que a sessão está ativa.
2. Fazer o backup do aparelho (iCloud ou local) **com o app instalado**.
3. Restaurar o backup no iPhone B (ou apagar/reinstalar o app no mesmo aparelho após o backup) e abrir o app.
4. O comportamento esperado no 4.0 é **pedir login** (token não restaurado). Se a sessão abrir sozinha, o
   `keychainAccessible` ainda está no padrão `WHEN_UNLOCKED` e o risco RA5 está materializado: registrar como
   achado e levar à decisão de `WHEN_UNLOCKED_THIS_DEVICE_ONLY`/`requireAuthentication` (dono/segurança).
5. Registrar também o comportamento no Android (o plugin do SecureStore exclui do Auto Backup) e a validade do
   token (até 7 dias) no momento do teste.

**Evidência esperada:** print do iPhone B pedindo login (ou da sessão aberta, se falhar) e a versão do build.
**Não** promover SM11/RA5 a mitigado sem essa prova.

## 6. M4 — App switcher/screenshot (M5/SM8/RA8, checklist §10.6)

**Objetivo:** registrar o estado **aceito** do RA8 no build de produção (não há `expo-screen-capture`,
`FLAG_SECURE` nem blur).

1. Abrir Resumo (saldos/previsto/arquivadas/próximas contas), Contas (saldo inicial/realizado/previsto),
   Lançamentos (lista com valor/descrição e o formulário com valor antes de salvar), Histórico, a aba "+" com
   descrição/valor digitados e o lançamento rápido com conta/categoria lembradas.
2. Entrar no app switcher do iOS/Android e capturar a miniatura; repetir com screenshot do sistema.
3. O esperado **nesta versão** é que os valores apareçam (risco aceito RA8). Registrar a evidência e a decisão
   pendente do dono: aceitar de novo no 4.0 ou implementar blur/`expo-screen-capture`/`FLAG_SECURE` (exige
   dependência nativa, teste e nova rodada de revisão).
4. Conferir que **nenhuma notificação** do app exibe valor/descrição de Finanças (hoje só há lembrete de
   tarefa/foco; M7 é F2-T09).

**Evidência esperada:** print da miniatura do app switcher e do screenshot, com valores de teste. Se o dono
decidir proteger a tela, a tarefa exige dependência nova e **não** é executada por este roteiro.

## 7. M5 — Teclado, Safe Area e leitor de tela (checklist §9.1/§9.2 visual)

**Objetivo:** validar o que os testes de comportamento não veem.

1. Em aparelho pequeno (ex.: iPhone SE) e em aparelho grande, abrir Contas › Nova conta, Categorias › Nova
   categoria, Lançamentos › Novo, Transferência, Ajuste e a aba "+": o teclado não pode cobrir o campo nem o botão
   de salvar; o formulário deve rolar; a Safe Area inferior não pode cortar o botão.
2. Com VoiceOver (iOS) e TalkBack (Android), percorrer: seletor de módulo (Tarefas/Finanças), abas de Finanças,
   card de saldos, lista de contas (incluindo arquivadas), formulário (nome/tipo/saldo/negativo/data/cor/ícone),
   categorias (natureza/principal/cor/ícone), lançamentos (tipo, valor, data, conta, categoria, "Já foi pago"),
   filtros (período/conta/categoria/status/tipo/busca), seleção em lote, histórico e resumo. Conferir:
   - rótulos e estados (`selected`/`checked`/`disabled`) são anunciados;
   - erros de campo (`errors[]`) e as mensagens de sucesso/erro são anunciados (`alert`/região viva);
   - valores monetários são lidos como "mil e duzentos reais", sem ler só o número;
   - a ordem de foco é a ordem visual e o foco não fica preso no `body` após excluir/salvar.
3. Testar alvos de toque (≥ 44/48 px): ícones de editar/arquivar/excluir, chips de filtro, checkbox do lote,
   "Carregar mais" e "Ver lançamentos".
4. Testar data e valor com teclado numérico: `CampoData` aceita `dd/mm/aaaa` e `CampoDinheiro` aceita centavos;
   nenhum campo aceita valor negativo/`<`/`>`/controle; colar texto inválido não altera o valor.
5. Conferir a navegação "Voltar" do Android na tela de histórico (deve voltar à lista e não sair da aba) e o
   seletor de módulo no cabeçalho em telas estreitas.

**Evidência esperada:** gravação do leitor de tela (pelo menos um fluxo completo) e prints das telas estreitas.
Achado visual/acessibilidade vira bug com dono; os testes automatizados continuam como estão.

## 8. M6 — Hermes/sem Web Crypto (D7, checklist §9.2)

**Objetivo:** confirmar que a geração da `Idempotency-Key` funciona no build Hermes de produção sem
`global.crypto.subtle`.

1. No build de produção (Hermes), criar uma conta, uma categoria, um lançamento e uma transferência em sequência
   rápida. Todas devem ser criadas uma única vez.
2. Observar no proxy que cada `POST` de criação leva **uma** `Idempotency-Key` (valor opaco), e que um retry do
   mesmo payload (sem mudar dados) reutiliza a chave; mudar os dados renova a chave.
3. Simular queda de rede no meio do envio e repetir a tentativa: não pode duplicar o registro.
4. Confirmar que o app não escreve a chave nem valores em log (`console`/Crashlytics, se houver) e que não há
   dependência de Web Crypto no bundle. Se o fallback falhar, o envio deve mostrar erro genérico e manter o
   formulário — nunca "sucesso" falso.

**Evidência esperada:** lista das criações no ensaio (conferidas no servidor) e captura dos headers no proxy, sem
token/chave em print público. A troca por fonte criptográfica exige dependência nova — decisão do dono.

## 9. M7 — Sessão, 401 e caches locais fora das telas (SM10/SM12/SM14 — dono/segurança)

> Este item mistura prova de aparelho e **código pendente**. As telas financeiras já cobrem o 401; os providers
> (`AuthProvider.changePassword/deleteAccount/updateProfile`, `SettingsProvider`, `FocusProvider`) ainda fazem
> `request()` direto e ignoram o 401 (SM10). O código **não** foi alterado na F1-T10-mobile.

1. Com sessão ativa, revogar o token no backend/ensaiar expiração e voltar ao app: a próxima chamada financeira
   deve encerrar a sessão; conferir que **nenhum** valor/nome/filtro continua na tela.
2. Testar logout e exclusão de conta: o app deve voltar ao login; conferir que as chaves
   `organiza.settings.v1`, `organiza.plan.v1:*`, `organiza.focus.v2:*` (SM12/RA6) e a preferência de módulo
   (RA2) seguem a decisão LGPD do dono — hoje a sessão é limpa, mas os caches não.
3. Testar logout offline: o app sai localmente; o token remoto expira em até 7 dias. Registrar o comportamento
   (SM14/RA7).
4. Testar falha de escrita do `SecureStore` na limpeza (se reproduzível no ensaio): o próximo boot não pode
   reutilizar a sessão.

**Evidência esperada:** prints das chaves de storage no DevTools/Flipper (somente nomes, sem valores) e da tela
de login. Estes itens **continuam pendentes do dono** e não foram validados nesta tarefa.

## 10. O que NÃO foi automatizado (dono e gatilho)

| Item | Por que não é automatizado | Dono | Gatilho |
|---|---|---|---|
| **Fluxo do MVP no aparelho (§9.1)** | O E2E Jest cobre a parte funcional, mas não a execução no aparelho (layout real, teclado, leitor de tela e build); é evidência **parcial** | QA/produto | ensaio com a flag ligada; assinatura antes do 4.0 |
| ATS/HTTPS efetivo e ausência de campo de servidor | Depende do `Info.plist`/manifest do build de produção e de proxy no aparelho | mobile/segurança | build 4.0 do app (§9.3, §10.2) |
| Cache HTTP nativo | Depende do NSURLSession/OkHttp e do modo avião no aparelho | mobile/QA | ensaio com a flag ligada (§9.2, §10.4) |
| Backup/restauração do token iOS | Depende de backup/restore real no iCloud/iTunes | mobile/segurança | build 4.0 e ensaio de restauração (§10.3) |
| App switcher/screenshot (RA8) | Miniatura do sistema; proteção nativa exigiria dependência nova | produto/segurança | revisão do RA8 em F2/4.0 (§10.6) |
| Teclado, Safe Area e leitor de tela | VoiceOver/TalkBack e layout real; os testes cobrem comportamento, não o visual | QA/acessibilidade | ensaio com a flag ligada (§9.1 visual) |
| Hermes/sem Web Crypto (D7) | Build Hermes de produção; o fallback é exercitado nos testes, mas a ausência de Web Crypto é do runtime | mobile | build 4.0 (D7) |
| 401 nos providers e limpeza de caches locais | Código pendente (SM10/SM12/SM14) e decisão LGPD; não é prova de aparelho | mobile/3.4/LGPD | tarefa de sessão do núcleo/3.4 |
| Pinning (R14) | Decisão do dono; não implementado | mobile/segurança | build 4.0 (§10.1) |
| Flag em produção | Decisão do dono; este roteiro só usa ensaio | produto | checklist §4 |

## 11. Registro de execução

| Data | Build/commit | Aparelho/OS | Leitor de tela | Responsável | Evidências | Bugs abertos |
|---|---|---|---|---|---|---|
| | | | | | | |

> A ausência de linha preenchida mantém **§9.1 (execução no aparelho), §9.2/§9.3 e §10 do checklist pendentes do
> dono**. Nenhum item deste roteiro foi executado na F1-T10-mobile (modo autônomo, 2026-12-02); a evidência desta
> tarefa é o E2E automatizado (**parcial** para §9.1) e o gate (§9.4), não o aparelho.

## 12. Referências

- Spec: `../organiza-ai-web/docs/specs/F1-T10-e2e-e-release.md` (§5 fora de escopo, §9/§10, checklist §9–§10).
- Checklist: `../organiza-ai-web/docs/financas/CHECKLIST-RELEASE-4.0.md` §9 (Mobile) e §10 (R14/gaps).
- Threat model: `docs/financas/THREAT-MODEL-MOBILE.md` (M2/M5/M8/M10, SM8/SM10/SM11/SM12/SM14, R14/RA5/RA6/RA7/RA8).
- Teste automatizado: `tests/financas-mvp-e2e.test.tsx`; gate `npm run verify`.
- Decisões desta tarefa: `docs/auto/DECISOES-F1.md` (D125–D129); progresso: `docs/PROGRESS.md`.
