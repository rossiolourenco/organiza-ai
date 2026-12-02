import {
  ContaFinanceira,
  DirecaoTransferencia,
  LancamentoFinanceiro,
} from '../../types/financas';

/**
 * Consolidação das pernas de transferência para a lista (F1-T04-mobile, RF-03/D124).
 *
 * A API entrega cada perna como um lançamento `TRANSFERENCIA` com o mesmo `grupoTransferenciaId`; a tela
 * mostra **uma linha** por transferência, na posição da primeira perna na ordem do servidor
 * (`data desc`, `id desc`). Nenhum valor é recalculado nem somado: a linha usa os campos da perna
 * `SAIDA` (ou `ENTRADA`, se a saída faltar) e classifica o par (`completa`/`parcial`/`divergente`) —
 * nunca esconde a linha nem a trata como receita/despesa. Saldo e totais são do servidor (F1-T05).
 */

/** Estado do par na lista: `parcial` = falta uma direção; `divergente` = fora do par canônico (D143 do web). */
export type EstadoTransferencia = 'completa' | 'parcial' | 'divergente';

/** A transferência como a lista a exibe (a unidade, não a perna). */
export interface TransferenciaConsolidada {
  /** Chave estável da linha (`grupoId`; para uma perna sem grupo, o id da perna). */
  chave: string;
  grupoId: string | null;
  contaOrigemId: number | null;
  contaDestinoId: number | null;
  valorCentavos: number;
  moeda: string;
  data: string;
  pagoEm: string | null;
  descricao: string;
  versao: number;
  estado: EstadoTransferencia;
  /**
   * Ids das pernas `SAIDA`/`ENTRADA` carregadas (F1-T06): a tela abre o **histórico por perna**. Nulo quando a
   * direção não veio; nunca usado para editar/excluir (a unidade continua sendo o `grupoId`).
   */
  pernaSaidaId: number | null;
  pernaEntradaId: number | null;
}

/** Linha da lista: um lançamento comum ou uma transferência consolidada. */
export type LinhaFinanceira =
  | { tipo: 'LANCAMENTO'; lancamento: LancamentoFinanceiro }
  | { tipo: 'TRANSFERENCIA'; transferencia: TransferenciaConsolidada };

/** UUID do contrato (`grupo_transferencia_id` gerado pelo servidor). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `true` somente para um UUID canônico — o `grupoId` é interpolado na URL antes do `fetch`. */
export function uuidValido(valor: unknown): valor is string {
  return typeof valor === 'string' && UUID.test(valor);
}

/** `true` somente para as duas direções do contrato (`SAIDA`/`ENTRADA`). */
export function direcaoTransferenciaValida(valor: unknown): valor is DirecaoTransferencia {
  return valor === 'SAIDA' || valor === 'ENTRADA';
}

/**
 * Agrupa as pernas por `grupoTransferenciaId` preservando a ordem do servidor.
 *
 * Lançamentos comuns viram uma linha cada. A primeira perna de cada grupo vira a linha da transferência e
 * as demais são consumidas por ela; uma perna `TRANSFERENCIA` sem grupo vira uma linha incompleta (nunca
 * é exibida como receita/despesa). O servidor garante o par canônico (V012/serviço); o cliente não
 * recalcula nem corrige o que veio.
 */
export function agruparLancamentos(
  lancamentos: readonly LancamentoFinanceiro[],
): LinhaFinanceira[] {
  const grupos = new Map<string, LancamentoFinanceiro[]>();
  for (const lancamento of lancamentos) {
    const grupoId = lancamento.grupoTransferenciaId;
    if (lancamento.tipo !== 'TRANSFERENCIA' || !grupoId) continue;
    const pernas = grupos.get(grupoId);
    if (pernas) {
      pernas.push(lancamento);
    } else {
      grupos.set(grupoId, [lancamento]);
    }
  }

  const vistas = new Set<string>();
  const linhas: LinhaFinanceira[] = [];

  for (const lancamento of lancamentos) {
    if (lancamento.tipo !== 'TRANSFERENCIA') {
      linhas.push({ tipo: 'LANCAMENTO', lancamento });
      continue;
    }

    const grupoId = lancamento.grupoTransferenciaId;
    if (!grupoId) {
      linhas.push({ tipo: 'TRANSFERENCIA', transferencia: consolidar(null, [lancamento]) });
      continue;
    }
    if (vistas.has(grupoId)) continue;

    vistas.add(grupoId);
    linhas.push({
      tipo: 'TRANSFERENCIA',
      transferencia: consolidar(grupoId, grupos.get(grupoId) ?? [lancamento]),
    });
  }

  return linhas;
}

