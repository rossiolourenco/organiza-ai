/**
 * Contrato das contas e categorias financeiras no cliente (specs F1-T01 §8.2 e F1-T02 §8.2).
 *
 * Tipos espelham o DTO da API: dinheiro sempre em centavos + moeda (ADR-0003), data de negócio em
 * `AAAA-MM-DD` (sem fuso) e `versao` para o controle otimista (RN-103). Categoria não guarda valor
 * nem moeda. Nenhum cálculo acontece aqui.
 */

/** Tipos aceitos pela API (`TipoConta` no backend, `CHECK` da V009). */
export type TipoConta = 'CORRENTE' | 'POUPANCA' | 'CARTEIRA' | 'INVESTIMENTO' | 'OUTRA';

export const TIPOS_CONTA: readonly TipoConta[] = [
  'CORRENTE',
  'POUPANCA',
  'CARTEIRA',
  'INVESTIMENTO',
  'OUTRA',
];

export const ROTULOS_TIPO: Record<TipoConta, string> = {
  CORRENTE: 'Conta corrente',
  POUPANCA: 'Poupança',
  CARTEIRA: 'Carteira',
  INVESTIMENTO: 'Investimento',
  OUTRA: 'Outra',
};

/** Resposta de `GET/POST/PUT /api/financas/contas` — a entidade nunca é exposta diretamente pela API. */
export interface ContaFinanceira {
  id: number;
  nome: string;
  tipo: TipoConta;
  saldoInicialCentavos: number;
  dataSaldoInicial: string;
  moeda: string;
  cor: string | null;
  icone: string | null;
  arquivada: boolean;
  arquivadoEm: string | null;
  versao: number;
  criadoEm: string;
  atualizadoEm: string;
}

/**
 * Corpo do `POST /api/financas/contas`.
 *
 * `moeda` é omitida: o servidor usa a moeda do espaço (RF-10) e recusa divergente com 422.
 */
export interface ContaFinanceiraCriacao {
  nome: string;
  tipo: TipoConta;
  saldoInicialCentavos: number;
  dataSaldoInicial: string;
  cor: string | null;
  icone: string | null;
}

/** Corpo do `PUT /api/financas/contas/{id}`: substituição completa + a versão lida pelo cliente (RN-103). */
export interface ContaFinanceiraAtualizacao extends ContaFinanceiraCriacao {
  versao: number;
}

/* -------------------------------- categorias ------------------------------ */

/** Naturezas aceitas pela API (`NaturezaCategoria` no backend, `CHECK` da V010). */
export type NaturezaCategoria = 'RECEITA' | 'DESPESA';

/** Ordem de exibição das seções: despesa primeiro (uso mais frequente no dia a dia). */
export const NATUREZAS_CATEGORIA: readonly NaturezaCategoria[] = ['DESPESA', 'RECEITA'];

export const ROTULOS_NATUREZA: Record<NaturezaCategoria, string> = {
  DESPESA: 'Despesa',
  RECEITA: 'Receita',
};

/**
 * Resposta de `GET/POST/PUT /api/financas/categorias` (spec F1-T02 §8.2).
 *
 * A lista da API é **plana** e ordenada por natureza, raiz e nome; o agrupamento em dois níveis é
 * feito na tela. `categoriaPaiId` nulo é raiz; `versao` é a devolvida no `PUT` (RN-103). Nenhum
 * valor monetário existe aqui: categoria não guarda saldo nem moeda (RN-001/RN-005 não se aplicam).
 */
export interface CategoriaFinanceira {
  id: number;
  nome: string;
  natureza: NaturezaCategoria;
  categoriaPaiId: number | null;
  cor: string | null;
  icone: string | null;
  arquivada: boolean;
  arquivadoEm: string | null;
  versao: number;
  criadoEm: string;
  atualizadoEm: string;
}

/** Corpo do `POST /api/financas/categorias`; `categoriaPaiId` ausente/nulo cria uma raiz (RC-03). */
export interface CategoriaFinanceiraCriacao {
  nome: string;
  natureza: NaturezaCategoria;
  categoriaPaiId: number | null;
  cor: string | null;
  icone: string | null;
}

