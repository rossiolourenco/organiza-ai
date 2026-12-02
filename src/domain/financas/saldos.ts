import { formatarCentavos, moedaValida } from './dinheiro';

/**
 * Formata um valor monetário vindo do servidor (`GET /api/financas/saldos` e `GET /api/financas/resumo`).
 *
 * O valor é sempre centavos inteiros + moeda (RN-001/RN-005) e chega calculado: aqui só há formatação
 * pt-BR, nenhuma soma/subtração/conversão (ADR-0003). Valor fora do intervalo seguro de `number` ou moeda
 * fora do contrato (não ISO 4217 de 2 casas) vira `—` — nunca um `R$` inventado, como no web (F1-T05 §13.6).
 */
export function formatarValorSaldo(centavos: number, moeda: string): string {
  if (!moedaValida(moeda)) return '—';
  try {
    return formatarCentavos(centavos, moeda);
  } catch {
    return '—';
  }
}