function consolidar(
  grupoId: string | null,
  pernas: readonly LancamentoFinanceiro[],
): TransferenciaConsolidada {
  const saida = pernas.find(perna => perna.direcaoTransferencia === 'SAIDA') ?? null;
  const entrada = pernas.find(perna => perna.direcaoTransferencia === 'ENTRADA') ?? null;
  const base = saida ?? entrada ?? pernas[0];

  return {
    chave: grupoId ?? `perna-${base.id}`,
    grupoId,
    contaOrigemId: saida?.contaId
      ?? (base.direcaoTransferencia === 'SAIDA' ? base.contaId : null),
    contaDestinoId: entrada?.contaId
      ?? (base.direcaoTransferencia === 'ENTRADA' ? base.contaId : null),
    valorCentavos: base.valorCentavos,
    moeda: base.moeda,
    data: base.data,
    pagoEm: base.pagoEm,
    descricao: base.descricao,
    versao: base.versao,
    estado: estadoDoPar(pernas, saida, entrada),
    pernaSaidaId: saida?.id ?? null,
    pernaEntradaId: entrada?.id ?? null,
  };
}

/**
 * `completa` exige exatamente as duas direções na mesma versão; sem uma direção é `parcial`; com as duas
 * mas fora do canônico (versão divergente ou perna repetida) é `divergente`. Só o par completo é editável
 * (RN-103/D143) — o cliente nunca escolhe uma versão.
 */
function estadoDoPar(
  pernas: readonly LancamentoFinanceiro[],
  saida: LancamentoFinanceiro | null,
  entrada: LancamentoFinanceiro | null,
): EstadoTransferencia {
  if (saida === null || entrada === null) return 'parcial';
  return pernas.length === 2 && saida.versao === entrada.versao ? 'completa' : 'divergente';
}

/**
 * Aviso da perna parcial (D134/D198): nunca afirma que o dado está corrompido nem manda procurar suporte.
 *
 * Com `temMais`, a outra perna pode estar na **próxima página** (o par pode ter sido cortado pelo cursor); sem
 * próxima página, ela pode estar **fora dos filtros aplicados**. Editar/excluir/histórico continuam desabilitados
 * até o par aparecer (a unidade é o `grupoId`); resolver a perna por `grupoId` exigiria rota nova (pendência).
 */
export function avisoTransferenciaParcial(haMaisPaginas: boolean): string {
  return haMaisPaginas
    ? 'Par incompleto: a outra perna pode estar na próxima página. '
      + 'Carregue mais lançamentos para completar o par.'
    : 'Par incompleto: a outra perna pode estar fora dos filtros aplicados. '
      + 'Ajuste os filtros ou recarregue a lista.';
}

/**
 * Contas oferecidas no formulário de transferência: só as ativas, **mais** as que a transferência em
 * edição já usa (RF-09/D77 — manter a histórica é permitido; trocar para uma arquivada é 409).
 */
export function contasParaTransferencia(
  contas: readonly ContaFinanceira[],
  ...idsEmUso: readonly (number | null | undefined)[]
): ContaFinanceira[] {
  return contas.filter(conta => !conta.arquivada || idsEmUso.includes(conta.id));
}

/**
 * Aviso informativo (não bloqueante) quando as contas escolhidas usam moedas diferentes; a autoridade é o
 * 422 `MOEDAS_DIFERENTES` do servidor (RN-005). Texto igual ao do web.
 */
export function avisoMoedasDiferentes(
  origem: ContaFinanceira | null | undefined,
  destino: ContaFinanceira | null | undefined,
): string | null {
  if (!origem || !destino || origem.moeda === destino.moeda) return null;
  return 'As contas escolhidas usam moedas diferentes. A transferência precisa ser entre contas da mesma moeda.';
}
