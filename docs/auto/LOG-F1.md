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
