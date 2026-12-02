import {
  CategoriaFinanceira,
  ContaFinanceira,
  TipoLancamento,
  TipoLancamentoComum,
} from '../../types/financas';
import { dataApiValida, formatarDataApi } from './data';
import { invisiveisPresentes, nomeTextoValido } from './contas';

/**
 * Regras de UX dos lançamentos financeiros (F1-T03, RC-05/RN-014), espelhando a borda.
 *
 * A autoridade continua sendo o servidor; estas funções evitam uma ida à API para erro previsível,
 * alimentam o formulário e a lista e são usadas pelos testes. Nenhum valor financeiro é calculado
 * aqui: o lançamento guarda centavos **positivos** e o sinal vem do `tipo` (RN-012), só na exibição.
 */

/** Limite de `descricao` da API (`VARCHAR(200)`; RC-05). */
export const DESCRICAO_MAXIMA = 200;

/** Limite de `observacao` (RC-05). */
export const OBSERVACAO_MAXIMA = 2000;

/** Teto de negócio do lançamento: R$ 100 bilhões em centavos (`LimiteValorLancamento`). */
export const VALOR_MAXIMO_CENTAVOS = 10_000_000_000_000;

/** Controle C0/C1 exceto tab/LF/CR, que a observação aceita (RC-05). */
const CONTROLE_OBSERVACAO = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/;
const HTML = /[<>]/;

/** `true` somente para os dois tipos de lançamento criados/editados por esta tela. */
export function tipoLancamentoValido(valor: unknown): valor is TipoLancamentoComum {
  return valor === 'RECEITA' || valor === 'DESPESA';
}

/**
 * `true` para todo tipo exibido pela lista: receita, despesa, a perna de transferência (F1-T04) e o ajuste
 * de saldo (F1-T07). O ajuste é um lançamento com `direcaoAjuste` e sem categoria; a validação de combinação
 * fica no serviço (leitura estrita).
 */
export function tipoLancamentoFinanceiroValido(valor: unknown): valor is TipoLancamento {
  return tipoLancamentoValido(valor) || valor === 'TRANSFERENCIA' || valor === 'AJUSTE';
}

/** Descrição: mesma defesa de texto das contas/categorias, com o limite de 200 da borda (RC-05). */
export function descricaoLancamentoValida(descricao: string | null | undefined): boolean {
  return nomeTextoValido(descricao, DESCRICAO_MAXIMA);
}

/**
 * Observação opcional: até 2000 caracteres, sem controle (exceto `\n`/`\t`/`\r`), invisíveis ou
 * `<`/`>` — o texto volta cru para o cliente e não pode virar HTML (RC-05). Vazio/nulo é aceito.
 */
export function observacaoLancamentoValida(
  observacao: string | null | undefined,
): boolean {
  if (observacao === null || observacao === undefined || observacao === '') return true;
  if (typeof observacao !== 'string' || observacao.length > OBSERVACAO_MAXIMA) return false;
  return !CONTROLE_OBSERVACAO.test(observacao)
    && !invisiveisPresentes(observacao)
    && !HTML.test(observacao);
}

/** `valorCentavos` do lançamento: inteiro, positivo e até o teto de negócio (RC-05/CA-limite). */
export function valorLancamentoValido(valor: unknown): valor is number {
  return typeof valor === 'number'
    && Number.isInteger(valor)
    && valor > 0
    && valor <= VALOR_MAXIMO_CENTAVOS;
}

/**
 * `pagoEm`: nulo (pendente) ou data civil. **Não** há relação obrigatória com `data` — pagamento
 * antecipado/atrasado é legítimo (§8.2/D109 do web); a regra de saldo (RN-014) é do servidor.
 */
export function pagoEmValido(valor: unknown): valor is string | null {
  return valor === null || (typeof valor === 'string' && dataApiValida(valor));
}

/**
 * Aviso da RN-014: lançamento com `data` anterior à `dataSaldoInicial` da conta é aceito, mas não
 * entra no saldo (F1-T05). A comparação é lexicográfica em `AAAA-MM-DD` (datas civis válidas, sem
 * `Date`/fuso) e o aviso **não bloqueia** o envio. Mesmo texto do web (D110/D116).
 */
export function avisoSaldoInicial(
  dataSaldoInicial: string | null | undefined,
  data: string | null | undefined,
): string | null {
  const inicio = typeof dataSaldoInicial === 'string' ? dataSaldoInicial : '';
  const competencia = typeof data === 'string' ? data : '';
  if (!dataApiValida(inicio) || !dataApiValida(competencia)) return null;
  if (competencia >= inicio) return null;
  const formatada = formatarDataApi(inicio) ?? inicio;
  return `Esta data é anterior ao saldo inicial da conta (${formatada}). `
    + 'O lançamento é aceito, mas não entra no saldo.';
}

/**
 * Caminho da categoria para a lista e o formulário: `Raiz › Filha` na categoria filha, o nome na
 * raiz. Quando a raiz não está na lista carregada, devolve só o nome da filha — nunca inventa um
 * caminho nem navega por dado que a resposta não trouxe.
 */
export function caminhoCategoria(
  categorias: readonly CategoriaFinanceira[],
  categoriaId: number | null | undefined,
): string | null {
  if (typeof categoriaId !== 'number') return null;
  const categoria = categorias.find(item => item.id === categoriaId);
  if (!categoria) return null;
  if (categoria.categoriaPaiId === null) return categoria.nome;
  const raiz = categorias.find(item => item.id === categoria.categoriaPaiId);
  return raiz ? `${raiz.nome} › ${categoria.nome}` : categoria.nome;
}

/**
 * Contas oferecidas no formulário: só as ativas, **mais** a arquivada que o lançamento em edição já
 * usa (RF-09 — manter a já usada é permitido; trocar para uma arquivada é 409).
 */
export function contasParaLancamento(
  contas: readonly ContaFinanceira[],
  contaAtualId: number | null | undefined,
): ContaFinanceira[] {
  return contas.filter(conta => !conta.arquivada || conta.id === contaAtualId);
}

/**
 * Categorias oferecidas no formulário: as da natureza do tipo, ativas, **mais** a arquivada que o
 * lançamento em edição já usa (RF-09/RN-071). Raiz ou filha são aceitas; o caminho fica no rótulo.
 */
export function categoriasParaLancamento(
  categorias: readonly CategoriaFinanceira[],
  tipo: TipoLancamentoComum,
  categoriaAtualId: number | null | undefined,
): CategoriaFinanceira[] {
  return categorias.filter(categoria => categoria.natureza === tipo
    && (!categoria.arquivada || categoria.id === categoriaAtualId));
}
