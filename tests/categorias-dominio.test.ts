import {
  agruparCategorias, arquivadaComMesmoNome, categoriaPaiIdValido, corCategoriaValida,
  iconeCategoriaValido, naturezaCategoriaValida, NOME_MAXIMO_CATEGORIA, nomeCategoriaValido,
  nomeComparavel, resumoSubcategorias,
} from '../src/domain/financas/categorias';
import { CategoriaFinanceira } from '../src/types/financas';

function categoria(campos: Partial<CategoriaFinanceira>): CategoriaFinanceira {
  return {
    id: 1,
    nome: 'Moradia',
    natureza: 'DESPESA',
    categoriaPaiId: null,
    cor: '#B45309',
    icone: 'home',
    arquivada: false,
    arquivadoEm: null,
    versao: 0,
    criadoEm: '2026-11-29T15:04:05.123456Z',
    atualizadoEm: '2026-11-29T15:04:05.123456Z',
    ...campos,
  };
}

describe('validações de categoria (espelho da borda F1-T02)', () => {
  it('aceita nomes reais até 60 e recusa vazio/invisível/HTML', () => {
    for (const nome of ['Mercado', 'Alimentação', 'Plano de saúde', "D'Ávila", 'Casa 2']) {
      expect(nomeCategoriaValido(nome)).toBe(true);
    }
    for (const nome of ['', '   ', '\u00A0', '<categoria>', 'categoria\u0007', 'categoria\u202E', '🚀']) {
      expect(nomeCategoriaValido(nome)).toBe(false);
    }
    expect(nomeCategoriaValido('a'.repeat(NOME_MAXIMO_CATEGORIA))).toBe(true);
    expect(nomeCategoriaValido('a'.repeat(NOME_MAXIMO_CATEGORIA + 1))).toBe(false);
    expect(nomeCategoriaValido(null)).toBe(false);
    expect(nomeCategoriaValido(undefined)).toBe(false);
    expect(NOME_MAXIMO_CATEGORIA).toBe(60);
  });

  it('aceita somente as duas naturezas do contrato', () => {
    expect(naturezaCategoriaValida('DESPESA')).toBe(true);
    expect(naturezaCategoriaValida('RECEITA')).toBe(true);
    for (const valor of ['despesa', 'RECEITAS', '', null, 1]) {
      expect(naturezaCategoriaValida(valor)).toBe(false);
    }
  });

  it('aceita pai nulo ou inteiro positivo seguro', () => {
    expect(categoriaPaiIdValido(null)).toBe(true);
    expect(categoriaPaiIdValido(1)).toBe(true);
    expect(categoriaPaiIdValido(Number.MAX_SAFE_INTEGER)).toBe(true);
    for (const valor of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '1', undefined]) {
      expect(categoriaPaiIdValido(valor)).toBe(false);
    }
  });

  it('reusa a regra de cor e ícone do contrato', () => {
    expect(corCategoriaValida(null)).toBe(true);
    expect(corCategoriaValida('#DC2626')).toBe(true);
    expect(corCategoriaValida('red')).toBe(false);
    expect(iconeCategoriaValido(null)).toBe(true);
    expect(iconeCategoriaValido('utensils')).toBe(true);
    expect(iconeCategoriaValido('Utensils')).toBe(false);
  });
});

describe('nomeComparavel / arquivadaComMesmoNome', () => {
  it('compara NFC + trim, sensível a caixa', () => {
    expect(nomeComparavel('  Alimenta\u0063\u0327a\u0303o  ')).toBe('Alimentação');
    const lista = [
      categoria({ id: 2, nome: 'Outros', arquivada: true }),
      categoria({ id: 3, nome: 'Transporte' }),
    ];
    const nivel = { natureza: 'DESPESA' as const, categoriaPaiId: null };
    expect(arquivadaComMesmoNome(lista, nivel, ' Outros ')).toBe(true);
    expect(arquivadaComMesmoNome(lista, nivel, 'outros')).toBe(false);
    expect(arquivadaComMesmoNome(lista, nivel, 'Transporte')).toBe(false);
    expect(arquivadaComMesmoNome(lista, { ...nivel, categoriaPaiId: 7 }, 'Outros')).toBe(false);
    expect(arquivadaComMesmoNome(lista, { ...nivel, natureza: 'RECEITA' }, 'Outros')).toBe(false);
    expect(arquivadaComMesmoNome(lista, nivel, '   ')).toBe(false);
  });
});

describe('agruparCategorias', () => {
  const moradia = categoria({ id: 1, nome: 'Moradia' });
  const mercado = categoria({ id: 2, nome: 'Mercado', categoriaPaiId: 1, cor: null, icone: null });
  const aluguel = categoria({
    id: 3, nome: 'Aluguel', categoriaPaiId: 1, arquivada: true,
    arquivadoEm: '2026-12-01T10:00:00Z',
  });
  const antiga = categoria({
    id: 4, nome: 'Moradia antiga', arquivada: true, arquivadoEm: '2026-12-01T10:00:00Z',
  });
  const salario = categoria({ id: 5, nome: 'Salário', natureza: 'RECEITA', cor: '#16A34A',
    icone: 'wallet' });

  it('monta despesa → receita com raízes e filhas na ordem do servidor', () => {
    const secoes = agruparCategorias([salario, moradia, mercado, aluguel]);
    expect(secoes.map(secao => secao.natureza)).toEqual(['DESPESA', 'RECEITA']);
    expect(secoes[0].rotulo).toBe('Despesa');
    expect(secoes[0].ramos.map(ramo => ramo.raiz.nome)).toEqual(['Moradia']);
    expect(secoes[0].ramos[0].filhas.map(filha => filha.nome)).toEqual(['Mercado', 'Aluguel']);
  });

  it('conta as filhas arquivadas mesmo com o filtro escondendo', () => {
    const semArquivadas = agruparCategorias([moradia, mercado, aluguel], false);
    expect(semArquivadas[0].ramos[0].filhas.map(filha => filha.nome)).toEqual(['Mercado']);
    expect(semArquivadas[0].ramos[0].filhasAtivas).toBe(1);
    expect(semArquivadas[0].ramos[0].filhasArquivadas).toBe(1);
    expect(resumoSubcategorias(semArquivadas[0].ramos[0])).toBe('1 ativa · 1 arquivada');
  });

  it('esconde a raiz arquivada com o filtro desligado e a mostra quando ligado', () => {
    expect(agruparCategorias([moradia, antiga], false)[0].ramos.map(ramo => ramo.raiz.nome))
      .toEqual(['Moradia']);
    expect(agruparCategorias([moradia, antiga], true)[0].ramos.map(ramo => ramo.raiz.nome))
      .toEqual(['Moradia', 'Moradia antiga']);
  });

  it('devolve lista vazia sem categorias e resumo com plural correto', () => {
    expect(agruparCategorias([])).toEqual([]);
    expect(resumoSubcategorias({ raiz: moradia, filhas: [], filhasAtivas: 0, filhasArquivadas: 0 }))
      .toBe('0 subcategorias');
    expect(resumoSubcategorias({
      raiz: moradia, filhas: [mercado], filhasAtivas: 1, filhasArquivadas: 0,
    })).toBe('1 subcategoria');
    expect(resumoSubcategorias({
      raiz: moradia, filhas: [mercado, aluguel], filhasAtivas: 2, filhasArquivadas: 2,
    })).toBe('2 ativas · 2 arquivadas');
  });
});