/**
 * Corpo do `PUT /api/financas/categorias/{id}`: só o que a tela substitui (nome/cor/ícone) + a
 * `versao` lida.
 *
 * `natureza` e `categoriaPaiId` são **omitidos** de propósito (RC-04): a API os aceita opcionais e,
 * se presentes, exige o mesmo valor atual; omitir elimina o 400 de `categoriaPaiId: null` numa
 * filha e não altera nada (decisão D20, mesma do D63 do web).
 */
export interface CategoriaFinanceiraAtualizacao {
  nome: string;
  cor: string | null;
  icone: string | null;
  versao: number;
}

/* ------------------------------- lançamentos ------------------------------ */

/** Tipos criados/editados por `/financas/lancamentos` (`CHECK` da V011 + D123). */
export type TipoLancamentoComum = 'RECEITA' | 'DESPESA';

/**
 * Tipos devolvidos por `GET /api/financas/lancamentos`: `TRANSFERENCIA` é perna de um par (V012/D124) e
 * `AJUSTE` é o lançamento de correção de saldo com rota própria (V013/F1-T07).
 */
export type TipoLancamento = TipoLancamentoComum | 'TRANSFERENCIA' | 'AJUSTE';

/** Direção da perna de transferência: `SAIDA` na origem e `ENTRADA` no destino (RN-020). */
export type DirecaoTransferencia = 'SAIDA' | 'ENTRADA';

/** Direção do ajuste: `POSITIVO` soma ao saldo (entrada) e `NEGATIVO` subtrai (saída) — RN-012. */
export type DirecaoAjuste = 'POSITIVO' | 'NEGATIVO';

/** Ordem de exibição no formulário: entrada primeiro (correção mais comum), como o web (D233/D238). */
export const DIRECOES_AJUSTE: readonly DirecaoAjuste[] = ['POSITIVO', 'NEGATIVO'];

export const ROTULOS_DIRECAO_AJUSTE: Record<DirecaoAjuste, string> = {
  POSITIVO: 'Entrada',
  NEGATIVO: 'Saída',
};

/** Ordem de exibição no formulário: despesa primeiro (uso mais frequente no dia a dia). */
export const TIPOS_LANCAMENTO: readonly TipoLancamentoComum[] = ['DESPESA', 'RECEITA'];

export const ROTULOS_TIPO_LANCAMENTO: Record<TipoLancamento, string> = {
  DESPESA: 'Despesa',
  RECEITA: 'Receita',
  TRANSFERENCIA: 'Transferência',
  AJUSTE: 'Ajuste de saldo',
};

/**
 * Resposta de `GET/POST/PUT /api/financas/lancamentos` (specs F1-T03 §8.2 e F1-T04 §8).
 *
 * O valor é sempre **positivo** em centavos com a moeda da conta: o sinal vem do `tipo` (RN-012) e é
 * aplicado só na exibição. `pagoEm` nulo = pendente; não existe booleano `pago` (D75/D109 do web).
 * Numa perna de `TRANSFERENCIA` a categoria é nula e o par é identificado por `grupoTransferenciaId` +
 * `direcaoTransferencia`; fora de transferência os dois campos são nulos (ADR-0003/D124). Num `AJUSTE` a
 * categoria também é nula e o sinal vem de `direcaoAjuste` (`POSITIVO`/`NEGATIVO`), nunca de valor negativo
 * gravado (RN-012/F1-T07).
 */
export interface LancamentoFinanceiro {
  id: number;
  tipo: TipoLancamento;
  descricao: string;
  valorCentavos: number;
  moeda: string;
  data: string;
  pagoEm: string | null;
  contaId: number;
  categoriaId: number | null;
  grupoTransferenciaId: string | null;
  direcaoTransferencia: DirecaoTransferencia | null;
  direcaoAjuste: DirecaoAjuste | null;
  observacao: string | null;
  versao: number;
  criadoEm: string;
  atualizadoEm: string;
}

