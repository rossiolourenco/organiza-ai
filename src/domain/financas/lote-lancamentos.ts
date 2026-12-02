import {
  CategoriaFinanceira, ItemAcaoLoteLancamento, LancamentoFinanceiro, NaturezaCategoria,
} from '../../types/financas';
import { LinhaFinanceira } from './transferencias';

/**
 * Seleção e corpo das ações em lote de lançamentos (F1-T06-mobile, RF-033).
 *
 * A unidade do lote é o lançamento **simples**: a transferência é um par (`grupoTransferenciaId`) editado/excluído
 * pela rota própria e o ajuste tem rota própria (`/ajustes/{id}`) — os dois ficam fora da seleção (D198/D235). O
 * teto de 100 é o mesmo do contrato; a `versao` de cada item é a lida na consulta e é a barreira contra
 * reaplicação (não há `Idempotency-Key` no lote).
 */

/** Teto de itens por ação em lote (spec F1-T06 §8.4). */
export const MAX_ITENS_LOTE = 100;

/** Lançamentos simples carregados, na ordem do servidor — os únicos selecionáveis. */
export function linhasSelecionaveis(
  linhas: readonly LinhaFinanceira[],
): LancamentoFinanceiro[] {
  return linhas
    .filter((linha): linha is { tipo: 'LANCAMENTO'; lancamento: LancamentoFinanceiro } =>
      linha.tipo === 'LANCAMENTO')
    .map(linha => linha.lancamento)
    .filter(lancamento => lancamento.tipo === 'RECEITA' || lancamento.tipo === 'DESPESA');
}

/** "Selecionar todos" com teto: devolve os primeiros `limite` ids e se havia mais lançamentos simples. */
export function selecionarTodos(
  linhas: readonly LinhaFinanceira[],
  limite = MAX_ITENS_LOTE,
): { ids: number[]; excedeu: boolean } {
  const selecionaveis = linhasSelecionaveis(linhas);
  return {
    ids: selecionaveis.slice(0, limite).map(lancamento => lancamento.id),
    excedeu: selecionaveis.length > limite,
  };
}

/**
 * Natureza única da seleção, para `MUDAR_CATEGORIA` (`RECEITA` ou `DESPESA`).
 *
 * Devolve `null` quando a seleção está vazia ou mistura naturezas: não existe categoria única que sirva a receita e
 * despesa ao mesmo tempo, então o app desabilita a ação em vez de enviar um lote que nasce 422 (D199 do web).
 */
export function naturezaDaSelecao(
  lancamentos: readonly LancamentoFinanceiro[],
): NaturezaCategoria | null {
  let natureza: NaturezaCategoria | null = null;
  for (const lancamento of lancamentos) {
    if (lancamento.tipo !== 'RECEITA' && lancamento.tipo !== 'DESPESA') return null;
    if (natureza === null) natureza = lancamento.tipo;
    else if (natureza !== lancamento.tipo) return null;
  }
  return natureza;
}

/**
 * Corpo `itens[{id, versao}]` na ordem da lista, só com ids selecionados e ainda carregados.
 *
 * A versão vem sempre do item atual (nunca de uma cópia da seleção) e o teto é aplicado de novo aqui — defesa em
 * profundidade contra um estado de seleção acima de 100. Transferência/ajuste nunca entram (D198/D235).
 */
export function itensDoLote(
  lancamentos: readonly LancamentoFinanceiro[],
  selecionados: ReadonlySet<number>,
  limite = MAX_ITENS_LOTE,
): ItemAcaoLoteLancamento[] {
  const itens: ItemAcaoLoteLancamento[] = [];
  for (const lancamento of lancamentos) {
    if (itens.length >= limite) break;
    if (!selecionados.has(lancamento.id)) continue;
    if (lancamento.tipo !== 'RECEITA' && lancamento.tipo !== 'DESPESA') continue;
    itens.push({ id: lancamento.id, versao: lancamento.versao });
  }
  return itens;
}

/**
 * Categorias oferecidas em `MUDAR_CATEGORIA`: **ativas** e da natureza única da seleção (RF-09/D199).
 *
 * Arquivadas ficam de fora — o servidor responderia 409 `CATEGORIA_ARQUIVADA`; o app evita o erro previsível sem
 * esconder o motivo (a UI explica quando não há categoria disponível).
 */
export function categoriasParaLote(
  categorias: readonly CategoriaFinanceira[],
  natureza: NaturezaCategoria,
): CategoriaFinanceira[] {
  return categorias.filter(categoria => categoria.natureza === natureza && !categoria.arquivada);
}
