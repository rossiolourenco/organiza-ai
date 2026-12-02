import {
  DirecaoAjuste, LancamentoFinanceiro, ROTULOS_DIRECAO_AJUSTE,
} from '../../types/financas';

/**
 * Regras de exibição do ajuste de saldo (F1-T07-mobile, RF-014/RN-012).
 *
 * O ajuste é um lançamento sem categoria cuja magnitude é sempre **positiva**; o sinal vem de
 * `direcaoAjuste` (`POSITIVO` = entrada/soma, `NEGATIVO` = saída/subtrai) e é aplicado **só na exibição**.
 * Nenhum saldo, total ou valor é calculado aqui — a autoridade é o servidor (ADR-0003/D153).
 */

/** `true` somente para as duas direções do contrato. */
export function direcaoAjusteValida(valor: unknown): valor is DirecaoAjuste {
  return valor === 'POSITIVO' || valor === 'NEGATIVO';
}

/**
 * Sinal de exibição do lançamento: `+` para receita/ajuste positivo, `-` para despesa/ajuste negativo e
 * `null` para transferência ou ajuste sem direção. É rótulo de direção, nunca aritmética.
 */
export function sinalDoLancamento(
  lancamento: Pick<LancamentoFinanceiro, 'tipo' | 'direcaoAjuste'>,
): '+' | '-' | null {
  if (lancamento.tipo === 'RECEITA') return '+';
  if (lancamento.tipo === 'DESPESA') return '-';
  if (lancamento.tipo !== 'AJUSTE') return null;
  if (lancamento.direcaoAjuste === 'POSITIVO') return '+';
  if (lancamento.direcaoAjuste === 'NEGATIVO') return '-';
  return null;
}

/** Rótulo do ajuste na lista: direção no nome; sem direção, o tipo neutro (“Ajuste de saldo”, D242 do web). */
export function rotuloDoAjuste(direcao: DirecaoAjuste | null | undefined): string {
  if (direcao === 'POSITIVO') return 'Ajuste de entrada';
  if (direcao === 'NEGATIVO') return 'Ajuste de saída';
  return 'Ajuste de saldo';
}

/** Rótulo curto da direção (“Entrada”/“Saída”), usado no formulário e no histórico. */
export function rotuloDaDirecaoAjuste(direcao: DirecaoAjuste): string {
  return ROTULOS_DIRECAO_AJUSTE[direcao];
}

/** Nome genérico do registro nos textos acessíveis (“ajuste” ou “lançamento”). */
export function nomeDoRegistro(
  lancamento: Pick<LancamentoFinanceiro, 'tipo'>,
): 'ajuste' | 'lançamento' {
  return lancamento.tipo === 'AJUSTE' ? 'ajuste' : 'lançamento';
}

/** `true` quando o item é um ajuste e, por isso, fica fora do lote (D235). */
export function ajusteForaDoLote(
  lancamento: Pick<LancamentoFinanceiro, 'tipo'>,
): boolean {
  return lancamento.tipo === 'AJUSTE';
}
