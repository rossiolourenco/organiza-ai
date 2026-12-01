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
