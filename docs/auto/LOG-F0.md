# Log — Fase F0 (partes `-mobile` do app `organiza-ai`)

> Registro do orquestrador `/auto-fase F0` no modo Desktop (seção "Modo autônomo" do `AGENTS.md`).
> Branch local: `fase/F0`. Cada parte é feita por um subagente `executor` com contexto limpo, revisada por
> `reviewer` (+ `security-auditor` nas de risco) e fechada com gate `npm run verify` e commit local.
> Decisões em `docs/auto/DECISOES-F0.md`; roadmap e PROGRESS do web são atualizados sem commit.

## F0-T04-mobile — seletor de módulo Tarefas | Finanças ✅ (2026-11-29)

- **Risco:** sim (navegação e telas existentes de Tarefas, contrato `GET /api/modulos`, sessão/preferência local).
- **Spec:** `../organiza-ai-web/docs/specs/F0-T04-seletor-de-modulo.md` (Aprovada; §9, RF-01..RF-09, RC-01..RC-08,
  CA-mobile, §10). ADR-0003 do app.
- **Commits:** `06f6822` (entrega), `27ae0af` (rodada 1 de revisão/auditoria), `efc5546` (rodada 2 / ajustes finais).
- **Entregue:** `src/services/financas.ts` (`modulos()` com Bearer e 5 s + `lerModulos` puro), `ModuloProvider`
  (leitura única por sessão, falha fechada, 401 encerra sessão, preferência `organiza-modulo-ativo`),
  `ModuloSeletor` (cabeçalho do Início, selecionado pela rota, rótulo de grupo), `FinancasPlaceholder`,
  `app/(main)/financas/` com abas Resumo | Lançamentos | + | Planejar | Perfil (Perfil reaproveita `ProfileScreen`),
  guard para `/home` com a flag desligada e carregamento neutro. `request()` ganhou `timeoutMs` opcional (10 s
  default) e `Screen`/`AppHeader` ganharam `headerExtra` (aditivos).
- **Revisão:** `reviewer` aprovado com ressalvas na 1ª rodada (médios em leitura única, corrida da preferência,
  estado selecionado e acessibilidade) e **aprovado** na 2ª; `security-auditor` **sem achado bloqueante/alto** nas
  duas rodadas (401 só com o token da própria sessão, sem loop; rota não habilita módulo; nenhum dado financeiro
  em `AsyncStorage`).
- **Limitações aceitas:** Perfil dentro de Finanças sem seletor/"Voltar" próprios (volta pela aba Resumo; tocar
  `ProfileScreen` afetaria Tarefas — ADR-0003, D38) e UX do `replace` em cold start por deep link (D40).
- **Gate:** `npm run verify` full **verde** (rodado pelo orquestrador): dev-standards na tag, versão, typecheck,
  lint, **85 testes / 16 suítes** e export Web/iOS/Android.
- **Pendência do dono:** upgrade do Expo SDK (advisories de DoS, P0 do 3.4) — **não** executado nesta parte
  (critério de escalonamento; ver O1). Sem dependência nova, sem migration, sem cálculo financeiro.
- **Registro no web:** `docs/financas/ROADMAP-4.0.md` F0-T04 ✅ e `docs/PROGRESS.md` com a entrada da `-mobile`
  (sem commit no `organiza-ai-web`).

## F0-T08-mobile — dinheiro, data e Problem Details ✅ (2026-11-29)

- **Risco:** sim (dinheiro/centavos e leitura de erro do servidor).
- **Spec:** `../organiza-ai-web/docs/specs/F0-T08-dinheiro-e-data.md` (Aprovada; RF/RC/CA, §5, §9 mobile).
  Implementação web usada como referência de semântica.
- **Commits:** `b14ea6b` (entrega) e `b1cbdc7` (rodada 1 de revisão/auditoria + regressões).
  O executor ficou **sem `shell`** nesta sessão: eu rodei typecheck/lint/test/verify e fiz os commits.
