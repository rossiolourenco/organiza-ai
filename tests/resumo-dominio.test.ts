import {
  corDoResumo, periodoDoResumo, rotuloDoTipoResumo, sinalDoResumo,
} from '../src/domain/financas/resumo';

describe('dominio do resumo financeiro', () => {
  it('aceita so #RRGGBB como cor e cai no neutro (null) para nulo/invalido', () => {
    expect(corDoResumo('#AABBCC')).toBe('#AABBCC');
    expect(corDoResumo('#aabbcc')).toBe('#aabbcc');
    expect(corDoResumo(null)).toBeNull();
    expect(corDoResumo(undefined)).toBeNull();
    expect(corDoResumo('')).toBeNull();
    expect(corDoResumo('red')).toBeNull();
    expect(corDoResumo('rgb(1,2,3)')).toBeNull();
    expect(corDoResumo('#AABBCCDD')).toBeNull();
    expect(corDoResumo('#GGGGGG')).toBeNull();
  });

  it('mostra o sinal de exibicao pelo tipo (RN-012), sem aritmetica', () => {
    expect(sinalDoResumo('RECEITA')).toBe('+');
    expect(sinalDoResumo('DESPESA')).toBe('-');
  });

  it('rotula o tipo sem herdar prototipo', () => {
    expect(rotuloDoTipoResumo('RECEITA')).toBe('Receita');
    expect(rotuloDoTipoResumo('DESPESA')).toBe('Despesa');
    expect(rotuloDoTipoResumo('TRANSFERENCIA' as never)).toBe('—');
    expect(rotuloDoTipoResumo('toString' as never)).toBe('—');
  });

  it('monta o periodo do mes civil em pt-BR sem Date/fuso', () => {
    expect(periodoDoResumo('2026-11-01', '2026-11-30')).toBe('01/11/2026 a 30/11/2026');
    expect(periodoDoResumo('2028-02-01', '2028-02-29')).toBe('01/02/2028 a 29/02/2028');
    expect(periodoDoResumo('2026-12-01', '2026-12-31')).toBe('01/12/2026 a 31/12/2026');
  });

  it('mostra — para data fora do calendario ou ausente', () => {
    expect(periodoDoResumo('2026-02-30', '2026-03-01')).toBe('—');
    expect(periodoDoResumo(null, '2026-11-30')).toBe('—');
    expect(periodoDoResumo('2026-11-01', undefined)).toBe('—');
  });
});
