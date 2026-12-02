import {
  ajusteForaDoLote, direcaoAjusteValida, nomeDoRegistro, rotuloDaDirecaoAjuste,
  rotuloDoAjuste, sinalDoLancamento,
} from '../src/domain/financas/ajustes';
import {
  camposDoEvento, textoDoValor,
} from '../src/domain/financas/historico-lancamentos';
import {
  itensDoLote, linhasSelecionaveis, naturezaDaSelecao, selecionarTodos,
} from '../src/domain/financas/lote-lancamentos';
import { agruparLancamentos } from '../src/domain/financas/transferencias';
import { EventoHistoricoLancamento, LancamentoFinanceiro } from '../src/types/financas';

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
    versao: 2,
    criadoEm: '2026-11-29T15:04:05.123456Z',
    atualizadoEm: '2026-11-29T15:04:05.123456Z',
    ...campos,
  };
}

const ajustePositivo = lancamento({
  id: 99, tipo: 'AJUSTE', descricao: 'Correção do saldo inicial', valorCentavos: 5000,
  categoriaId: null, direcaoAjuste: 'POSITIVO',
});
const ajusteNegativo = lancamento({
  id: 100, tipo: 'AJUSTE', descricao: 'Saque esquecido', valorCentavos: 5000,
  categoriaId: null, direcaoAjuste: 'NEGATIVO',
});

describe('ajustes — direção, sinal e rótulos', () => {
  it('aceita apenas POSITIVO/NEGATIVO', () => {
    expect(direcaoAjusteValida('POSITIVO')).toBe(true);
    expect(direcaoAjusteValida('NEGATIVO')).toBe(true);
    for (const invalido of ['ENTRADA', 'SAIDA', null, undefined, 1, '']) {
      expect(direcaoAjusteValida(invalido)).toBe(false);
    }
  });

  it('deriva o sinal de exibição do tipo/direção, sem aritmética', () => {
    expect(sinalDoLancamento(lancamento({ tipo: 'RECEITA' }))).toBe('+');
    expect(sinalDoLancamento(lancamento({ tipo: 'DESPESA' }))).toBe('-');
    expect(sinalDoLancamento(ajustePositivo)).toBe('+');
    expect(sinalDoLancamento(ajusteNegativo)).toBe('-');
    expect(sinalDoLancamento(lancamento({ tipo: 'AJUSTE', direcaoAjuste: null }))).toBeNull();
    expect(sinalDoLancamento(lancamento({
      tipo: 'TRANSFERENCIA', categoriaId: null, direcaoTransferencia: 'SAIDA',
    }))).toBeNull();
  });

  it('rotula o ajuste pela direção e mantém o tipo neutro quando ela falta', () => {
    expect(rotuloDoAjuste('POSITIVO')).toBe('Ajuste de entrada');
    expect(rotuloDoAjuste('NEGATIVO')).toBe('Ajuste de saída');
    expect(rotuloDoAjuste(null)).toBe('Ajuste de saldo');
    expect(rotuloDaDirecaoAjuste('POSITIVO')).toBe('Entrada');
    expect(rotuloDaDirecaoAjuste('NEGATIVO')).toBe('Saída');
    expect(nomeDoRegistro(ajustePositivo)).toBe('ajuste');
    expect(nomeDoRegistro(lancamento())).toBe('lançamento');
    expect(ajusteForaDoLote(ajustePositivo)).toBe(true);
    expect(ajusteForaDoLote(lancamento())).toBe(false);
  });
});

describe('ajustes — lista e lote', () => {
  it('a lista trata o ajuste como linha própria (não consolida como transferência)', () => {
    const linhas = agruparLancamentos([lancamento(), ajustePositivo, ajusteNegativo]);
    expect(linhas).toHaveLength(3);
    expect(linhas.every(linha => linha.tipo === 'LANCAMENTO')).toBe(true);
  });

  it('ajuste fica fora da seleção, do "selecionar todos" e do corpo do lote', () => {
    const comum = lancamento();
    const linhas = agruparLancamentos([comum, ajustePositivo, ajusteNegativo]);
    expect(linhasSelecionaveis(linhas).map(item => item.id)).toEqual([71]);
    expect(selecionarTodos(linhas)).toEqual({ ids: [71], excedeu: false });
    expect(naturezaDaSelecao([comum])).toBe('DESPESA');
    expect(naturezaDaSelecao([ajustePositivo])).toBeNull();
    // Defesa em profundidade: mesmo com o id do ajuste no conjunto, o lote só leva lançamento simples.
    expect(itensDoLote([comum, ajustePositivo, ajusteNegativo], new Set([71, 99, 100])))
      .toEqual([{ id: 71, versao: 2 }]);
  });
});

describe('ajustes — histórico', () => {
  it('mostra "Direção do ajuste" e traduz POSITIVO/NEGATIVO', () => {
    expect(textoDoValor('direcaoAjuste', 'POSITIVO', 'BRL')).toBe('Entrada');
    expect(textoDoValor('direcaoAjuste', 'NEGATIVO', 'BRL')).toBe('Saída');
    expect(textoDoValor('direcaoAjuste', null, 'BRL')).toBe('—');
    expect(textoDoValor('direcaoAjuste', 'LADO', 'BRL')).toBe('LADO');
  });

  it('inclui a direção nos campos antes/depois quando ela existe', () => {
    const evento: EventoHistoricoLancamento = {
      id: 902,
      ocorridoEm: '2026-11-30T12:00:00.123456Z',
      autorUsuarioId: 7,
      operacao: 'ALTERAR',
      antes: {
        id: 99, tipo: 'AJUSTE', direcaoAjuste: 'POSITIVO', descricao: 'Correção',
        valorCentavos: 5000, moeda: 'BRL', data: '2026-12-05', pagoEm: '2026-12-05',
        contaId: 12, categoriaId: null, versao: 0,
        ip: '203.0.113.9', userAgent: 'curl/8',
      },
      depois: {
        id: 99, tipo: 'AJUSTE', direcaoAjuste: 'NEGATIVO', descricao: 'Correção',
        valorCentavos: 5000, moeda: 'BRL', data: '2026-12-05', pagoEm: '2026-12-05',
        contaId: 12, categoriaId: null, versao: 1,
      },
    };
    const campos = camposDoEvento(evento);
    expect(campos.map(campo => campo.campo)).toEqual(['direcaoAjuste']);
    expect(campos[0]).toEqual({
      campo: 'direcaoAjuste', rotulo: 'Direção do ajuste', antes: 'POSITIVO', depois: 'NEGATIVO',
    });
    expect(campos.some(campo => campo.campo === 'ip' || campo.campo === 'userAgent')).toBe(false);
  });
});