- **Entregue:** `src/domain/financas/{dinheiro,data,problema-api}.ts`; `src/services/problem-details.ts` (parser
  genérico de Problem Details, único, sem acoplar `api.ts` ao módulo Finanças); `CampoDinheiro`/`CampoData` em
  `src/features/financas/`; `ApiError.code/campos` e `request()` lendo `message`/`code`/`errors[]` **só em 4xx**
  (5xx/3xx/rede genéricos, `detail` nunca lido).
- **Revisão:** rodada 1 **reprovada** por 2 bugs altos — selecionar tudo + digitar no `CampoDinheiro` virava
  colagem (valor 100×) e o primeiro Backspace no `CampoData` apagava texto/modelo. Corrigidos com classificação
  por edição de 1 caractere + `onSelectionChange` e ref `valorEmitido`. Rodada 2 **aprovada**; `security-auditor`
  **sem bloqueante/alto** nas duas rodadas.
- **Gate:** `npm run verify` full **verde** pelo orquestrador — **172 testes / 21 suítes**, typecheck, lint e
  export Web/iOS/Android.
- **Residuais (não bloqueantes, para F1/F0-T09):** corpo de 5xx ainda lido por completo em `request()`; teto de
  itens inválidos em `errors[]`; `code`/`campos` também em 401/403/404; `normalizeServer` morto aceitando HTTP/IP;
  moeda sem allowlist (paridade com o web); sem pinning (R14).
- **Registro no web:** `docs/financas/ROADMAP-4.0.md` F0-T08 ✅ e `docs/PROGRESS.md` com a `-mobile` (sem commit).

## F0-T09-mobile — assinatura da seção Mobile do threat model ✅ (2026-11-29)

- **Risco:** não (documentação; nenhum código de produção alterado).
- **Spec:** `../organiza-ai-web/docs/specs/F0-T09-threat-model.md` (RF-09/RF-10, RC-02..RC-05, CA7/CA8); documento
  revisado: `../organiza-ai-web/docs/financas/THREAT-MODEL.md` §8.
- **Commits:** `4c56f67` (assinatura), `2278608` (correções após a auditoria) e `d88ba88` (precisão final).
- **Entregue:** `docs/financas/THREAT-MODEL-MOBILE.md` — M1–M10 reclassificados contra o código/testes (nenhum
  `Mitigado` sem prova; M1/M10 `Parcial`), SM1–SM14, riscos aceitos R14 + RA1–RA7 com "revisar em", lacunas de
  teste com fase dona, itens do dono e regra de manutenção. `LEIA-ME.md` indexa o documento.
- **Revisão/auditoria:** `reviewer` aprovado com ressalvas nas duas rodadas; `security-auditor` deu **achado alto**
  na rodada 1 (M1 `Mitigado` falso para 401 em chamadas diretas) — resolvido tornando a assinatura verdadeira
  (M1/M10 → `Parcial`, SM10–SM14) e, na rodada 2, **sem achado bloqueante/alto**. A correção do **código** (401 nas
  chamadas diretas, backup do token, caches locais/LGPD, guarda de build) ficou com F1-T01-mobile/3.4/LGPD.
- **Gate:** `npm run verify` full **verde** pelo orquestrador nos três commits — 21 suítes/172 testes, typecheck,
  lint e export Web/iOS/Android.
- **Limitação registrada:** o §8 do `THREAT-MODEL.md` do web continua marcado como pendente; o dono deve linkar
  `docs/financas/THREAT-MODEL-MOBILE.md`, ratificar a linha R14 ("Não — F0-T09-mobile" × "Sim (aceito)") e fazer a
  revisão humana antes do release 4.0.
- **Registro no web:** `docs/financas/ROADMAP-4.0.md` F0-T09 ✅ e `docs/PROGRESS.md` com a `-mobile` (sem commit).

## Fim da fase F0 (app)

As três partes `-mobile` da Fase 0 (F0-T04, F0-T08 e F0-T09) estão concluídas na branch `fase/F0`: **172 testes** e
`npm run verify` full verdes; nenhum arquivo protegido (`AGENTS.md`, `opencode.json*`, `.opencode/`, `.github/`,
`package.json`, `app.json`, `eas.json`, `.env`) foi alterado e nenhum push/PR/merge foi feito pelo agente.
