import {
  avisoSaldoInicial, caminhoCategoria, categoriasParaLancamento, contasParaLancamento,
  descricaoLancamentoValida, observacaoLancamentoValida, pagoEmValido, tipoLancamentoValido,
  VALOR_MAXIMO_CENTAVOS, valorLancamentoValido,
} from '../src/domain/financas/lancamentos';
import { CategoriaFinanceira, ContaFinanceira } from '../src/types/financas';

function conta(campos: Partial<ContaFinanceira> = {}): ContaFinanceira {
  return {
    id: 12,
    nome: 'Conta corrente',
    tipo: 'CORRENTE',
    saldoInicialCentavos: 100000,
    dataSaldoInicial: '2026-01-01',
    moeda: 'BRL',
    cor: null,
    icone: null,
    arquivada: false,
    arquivadoEm: null,
    versao: 0,
    criadoEm: '2026-11-29T15:04:05.123456Z',
    atualizadoEm: '2026-11-29T15:04:05.123456Z',
    ...campos,
  };
}

function categoria(campos: Partial<CategoriaFinanceira> = {}): CategoriaFinanceira {
  return {
    id: 34,
    nome: 'Restaurante',
    natureza: 'DESPESA',
    categoriaPaiId: 2,
    cor: null,
    icone: null,
    arquivada: false,
    arquivadoEm: null,
    versao: 0,
    criadoEm: '2026-11-29T15:04:05.123456Z',
    atualizadoEm: '2026-11-29T15:04:05.123456Z',
    ...campos,
  };
}

describe('tipo de lançamento', () => {
  it('aceita somente RECEITA e DESPESA', () => {
    expect(tipoLancamentoValido('RECEITA')).toBe(true);
    expect(tipoLancamentoValido('DESPESA')).toBe(true);
    for (const tipo of ['receita', 'TRANSFERENCIA', 'AJUSTE', '', null, 1]) {
      expect(tipoLancamentoValido(tipo)).toBe(false);
    }
  });
});

describe('validações de lançamento (espelho da borda)', () => {
  it('aceita descrição real em pt-BR e recusa vazio/invisível/HTML', () => {
    for (const descricao of ['Almoço', 'Salário de novembro', 'Mercado & cia', "D'Ávila"]) {
      expect(descricaoLancamentoValida(descricao)).toBe(true);
    }
    for (const descricao of [
      '', '   ', '\u00A0', '<b>Almoço</b>', 'Almoço\u0007', 'Almoço\u202E', '🚀',
    ]) {
      expect(descricaoLancamentoValida(descricao)).toBe(false);
    }
    expect(descricaoLancamentoValida('a'.repeat(200))).toBe(true);
    expect(descricaoLancamentoValida('a'.repeat(201))).toBe(false);
    expect(descricaoLancamentoValida(null)).toBe(false);
    expect(descricaoLancamentoValida(undefined)).toBe(false);
  });

  it('aceita observação opcional até 2000, com tab/LF/CR e sem invisível/HTML/controle', () => {
    for (const observacao of [null, undefined, '', 'Restaurante', 'Linha 1\nLinha 2',
      'a\tb\rc', 'a'.repeat(2000)]) {
      expect(observacaoLancamentoValida(observacao)).toBe(true);
    }
    for (const observacao of [
      'a'.repeat(2001), 'a\u0000b', 'a\u0007b', 'a\u007Fb', 'a\u009Fb', 'a\u202Eb', '<script>',
    ]) {
      expect(observacaoLancamentoValida(observacao)).toBe(false);
    }
  });

  it('aceita valor inteiro positivo até o teto de R$ 100 bi', () => {
    for (const valor of [1, 4290, 5990, VALOR_MAXIMO_CENTAVOS]) {
      expect(valorLancamentoValido(valor)).toBe(true);
    }
    for (const valor of [
      0, -1, -4290, 12.5, Number.NaN, Number.POSITIVE_INFINITY, '4290', null,
      VALOR_MAXIMO_CENTAVOS + 1, Number.MAX_SAFE_INTEGER,
    ]) {
      expect(valorLancamentoValido(valor)).toBe(false);
    }
  });

  it('pagoEm é nulo (pendente) ou data civil — sem regra de ordem com a competência', () => {
    expect(pagoEmValido(null)).toBe(true);
    expect(pagoEmValido('2026-11-29')).toBe(true);
    // Pagamento antecipado/atrasado em relação à `data` é legítimo (§8.2/D109): a função não recebe a data.
    expect(pagoEmValido('2025-01-01')).toBe(true);
    for (const valor of ['', '2026-02-30', '29/11/2026', '2026-11-29T10:00:00Z', 20261129, undefined]) {
      expect(pagoEmValido(valor)).toBe(false);
    }
  });
});

