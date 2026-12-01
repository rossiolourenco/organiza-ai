import { formatarValorSaldo } from '../src/domain/financas/saldos';

describe('formatarValorSaldo', () => {
  it('formata centavos em pt-BR com a moeda do servidor, inclusive zero e negativo', () => {
    expect(formatarValorSaldo(124900, 'BRL')).toBe('R$ 1.249,00');
    expect(formatarValorSaldo(0, 'BRL')).toBe('R$ 0,00');
    expect(formatarValorSaldo(-5000, 'BRL')).toBe('-R$ 50,00');
    expect(formatarValorSaldo(1, 'USD')).toBe('US$ 0,01');
  });

  it('devolve — para valor fora do contrato, sem inventar R$', () => {
    // Só alcançáveis por resposta corrompida (o serviço valida antes); defesa em profundidade (D177 do web).
    expect(formatarValorSaldo(Number.MAX_SAFE_INTEGER + 1, 'BRL')).toBe('—');
    expect(formatarValorSaldo(12.5, 'BRL')).toBe('—');
    expect(formatarValorSaldo(100, 'brl')).toBe('—');
    expect(formatarValorSaldo(100, 'JPY')).toBe('—');
    expect(formatarValorSaldo(100, '')).toBe('—');
  });
});