/**
 * Corpo do `POST /api/financas/lancamentos`.
 *
 * `moeda` é omitida: a API usa a da conta (RN-005/RC-06) e devolve 422 se enviada divergente. Não há
 * relação obrigatória entre `data` e `pagoEm` (pagamento antecipado/atrasado é legítimo).
 */
export interface LancamentoFinanceiroCriacao {
  tipo: TipoLancamentoComum;
  descricao: string;
  valorCentavos: number;
  data: string;
  pagoEm: string | null;
  contaId: number;
  categoriaId: number;
  observacao: string | null;
}

/** Corpo do `PUT /api/financas/lancamentos/{id}`: substituição completa + a versão lida (RN-103). */
export interface LancamentoFinanceiroAtualizacao extends LancamentoFinanceiroCriacao {
  versao: number;
}

/* -------------------------------- ajustes --------------------------------- */

/**
 * Corpo do `POST /api/financas/ajustes` (spec F1-T07 §8.2/D234).
 *
 * A magnitude é sempre positiva em centavos e o sinal vem de `direcao` (`POSITIVO` = entrada,
 * `NEGATIVO` = saída). Não há categoria (RF-014.2) nem `moeda` (ausente = moeda da conta). `pagoEm` nulo é
 * pendente; preenchido, entra no realizado a partir da data (RN-010/RN-011).
 */
export interface AjusteSaldoCriacao {
  direcao: DirecaoAjuste;
  descricao: string;
  valorCentavos: number;
  data: string;
  pagoEm: string | null;
  contaId: number;
  observacao: string | null;
}

/** Corpo do `PUT /api/financas/ajustes/{id}`: substituição completa + a versão lida (RN-103). */
export interface AjusteSaldoAtualizacao extends AjusteSaldoCriacao {
  versao: number;
}

/* ---------------------- consulta, histórico e lote ---------------------- */

/** Filtro de status da consulta (spec F1-T06 §8.2): pago (`pagoEm`) ou pendente (`pagoEm` nulo). */
export type StatusLancamento = 'PAGO' | 'PENDENTE';

/** Ordem de exibição nos filtros: o mais comum no dia a dia primeiro. */
export const STATUS_LANCAMENTO: readonly StatusLancamento[] = ['PENDENTE', 'PAGO'];

export const ROTULOS_STATUS_LANCAMENTO: Record<StatusLancamento, string> = {
  PENDENTE: 'Pendente',
  PAGO: 'Pago',
};

/**
 * Filtros combináveis da consulta (spec F1-T06 §8.2).
 *
 * `de`/`ate` são datas civis inclusivas; `categoriaId` de uma raiz inclui as filhas no servidor; `texto` busca
 * descrição **ou** observação (NFC/`strip`, sem *fold* de acento) e é o único filtro que não pode viver em URL/
 * storage de tela alheia — aqui ele fica só em memória. Nenhum filtro muda valor/saldo.
 */
export interface FiltrosLancamentos {
  de: string | null;
  ate: string | null;
  contaId: number | null;
  categoriaId: number | null;
  status: StatusLancamento | null;
  tipo: TipoLancamento | null;
  texto: string | null;
}

/**
 * Página da consulta (`GET /api/financas/lancamentos/consulta`).
 *
 * `itens` é o mesmo DTO da F1-T03; `proximoCursor` é **opaco** (devolvido como veio, válido para os mesmos
 * filtros) e `temMais` vem do `limite + 1` do servidor — nunca há `total`/`COUNT` para somar no cliente.
 */
export interface ConsultaLancamentosResposta {
  itens: LancamentoFinanceiro[];
  proximoCursor: string | null;
  temMais: boolean;
}

/**
 * Snapshot de um lançamento na trilha (`antes`/`depois` do histórico).
 *
 * Os campos são `unknown` de propósito: o JSON da auditoria é histórico e pode evoluir; a tela só formata os
 * campos que conhece e ignora o resto (inclusive `ip`/`userAgent`, que a rota nunca devolve por contrato).
 */
