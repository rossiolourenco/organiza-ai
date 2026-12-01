/**
 * Contrato das contas financeiras no cliente (spec F1-T01 §8.2).
 *
 * Tipos espelham o DTO da API: dinheiro sempre em centavos + moeda (ADR-0003), data de negócio em
 * `AAAA-MM-DD` (sem fuso) e `versao` para o controle otimista (RN-103). Nenhum cálculo acontece aqui.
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
