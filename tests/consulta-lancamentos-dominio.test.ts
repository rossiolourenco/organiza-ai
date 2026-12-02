import {
  errosDoFormulario, FILTROS_VAZIOS, filtrosAtivos, filtrosDoFormulario,
  formularioDosFiltros, MAX_TEXTO_BUSCA, normalizarTextoBusca, resumoDosFiltros,
} from '../src/domain/financas/consulta-lancamentos';
import {
  autorDoEvento, camposDoEvento, moedaDoEvento, rotuloOperacao, textoDoValor,
} from '../src/domain/financas/historico-lancamentos';
import {
  categoriasParaLote, itensDoLote, linhasSelecionaveis, MAX_ITENS_LOTE, naturezaDaSelecao,
  selecionarTodos,
} from '../src/domain/financas/lote-lancamentos';
import { LinhaFinanceira } from '../src/domain/financas/transferencias';
import {
  CategoriaFinanceira, ContaFinanceira, EventoHistoricoLancamento, LancamentoFinanceiro,
} from '../src/types/financas';

const GRUPO = '7b0d1e2a-4c3f-4a55-9b7e-2f8c1d0a6e44';

function lancamento(campos: Partial<LancamentoFinanceiro> = {}): LancamentoFinanceiro {
  return {
    id: 71,
    tipo: 'DESPESA',
    descricao: 'Almoço',
    valorCentavos: 4290,
    moeda: 'BRL',
    data: '2026-11-29',
    pagoEm: '2026-11-30',
    contaId: 12,
    categoriaId: 34,
    grupoTransferenciaId: null,
    direcaoTransferencia: null,
    direcaoAjuste: null,
    observacao: 'Restaurante',
    versao: 0,
    criadoEm: '2026-11-29T15:04:05.123456Z',
    atualizadoEm: '2026-11-29T15:04:05.123456Z',
    ...campos,
  };
}

function perna(direcao: 'SAIDA' | 'ENTRADA', campos: Partial<LancamentoFinanceiro> = {}) {
  return lancamento({
    id: direcao === 'SAIDA' ? 40 : 41,
    tipo: 'TRANSFERENCIA',
    descricao: 'Transferência',
    contaId: direcao === 'SAIDA' ? 12 : 13,
    categoriaId: null,
    grupoTransferenciaId: GRUPO,
    direcaoTransferencia: direcao,
    ...campos,
  });
}

function linha(lancamentos: LancamentoFinanceiro): LinhaFinanceira {
  return lancamentos.tipo === 'TRANSFERENCIA'
    ? { tipo: 'TRANSFERENCIA', transferencia: {
      chave: lancamentos.grupoTransferenciaId ?? `perna-${lancamentos.id}`,
      grupoId: lancamentos.grupoTransferenciaId,
      contaOrigemId: null,
      contaDestinoId: null,
      valorCentavos: lancamentos.valorCentavos,
      moeda: lancamentos.moeda,
      data: lancamentos.data,
      pagoEm: lancamentos.pagoEm,
      descricao: lancamentos.descricao,
      versao: lancamentos.versao,
      estado: 'parcial',
      pernaSaidaId: null,
      pernaEntradaId: null,
    } }
    : { tipo: 'LANCAMENTO', lancamento: lancamentos };
}

