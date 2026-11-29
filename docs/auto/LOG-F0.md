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