describe('aviso de RN-014', () => {
  it('avisa, com a data formatada, quando a competência é anterior ao saldo inicial', () => {
    expect(avisoSaldoInicial('2026-01-01', '2025-12-31')).toBe(
      'Esta data é anterior ao saldo inicial da conta (01/01/2026). '
      + 'O lançamento é aceito, mas não entra no saldo.',
    );
  });

  it('não avisa na data do saldo inicial, depois dela ou com data inválida', () => {
    expect(avisoSaldoInicial('2026-01-01', '2026-01-01')).toBeNull();
    expect(avisoSaldoInicial('2026-01-01', '2026-02-01')).toBeNull();
    expect(avisoSaldoInicial('2026-01-01', null)).toBeNull();
    expect(avisoSaldoInicial('data', '2026-01-01')).toBeNull();
    expect(avisoSaldoInicial(null, '2026-01-01')).toBeNull();
  });
});

describe('caminho da categoria', () => {
  const raiz = categoria({ id: 2, nome: 'Alimentação', categoriaPaiId: null });
  const filha = categoria({ id: 34, nome: 'Restaurante', categoriaPaiId: 2 });

  it('mostra raiz sozinha e "Raiz › Filha" na subcategoria', () => {
    expect(caminhoCategoria([raiz, filha], 2)).toBe('Alimentação');
    expect(caminhoCategoria([raiz, filha], 34)).toBe('Alimentação › Restaurante');
  });

  it('não inventa caminho quando a raiz ou a categoria não está na lista', () => {
    expect(caminhoCategoria([filha], 34)).toBe('Restaurante');
    expect(caminhoCategoria([raiz, filha], 99)).toBeNull();
    expect(caminhoCategoria([raiz, filha], null)).toBeNull();
  });
});

describe('opções do formulário (RF-09/RN-071)', () => {
  const ativa = conta({ id: 12 });
  const arquivada = conta({ id: 13, nome: 'Conta antiga', arquivada: true });

  it('oferece só contas ativas, mais a arquivada que o lançamento em edição já usa', () => {
    expect(contasParaLancamento([ativa, arquivada], null).map(item => item.id)).toEqual([12]);
    expect(contasParaLancamento([ativa, arquivada], 13).map(item => item.id)).toEqual([12, 13]);
    expect(contasParaLancamento([ativa, arquivada], 12).map(item => item.id)).toEqual([12]);
  });

  const despesaAtiva = categoria({ id: 34, nome: 'Restaurante' });
  const despesaArquivada = categoria({ id: 35, nome: 'Antiga', arquivada: true });
  const receita = categoria({ id: 36, nome: 'Salário', natureza: 'RECEITA', categoriaPaiId: null });

  it('filtra a categoria pela natureza do tipo e mantém só a arquivada do próprio lançamento', () => {
    expect(categoriasParaLancamento([despesaAtiva, despesaArquivada, receita], 'DESPESA', null)
      .map(item => item.id)).toEqual([34]);
    expect(categoriasParaLancamento([despesaAtiva, despesaArquivada, receita], 'DESPESA', 35)
      .map(item => item.id)).toEqual([34, 35]);
    expect(categoriasParaLancamento([despesaAtiva, despesaArquivada, receita], 'RECEITA', 35)
      .map(item => item.id)).toEqual([36]);
  });
});