export interface DadosLancamentoHistorico {
  [campo: string]: unknown;
}

/** Evento do histórico (`GET /api/financas/lancamentos/{id}/historico`), sem IP/UA (spec F1-T06 §8.3). */
export interface EventoHistoricoLancamento {
  id: number;
  ocorridoEm: string;
  autorUsuarioId: number | null;
  operacao: string;
  antes: DadosLancamentoHistorico | null;
  depois: DadosLancamentoHistorico | null;
}

/** Página do histórico, em `id desc` (mais recente primeiro) com cursor opaco. */
export interface HistoricoLancamentoResposta {
  itens: EventoHistoricoLancamento[];
  proximoCursor: string | null;
  temMais: boolean;
}

/** Ações atômicas do lote (`POST /api/financas/lancamentos/acoes-em-lote`), spec F1-T06 §8.4. */
export type AcaoLoteLancamento = 'MARCAR_PAGO' | 'MARCAR_PENDENTE' | 'MUDAR_CATEGORIA' | 'EXCLUIR';

/** Item do lote com a `versao` lida na consulta (RN-103 — a versão é a barreira, não há Idempotency-Key). */
export interface ItemAcaoLoteLancamento {
  id: number;
  versao: number;
}

/** Corpo do lote: `pagoEm` só em `MARCAR_PAGO` e `categoriaId` só em `MUDAR_CATEGORIA`. */
export interface AcaoLoteLancamentoRequisicao {
  acao: AcaoLoteLancamento;
  pagoEm?: string;
  categoriaId?: number;
  itens: ItemAcaoLoteLancamento[];
}

/** Resposta do lote; o cliente recarrega a consulta para ver as versões novas. */
export interface AcaoLoteLancamentoResposta {
  afetados: number;
}

/* ------------------------------ transferências ----------------------------- */

/**
 * Resposta de `POST/PUT /api/financas/transferencias` (spec F1-T04 §8): a visão da **unidade** (as duas
 * pernas), não de uma linha. O `grupoId` é o identificador público devolvido no `PUT`/`DELETE`; o valor é
 * inteiro de centavos + moeda e `pagoEm` nulo é pendente. Nenhum id de perna é exposto.
 */
export interface TransferenciaFinanceira {
  grupoId: string;
  contaOrigemId: number;
  contaDestinoId: number;
  valorCentavos: number;
  moeda: string;
  data: string;
  pagoEm: string | null;
  descricao: string;
  versao: number;
}

/**
 * Corpo do `POST /api/financas/transferencias`.
 *
 * `moeda` fica de fora (a API usa a da conta e recusa divergente), `observacao` não faz parte da
 * transferência e `versao` só existe no `PUT` (D135 do web).
 */
export interface TransferenciaCriacao {
  contaOrigemId: number;
  contaDestinoId: number;
  valorCentavos: number;
  data: string;
  pagoEm: string | null;
  descricao: string;
}

/** Corpo do `PUT /api/financas/transferencias/{grupoId}`: o mesmo da criação + a versão das duas pernas (RN-103). */
export interface TransferenciaAtualizacao extends TransferenciaCriacao {
  versao: number;
}

/* ---------------------------------- saldos --------------------------------- */

/**
 * Saldo de uma conta em `GET /api/financas/saldos` (spec F1-T05 §8.2).
 *
 * `saldoRealizadoCentavos` é o realizado na data pedida (RN-010) e `saldoPrevistoCentavos` o previsto na
 * mesma data, ancorado no realizado de hoje (RN-011). Os valores chegam prontos do servidor (ADR-0003):
 * o cliente só formata centavos + `moeda` e nunca soma, subtrai ou converte.
 */
export interface ContaSaldo {
  contaId: number;
  nome: string;
  tipo: TipoConta;
  moeda: string;
  arquivada: boolean;
  saldoInicialCentavos: number;
  dataSaldoInicial: string;
  saldoRealizadoCentavos: number;
  saldoPrevistoCentavos: number;
}

