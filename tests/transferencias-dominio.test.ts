import {
  agruparLancamentos, avisoMoedasDiferentes, avisoTransferenciaParcial, contasParaTransferencia,
  direcaoTransferenciaValida, uuidValido,
} from '../src/domain/financas/transferencias';
import {
  ContaFinanceira, LancamentoFinanceiro, TipoLancamento,
} from '../src/types/financas';

const GRUPO = '7b0d1e2a-4c3f-4a55-9b7e-2f8c1d0a6e44';

function lancamento(campos: Partial<LancamentoFinanceiro> = {}): LancamentoFinanceiro {
  return {
    id: 71,
    tipo: 'DESPESA',
    descricao: 'Almoço',
    valorCentavos: 4290,
    moeda: 'BRL',
    data: '2026-12-05',
    pagoEm: '2026-12-05',
    contaId: 12,
    categoriaId: 34,
    grupoTransferenciaId: null,
    direcaoTransferencia: null,
    direcaoAjuste: null,
    observacao: null,
    versao: 0,
    criadoEm: '2026-11-29T15:04:05.123456Z',
    atualizadoEm: '2026-11-29T15:04:05.123456Z',
    ...campos,
  };
}

function perna(
  direcao: 'SAIDA' | 'ENTRADA',
  contaId: number,
  campos: Partial<LancamentoFinanceiro> = {},
): LancamentoFinanceiro {
  return lancamento({
    id: direcao === 'SAIDA' ? 40 : 41,
    tipo: 'TRANSFERENCIA' as TipoLancamento,
    descricao: 'Transferência',
    valorCentavos: 50000,
    pagoEm: '2026-12-05',
    contaId,
    categoriaId: null,
    grupoTransferenciaId: GRUPO,
    direcaoTransferencia: direcao,
    ...campos,
  });
}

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

describe('UUID e direção do contrato', () => {
  it('aceita só UUID canônico e as duas direções', () => {
    expect(uuidValido(GRUPO)).toBe(true);
    expect(uuidValido(GRUPO.toUpperCase())).toBe(true);
    for (const invalido of ['', '123', 'nao-e-uuid', `${GRUPO}/x`, null, 1]) {
      expect(uuidValido(invalido)).toBe(false);
    }
    expect(direcaoTransferenciaValida('SAIDA')).toBe(true);
    expect(direcaoTransferenciaValida('ENTRADA')).toBe(true);
    for (const invalido of ['saida', 'ENTRADA ', null, 1]) {
      expect(direcaoTransferenciaValida(invalido)).toBe(false);
    }
  });
});

