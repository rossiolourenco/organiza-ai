import { TipoLancamentoComum } from '../../types/financas';
import { corCategoriaValida } from './categorias';
import { formatarDataApi } from './data';

/**
 * Apresentação do resumo financeiro (`GET /api/financas/resumo`, F1-T08 §8).
 *
 * O servidor entrega todos os números prontos (ADR-0003): aqui só existem rótulos, sinal de **exibição** e
 * validação de estilo. Nenhuma soma, subtração, divisão, arredondamento ou conversão de moeda acontece neste
 * módulo.
 */

/** Rótulos dos tipos que aparecem em `proximasContas` (transferência/ajuste ficam fora do contrato). */
const ROTULOS_TIPO_RESUMO: Record<TipoLancamentoComum, string> = {
  RECEITA: 'Receita',
  DESPESA: 'Despesa',
};

/** Rótulo do tipo sem herdar protótipo: um valor inesperado nunca vira objeto/`toString`. */
export function rotuloDoTipoResumo(tipo: TipoLancamentoComum): string {
  return Object.prototype.hasOwnProperty.call(ROTULOS_TIPO_RESUMO, tipo)
    ? ROTULOS_TIPO_RESUMO[tipo] : '—';
}

/**
 * Sinal de **exibição** do valor de uma próxima conta (RN-012): receita `+`, despesa `-`.
 *
 * Não é aritmética: o valor continua positivo em centavos e só ganha o prefixo na tela, como na lista de
 * Lançamentos.
 */
export function sinalDoResumo(tipo: TipoLancamentoComum): '+' | '-' {
  return tipo === 'RECEITA' ? '+' : '-';
}

/**
 * Cor da categoria raiz para exibição: só `#RRGGBB` vira estilo; nula ou fora do contrato cai no neutro
 * da tela. A string crua nunca é aplicada como cor.
 */
export function corDoResumo(cor: string | null | undefined): string | null {
  return typeof cor === 'string' && corCategoriaValida(cor) ? cor : null;
}

/**
 * Período do mês em `dd/mm/aaaa a dd/mm/aaaa`, a partir do `mesInicio`/`mesFim` do servidor (mês civil do
 * `hoje`, RN-080). Data fora do calendário vira `—` — a tela nunca mostra a string crua.
 */
export function periodoDoResumo(mesInicio: string | null | undefined, mesFim: string | null | undefined): string {
  const inicio = formatarDataApi(mesInicio);
  const fim = formatarDataApi(mesFim);
  if (!inicio || !fim) return '—';
  return `${inicio} a ${fim}`;
}