/**
 * Resposta de `GET /api/financas/saldos` (spec F1-T05 §8.2).
 *
 * `hoje` é o dia no fuso do espaço e `data` a referência efetivamente usada (pedida ou o próprio hoje),
 * devolvidos pelo servidor para o cliente não inferir fuso (RN-080). Os totais somam **exatamente** as
 * contas devolvidas: por padrão as arquivadas ficam fora (RN-015) e, com `incluirArquivadas=true`, entram
 * na lista e no total. Nenhum total é recalculado aqui.
 */
export interface SaldosDoEspaco {
  hoje: string;
  data: string;
  moeda: string;
  contas: ContaSaldo[];
  totalRealizadoCentavos: number;
  totalPrevistoCentavos: number;
}

/**
 * Parâmetros opcionais de `GET /api/financas/saldos`.
 *
 * `data` ausente/nula/vazia deixa o servidor usar o "hoje" do fuso do espaço (RN-080) — o cliente nunca
 * envia a data do aparelho como "hoje". `incluirArquivadas` (padrão `false`) liga a RN-015.
 */
export interface SaldosConsulta {
  data?: string | null;
  incluirArquivadas?: boolean;
}

/* --------------------------------- resumo --------------------------------- */

/**
 * Despesa do mês agrupada pela categoria raiz (`despesasPorCategoria[]`, RN-060/RN-070).
 *
 * `centavos` é a soma da raiz **e** das filhas no mês, na moeda do resumo; chega calculada do servidor
 * (ADR-0003). `cor` é `#RRGGBB` da raiz ou nula quando a categoria não tem cor — a tela só aplica o
 * valor quando passa na validação do contrato (nunca a string crua como estilo).
 */
export interface DespesaPorCategoria {
  categoriaId: number;
  nome: string;
  cor: string | null;
  centavos: number;
}

/**
 * Lançamento pendente futuro listado em `proximasContas[]` (limite 10, `data asc, id asc`).
 *
 * É um lançamento de receita/despesa com `pagoEm` nulo e `data >= hoje`, não a entidade de contas a
 * pagar/lembretes da F2-T09. `contaId`/`categoriaId` e os nomes podem vir nulos (ou omitidos) no DTO; a
 * tela trata os dois casos sem gerar filtro/valor inventado. O sinal de exibição vem do `tipo`.
 */
export interface ProximaConta {
  id: number;
  tipo: TipoLancamentoComum;
  descricao: string;
  valorCentavos: number;
  moeda: string;
  data: string;
  contaId: number | null;
  contaNome: string | null;
  categoriaId: number | null;
  categoriaNome: string | null;
}

/**
 * Resposta de `GET /api/financas/resumo` (spec F1-T08 §8).
 *
 * `saldoTotalCentavos` é o realizado de hoje das contas **ativas** (RN-010/RN-015); as arquivadas
 * aparecem em `saldoArquivadasCentavos`, **fora** do total (RN-015/D243). `saldoPrevistoFimMesCentavos` é
 * o previsto no fim do mês civil do `hoje` (RN-011). `receitasMesCentavos`/`despesasMesCentavos` são a
 * competência do mês (pagas e pendentes, só receita/despesa) e `resultadoMesCentavos` = receitas −
 * despesas, calculado no servidor e podendo ser negativo. Nenhum valor é somado, subtraído ou convertido
 * no cliente: os campos são exibidos como vieram; a `moeda` do topo vale para todos os `*Centavos`.
 */
export interface ResumoFinanceiro {
  hoje: string;
  mesInicio: string;
  mesFim: string;
  moeda: string;
  saldoTotalCentavos: number;
  saldoArquivadasCentavos: number;
  saldoPrevistoFimMesCentavos: number;
  receitasMesCentavos: number;
  despesasMesCentavos: number;
  resultadoMesCentavos: number;
  despesasPorCategoria: DespesaPorCategoria[];
  proximasContas: ProximaConta[];
}