describe('agruparLancamentos', () => {
  it('consolida as duas pernas em uma linha na posição da primeira perna do servidor', () => {
    const almoco = lancamento({ id: 70 });
    const salario = lancamento({ id: 72, tipo: 'RECEITA', categoriaId: 36 });
    const entrada = perna('ENTRADA', 13, { id: 41 });
    const saida = perna('SAIDA', 12, { id: 40 });

    const linhas = agruparLancamentos([almoco, entrada, salario, saida]);

    expect(linhas.map(linha => linha.tipo)).toEqual([
      'LANCAMENTO', 'TRANSFERENCIA', 'LANCAMENTO',
    ]);
    const transferencia = linhas[1];
    if (transferencia.tipo !== 'TRANSFERENCIA') throw new Error('linha esperada');
    expect(transferencia.transferencia).toEqual({
      chave: GRUPO,
      grupoId: GRUPO,
      contaOrigemId: 12,
      contaDestinoId: 13,
      valorCentavos: 50000,
      moeda: 'BRL',
      data: '2026-12-05',
      pagoEm: '2026-12-05',
      descricao: 'Transferência',
      versao: 0,
      estado: 'completa',
      pernaSaidaId: 40,
      pernaEntradaId: 41,
    });
  });

  it('cada perna aparece uma única vez (mesmo com a ordem invertida)', () => {
    const entrada = perna('ENTRADA', 13);
    const saida = perna('SAIDA', 12);
    const linhas = agruparLancamentos([saida, entrada]);

    expect(linhas).toHaveLength(1);
    // A posição é a da primeira perna encontrada na lista do servidor.
    expect(linhas[0].tipo).toBe('TRANSFERENCIA');
    expect(agruparLancamentos([entrada, saida])).toHaveLength(1);
    expect(agruparLancamentos([saida, entrada, saida])[0]).toMatchObject({
      transferencia: { estado: 'divergente' },
    });
  });

  it('marca como parcial a perna que veio sozinha e a perna sem grupo', () => {
    const soSaida = perna('SAIDA', 12);
    const [linha] = agruparLancamentos([soSaida]);
    if (linha.tipo !== 'TRANSFERENCIA') throw new Error('linha esperada');
    expect(linha.transferencia).toMatchObject({
      contaOrigemId: 12, contaDestinoId: null, estado: 'parcial',
    });

    const semGrupo = perna('ENTRADA', 13, { grupoTransferenciaId: null, id: 99 });
    const [solta] = agruparLancamentos([semGrupo]);
    if (solta.tipo !== 'TRANSFERENCIA') throw new Error('linha esperada');
    expect(solta.transferencia).toMatchObject({
      chave: 'perna-99', grupoId: null, contaOrigemId: null, contaDestinoId: 13,
      estado: 'parcial',
    });
  });

  it('classifica como divergente o par com versões diferentes', () => {
    const saida = perna('SAIDA', 12, { versao: 0 });
    const entrada = perna('ENTRADA', 13, { versao: 1 });
    const [linha] = agruparLancamentos([saida, entrada]);
    if (linha.tipo !== 'TRANSFERENCIA') throw new Error('linha esperada');
    expect(linha.transferencia.estado).toBe('divergente');
  });

  it('nunca transforma perna de transferência em receita/despesa', () => {
    const linhas = agruparLancamentos([perna('SAIDA', 12)]);
    expect(linhas.every(linha => linha.tipo === 'TRANSFERENCIA')).toBe(true);
  });

  it('explica a perna parcial pela próxima página ou pelos filtros, nunca por suporte', () => {
    const comMais = avisoTransferenciaParcial(true);
    expect(comMais).toContain('pode estar na próxima página');
    expect(comMais).toContain('Carregue mais lançamentos');
    expect(comMais).not.toMatch(/suporte/i);

    const semMais = avisoTransferenciaParcial(false);
    expect(semMais).toContain('pode estar fora dos filtros aplicados');
    expect(semMais).toContain('Ajuste os filtros');
    expect(semMais).not.toMatch(/suporte/i);
  });
});

describe('formulário de transferência', () => {
  it('oferece só contas ativas, mais as arquivadas que a edição já usa', () => {
    const corrente = conta({ id: 12 });
    const poupanca = conta({ id: 13, nome: 'Poupança' });
    const antiga = conta({ id: 14, nome: 'Conta antiga', arquivada: true });
    const naoUsada = conta({ id: 15, nome: 'Conta arquivada', arquivada: true });
    const contas = [corrente, poupanca, antiga, naoUsada];

    expect(contasParaTransferencia(contas).map(item => item.id)).toEqual([12, 13]);
    expect(contasParaTransferencia(contas, 14, 12).map(item => item.id)).toEqual([12, 13, 14]);
  });

  it('avisa quando as contas usam moedas diferentes (o servidor decide)', () => {
    const corrente = conta({ moeda: 'BRL' });
    const dolar = conta({ id: 13, moeda: 'USD' });
    expect(avisoMoedasDiferentes(corrente, conta({ id: 13 }))).toBeNull();
    expect(avisoMoedasDiferentes(corrente, dolar)).toBe(
      'As contas escolhidas usam moedas diferentes. '
      + 'A transferência precisa ser entre contas da mesma moeda.');
    expect(avisoMoedasDiferentes(null, dolar)).toBeNull();
  });
});