function conta(campos: Partial<ContaFinanceira> = {}): ContaFinanceira {
  return {
    id: 12,
    nome: 'Conta corrente',
    tipo: 'CORRENTE',
    saldoInicialCentavos: 0,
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
    id: 2,
    nome: 'Alimentação',
    natureza: 'DESPESA',
    categoriaPaiId: null,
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

describe('filtros da consulta', () => {
  it('normaliza o texto (NFC/trim) e recusa vazio ou acima do teto', () => {
    expect(normalizarTextoBusca('  Mercado  ')).toBe('Mercado');
    expect(normalizarTextoBusca('Almoço'.normalize('NFD'))).toBe('Almoço'.normalize('NFC'));
    expect(normalizarTextoBusca('   ')).toBeNull();
    expect(normalizarTextoBusca('')).toBeNull();
    expect(normalizarTextoBusca('a'.repeat(MAX_TEXTO_BUSCA))).toBe('a'.repeat(MAX_TEXTO_BUSCA));
    expect(normalizarTextoBusca('a'.repeat(MAX_TEXTO_BUSCA + 1))).toBeNull();
    expect(normalizarTextoBusca(null)).toBeNull();
  });

  it('valida o período e o texto com o nome do campo da API', () => {
    expect(errosDoFormulario({
      de: null, ate: null, contaId: null, categoriaId: null, status: null, tipo: null, texto: '',
    })).toEqual({});

    const invertido = errosDoFormulario({
      de: '2026-11-30', ate: '2026-11-01', contaId: null, categoriaId: null,
      status: null, tipo: null, texto: '',
    });
    expect(invertido.ate).toMatch(/igual ou posterior/);

    expect(errosDoFormulario({
      de: '31/11/2026', ate: '2026-11-30', contaId: null, categoriaId: null,
      status: null, tipo: null, texto: '',
    }).de).toMatch(/Data inválida/);
    expect(errosDoFormulario({
      de: null, ate: null, contaId: null, categoriaId: null, status: null, tipo: null,
      texto: 'a'.repeat(MAX_TEXTO_BUSCA + 1),
    }).texto).toMatch(/100 caracteres/);
  });

  it('converte o formulário em filtros e omite o que está vazio', () => {
    expect(filtrosDoFormulario({
      de: '2026-11-01', ate: null, contaId: 12, categoriaId: null, status: 'PAGO',
      tipo: 'DESPESA', texto: '  Mercado ',
    })).toEqual({
      de: '2026-11-01', ate: null, contaId: 12, categoriaId: null, status: 'PAGO',
      tipo: 'DESPESA', texto: 'Mercado',
    });
    expect(filtrosDoFormulario({
      de: null, ate: null, contaId: null, categoriaId: null, status: null, tipo: null, texto: '   ',
    })).toEqual(FILTROS_VAZIOS);
    expect(formularioDosFiltros(FILTROS_VAZIOS).texto).toBe('');
  });

  it('reconhece filtros ativos e resume o recorte com nomes', () => {
    expect(filtrosAtivos(FILTROS_VAZIOS)).toBe(false);
    expect(filtrosAtivos({ ...FILTROS_VAZIOS, texto: '   ' })).toBe(false);
    expect(filtrosAtivos({ ...FILTROS_VAZIOS, texto: 'mercado' })).toBe(true);
    expect(filtrosAtivos({ ...FILTROS_VAZIOS, de: '2026-11-01' })).toBe(true);

    const contas = [conta()];
    const categorias = [categoria({ id: 2 }), categoria({ id: 34, nome: 'Restaurante', categoriaPaiId: 2 })];
    const resumo = resumoDosFiltros({
      de: '2026-11-01', ate: '2026-11-30', contaId: 12, categoriaId: 34,
      status: 'PENDENTE', tipo: 'DESPESA', texto: 'mercado',
    }, contas, categorias);
    expect(resumo).toEqual([
      '01/11/2026 a 30/11/2026',
      'Conta: Conta corrente',
      'Categoria: Alimentação › Restaurante',
      'Status: Pendente',
      'Tipo: Despesa',
      'Busca: “mercado”',
    ]);
    expect(resumoDosFiltros({ ...FILTROS_VAZIOS, contaId: 99, categoriaId: 98 },
      contas, categorias)).toEqual(['Conta: #99', 'Categoria: #98']);
  });
});

describe('histórico de lançamento', () => {
  const evento = (campos: Partial<EventoHistoricoLancamento> = {}): EventoHistoricoLancamento => ({
    id: 902,
    ocorridoEm: '2026-11-30T12:00:00.123456Z',
    autorUsuarioId: 7,
    operacao: 'ALTERAR',
    antes: {
      id: 71, tipo: 'DESPESA', descricao: 'Almoço', valorCentavos: 4290, moeda: 'BRL',
      data: '2026-11-29', pagoEm: '2026-11-29', contaId: 12, categoriaId: 34, observacao: 'Restaurante',
    },
    depois: {
      id: 71, tipo: 'DESPESA', descricao: 'Almoço de equipe', valorCentavos: 5990, moeda: 'BRL',
      data: '2026-11-29', pagoEm: null, contaId: 12, categoriaId: 34, observacao: null,
    },
    ...campos,
  });

  it('rotula a operação e o autor sem expor nome de outra conta', () => {
    expect(rotuloOperacao('CRIAR')).toBe('Criado');
    expect(rotuloOperacao('alterar')).toBe('Alterado');
    expect(rotuloOperacao('EXCLUIR')).toBe('Excluído');
    expect(rotuloOperacao('PROMOVER')).toBe('PROMOVER');

    expect(autorDoEvento(evento({ autorUsuarioId: 7 }), 7)).toBe('Você');
    expect(autorDoEvento(evento({ autorUsuarioId: 8 }), 7)).toBe('Usuário #8');
    expect(autorDoEvento(evento({ autorUsuarioId: null }), 7)).toBe('Autor não disponível');
    expect(autorDoEvento(evento({ autorUsuarioId: 8 }), null)).toBe('Usuário #8');
  });

  it('mostra só o que mudou na alteração e o snapshot inteiro na criação/exclusão', () => {
    const alteracao = camposDoEvento(evento());
    expect(alteracao.map(campo => campo.campo)).toEqual(
      ['descricao', 'valorCentavos', 'pagoEm', 'observacao']);
    expect(alteracao[0]).toMatchObject({ antes: 'Almoço', depois: 'Almoço de equipe' });

    const criacao = camposDoEvento(evento({ operacao: 'CRIAR', antes: null }));
    // `null`/ausente não tem valor: o snapshot de criação só mostra os campos preenchidos (D201 do web).
    expect(criacao.map(campo => campo.campo)).toEqual([
      'tipo', 'descricao', 'valorCentavos', 'moeda', 'data', 'contaId', 'categoriaId',
    ]);
    expect(criacao.every(campo => campo.antes === null)).toBe(true);

    const exclusao = camposDoEvento(evento({ operacao: 'EXCLUIR', depois: null }));
    expect(exclusao.every(campo => campo.depois === null)).toBe(true);
    expect(camposDoEvento(evento({ operacao: 'FUTURA', antes: null }))).toHaveLength(
      camposDoEvento(evento({ operacao: 'CRIAR', antes: null })).length);
  });

  it('formata valores com a moeda do evento e usa — para nulo', () => {
    const alteracao = evento();
    expect(moedaDoEvento(alteracao)).toBe('BRL');
    expect(moedaDoEvento(evento({ antes: null, depois: null }))).toBeNull();

    expect(textoDoValor('valorCentavos', 5990, 'BRL')).toBe('R$ 59,90');
    expect(textoDoValor('valorCentavos', 5990, null)).toBe('—');
    expect(textoDoValor('valorCentavos', 5990.5, 'BRL')).toBe('—');
    expect(textoDoValor('data', '2026-11-29', 'BRL')).toBe('29/11/2026');
    expect(textoDoValor('pagoEm', null, 'BRL')).toBe('—');
    expect(textoDoValor('tipo', 'DESPESA', 'BRL')).toBe('Despesa');
    expect(textoDoValor('direcaoTransferencia', 'SAIDA', 'BRL')).toBe('Saída');
    expect(textoDoValor('contaId', 12, 'BRL')).toBe('#12');
    expect(textoDoValor('categoriaId', null, 'BRL')).toBe('—');
    expect(textoDoValor('descricao', 'Almoço', 'BRL')).toBe('Almoço');
    expect(textoDoValor('campoDesconhecido', { ip: '203.0.113.9' }, 'BRL')).toBe('—');
    expect(textoDoValor('tipo', 'DESCONHECIDO', 'BRL')).toBe('DESCONHECIDO');
  });
});

describe('seleção e lote de lançamentos', () => {
  it('só lançamentos simples são selecionáveis', () => {
    const linhas = [linha(lancamento({ id: 1 })), linha(perna('SAIDA')), linha(lancamento({ id: 2 }))];
    expect(linhasSelecionaveis(linhas).map(item => item.id)).toEqual([1, 2]);
  });

  it('seleciona todos com o teto de 100 e sinaliza excedente', () => {
    const linhas = Array.from({ length: 105 }, (_, i) => linha(lancamento({ id: i + 1 })));
    const { ids, excedeu } = selecionarTodos(linhas);
    expect(ids).toHaveLength(MAX_ITENS_LOTE);
    expect(ids[0]).toBe(1);
    expect(excedeu).toBe(true);
    expect(selecionarTodos(linhas.slice(0, 3))).toEqual({ ids: [1, 2, 3], excedeu: false });
  });

  it('só permite mudar categoria com uma natureza na seleção', () => {
    expect(naturezaDaSelecao([])).toBeNull();
    expect(naturezaDaSelecao([lancamento(), lancamento({ id: 72 })])).toBe('DESPESA');
    expect(naturezaDaSelecao([
      lancamento(), lancamento({ id: 72, tipo: 'RECEITA', categoriaId: 36 }),
    ])).toBeNull();
  });

  it('monta itens com a versão atual, na ordem da lista e com teto', () => {
    const lancamentos = [
      lancamento({ id: 71, versao: 2 }),
      perna('SAIDA', { id: 40 }),
      lancamento({ id: 72, versao: 0 }),
      lancamento({ id: 73, versao: 5 }),
    ];
    expect(itensDoLote(lancamentos, new Set([73, 71]))).toEqual([
      { id: 71, versao: 2 },
      { id: 73, versao: 5 },
    ]);
    expect(itensDoLote(lancamentos, new Set([71, 72, 73]), 2)).toEqual([
      { id: 71, versao: 2 },
      { id: 72, versao: 0 },
    ]);
  });

  it('oferece só categorias ativas da natureza', () => {
    const categorias = [
      categoria({ id: 2 }), categoria({ id: 3, nome: 'Arquivada', arquivada: true }),
      categoria({ id: 36, nome: 'Salário', natureza: 'RECEITA' }),
    ];
    expect(categoriasParaLote(categorias, 'DESPESA').map(item => item.id)).toEqual([2]);
    expect(categoriasParaLote(categorias, 'RECEITA').map(item => item.id)).toEqual([36]);
  });
});
