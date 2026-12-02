import React from 'react';
import { FlatList, RefreshControl } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import LancamentosScreen from '../src/features/financas/LancamentosScreen';
import { AuthProvider } from '../src/state/AuthProvider';
import { ModuloProvider } from '../src/state/ModuloProvider';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { sessionStorage } from '../src/services/sessionStorage';
import { API_ORIGIN } from '../src/services/config';
import { dataHojeApi } from '../src/domain/financas/data';
import {
  CategoriaFinanceira, ContaFinanceira, LancamentoFinanceiro,
} from '../src/types/financas';

jest.mock('expo-router', () => {
  // `useFocusEffect` (revalidação por foco) vira `useEffect` no teste, sem navegador.
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => ({
      push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true,
    }),
    usePathname: () => '/financas/lancamentos',
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

jest.mock('../src/services/sessionStorage', () => ({
  sessionStorage: { read: jest.fn(async () => null), write: jest.fn(async () => undefined) },
}));

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async () => undefined),
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const usuario = {
  id: 1, nome: 'DEMO Teste', email: 'teste@demo.invalid', token: 'test-token',
  server: 'http://localhost:8080',
};

const fetchMock = jest.fn();

beforeEach(() => {
  global.fetch = fetchMock;
  fetchMock.mockReset();
  jest.mocked(sessionStorage.read).mockResolvedValue(usuario);
  jest.mocked(sessionStorage.write).mockResolvedValue(undefined);
});

function resposta(body: unknown, status = 200, headers?: { get: (nome: string) => string | null }) {
  return { ok: status < 400, status, headers, json: async () => body };
}

function consulta(
  itens: LancamentoFinanceiro[],
  extras: { proximoCursor?: string | null; temMais?: boolean } = {},
) {
  return {
    itens,
    proximoCursor: extras.proximoCursor ?? null,
    temMais: extras.temMais ?? false,
  };
}

const corrente = {
  id: 12, nome: 'Conta corrente', tipo: 'CORRENTE', saldoInicialCentavos: 0,
  dataSaldoInicial: '2026-01-01', moeda: 'BRL', cor: null, icone: null, arquivada: false,
  arquivadoEm: null, versao: 0, criadoEm: '2026-11-29T15:04:05.123456Z',
  atualizadoEm: '2026-11-29T15:04:05.123456Z',
} as ContaFinanceira;

const carteira = { ...corrente, id: 13, nome: 'Carteira' } as ContaFinanceira;

const alimentacao = {
  id: 2, nome: 'Alimentação', natureza: 'DESPESA', categoriaPaiId: null, cor: null, icone: null,
  arquivada: false, arquivadoEm: null, versao: 0, criadoEm: '2026-11-29T15:04:05.123456Z',
  atualizadoEm: '2026-11-29T15:04:05.123456Z',
} as CategoriaFinanceira;

const restaurante = {
  ...alimentacao, id: 34, nome: 'Restaurante', categoriaPaiId: 2,
} as CategoriaFinanceira;

const salario = {
  ...alimentacao, id: 36, nome: 'Salário', natureza: 'RECEITA',
} as CategoriaFinanceira;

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

const almoco = lancamento({ id: 71, descricao: 'Almoço' });
const salarioNovembro = lancamento({
  id: 72, tipo: 'RECEITA', descricao: 'Salário de novembro', valorCentavos: 500000,
  data: '2026-12-01', pagoEm: null, categoriaId: 36, observacao: null,
});
const grupo = '7b0d1e2a-4c3f-4a55-9b7e-2f8c1d0a6e44';
const pernaSaida = lancamento({
  id: 40, tipo: 'TRANSFERENCIA', descricao: 'Para a poupança', valorCentavos: 50000,
  data: '2026-12-05', pagoEm: '2026-12-05', contaId: 12, categoriaId: null,
  grupoTransferenciaId: grupo, direcaoTransferencia: 'SAIDA', observacao: null,
});
const pernaEntrada = lancamento({
  ...pernaSaida, id: 41, contaId: 13, direcaoTransferencia: 'ENTRADA',
});

function leituras(opcoes: {
  lancamentos?: LancamentoFinanceiro[];
  contas?: ContaFinanceira[];
  categorias?: CategoriaFinanceira[];
} = {}) {
  const lista = opcoes.lancamentos ?? [salarioNovembro, almoco];
  const contas = opcoes.contas ?? [corrente, carteira];
  const categorias = opcoes.categorias ?? [alimentacao, restaurante, salario];
  return async (url: string) => {
    if (url.includes('/api/financas/lancamentos/consulta')) return resposta(consulta(lista));
    if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta(contas);
    if (url.endsWith('/api/financas/categorias?incluirArquivadas=true')) return resposta(categorias);
    throw new Error(`URL inesperada: ${url}`);
  };
}

function comModulos(handler: (url: string, options: RequestInit) => Promise<unknown>) {
  fetchMock.mockImplementation((url: string, options: RequestInit) => {
    if (String(url).endsWith('/api/modulos')) {
      return Promise.resolve(resposta({ tarefas: true, financas: true }));
    }
    return handler(String(url), options);
  });
}

/** A tela usa a consulta; o handler do cenário decide as páginas e o resto cai nas leituras padrão. */
function comConsulta(
  consultaHandler: (url: string, options: RequestInit) => Promise<unknown>,
  opcoes: Parameters<typeof leituras>[0] = {},
) {
  const base = leituras(opcoes);
  comModulos((url, options) => (url.includes('/api/financas/lancamentos/consulta')
    ? consultaHandler(url, options) : base(url)));
}

/** O lote POST responde pelo cenário; leituras (inclusive a recarga pós-lote) ficam no padrão. */
function comLote(
  loteHandler: (url: string, options: RequestInit) => Promise<unknown>,
  opcoes: Parameters<typeof leituras>[0] = {},
) {
  const base = leituras(opcoes);
  comModulos((url, options) => (url.includes('/api/financas/lancamentos/acoes-em-lote')
    ? loteHandler(url, options) : base(url)));
}

function renderLancamentos() {
  return render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 0, left: 0, right: 0, bottom: 0 },
    }}>
      <ThemeProvider>
        <AuthProvider>
          <ModuloProvider>
            <LancamentosScreen />
          </ModuloProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

function urlsDeConsulta(): string[] {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter(url => url.includes('/api/financas/lancamentos/consulta'));
}

const CONSULTA_URL = `${API_ORIGIN}/api/financas/lancamentos/consulta`;

function corposDeLote(): { corpo: Record<string, unknown>; cabecalhos: Record<string, string>; url: string }[] {
  return fetchMock.mock.calls
    .filter(([url]) => String(url).includes('/api/financas/lancamentos/acoes-em-lote'))
    .map(([url, options]) => ({
      url: String(url),
      corpo: JSON.parse(String(options.body)) as Record<string, unknown>,
      cabecalhos: options.headers as Record<string, string>,
    }));
}

async function entrarEmSelecao() {
  await screen.findByText('Almoço');
  fireEvent.press(screen.getByLabelText('Selecionar'));
  await screen.findByText('Selecione lançamentos');
}

describe('LancamentosScreen — consulta paginada', () => {
  it('primeira carga sem cursor; "Carregar mais" anexa sem repetir e encerra no temMais=false', async () => {
    const mercado = lancamento({ id: 73, descricao: 'Mercado', data: '2026-11-28' });
    let pagina = 0;
    comConsulta(async () => {
      pagina += 1;
      if (pagina === 1) {
        return resposta(consulta([almoco, salarioNovembro], { proximoCursor: 'c1', temMais: true }));
      }
      // O servidor repete o Almoço entre páginas: o app não pode duplicar a linha.
      return resposta(consulta([almoco, mercado]));
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Salário de novembro');
    const urls = urlsDeConsulta();
    expect(urls[0]).toBe(`${CONSULTA_URL}?limite=50`);
    expect(urls[0]).not.toContain('cursor=');

    fireEvent.press(screen.getByLabelText('Carregar mais lançamentos'));
    await screen.findByText('Mercado');
    expect(urlsDeConsulta()[1]).toBe(`${CONSULTA_URL}?limite=50&cursor=c1`);
    expect(screen.getAllByText('Almoço')).toHaveLength(1);
    expect(screen.getByText('3 lançamentos carregados')).toBeTruthy();
    expect(screen.queryByLabelText('Carregar mais lançamentos')).toBeNull();
  });

  it('pull to refresh recarrega a primeira página sem cursor', async () => {
    let chamadas = 0;
    comConsulta(async () => {
      chamadas += 1;
      if (chamadas === 1) {
        return resposta(consulta([almoco], { proximoCursor: 'c1', temMais: true }));
      }
      if (chamadas === 2) return resposta(consulta([], { proximoCursor: 'c2', temMais: true }));
      return resposta(consulta([lancamento({ descricao: 'Almoço atualizado' })]));
    });
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Carregar mais lançamentos'));
    await waitFor(() => expect(chamadas).toBe(2));

    fireEvent(screen.UNSAFE_getByType(RefreshControl), 'refresh');
    await screen.findByText('Almoço atualizado');
    expect(chamadas).toBe(3);
    const urls = urlsDeConsulta();
    expect(urls[2]).toBe(`${CONSULTA_URL}?limite=50`);
    expect(urls[2]).not.toContain('cursor=');
  });

  it('lista virtualizada com muitos itens não quebra e não renderiza tudo de uma vez', async () => {
    const muitos = Array.from({ length: 150 }, (_, i) => lancamento({
      id: i + 1, descricao: `Lançamento ${i + 1}`,
    }));
    comConsulta(async () => resposta(consulta(muitos)), { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Lançamento 1');
    expect(screen.UNSAFE_getByType(FlatList)).toBeTruthy();
    expect(screen.queryByText('Lançamento 150')).toBeNull();
    expect(screen.getByText('150 lançamentos carregados')).toBeTruthy();
    expect(screen.UNSAFE_queryAllByType(RefreshControl)).toHaveLength(1);
  });

  it('401 no "Carregar mais" encerra a sessão e não busca outra página', async () => {
    let chamadas = 0;
    comConsulta(async () => {
      chamadas += 1;
      if (chamadas === 1) {
        return resposta(consulta([almoco], { proximoCursor: 'c1', temMais: true }));
      }
      return resposta({ code: 'NAO_AUTENTICADO' }, 401);
    });
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Carregar mais lançamentos'));

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(chamadas).toBe(2);
    expect(screen.queryByText('Almoço')).toBeNull();
  });
});

describe('LancamentosScreen — filtros', () => {
  async function abrirFiltros() {
    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Filtros'));
    await screen.findByText('Filtrar lançamentos');
  }

  it('aplica os filtros no sheet, recarrega a primeira página e limpar volta ao inicial', async () => {
    comConsulta(async () => resposta(consulta([almoco])));
    renderLancamentos();
    await abrirFiltros();

    fireEvent.changeText(screen.getByLabelText('Data inicial do filtro'), '01/11/2026');
    fireEvent.changeText(screen.getByLabelText('Data final do filtro'), '30/11/2026');
    fireEvent.press(screen.getByLabelText('Filtrar por status Pendente'));
    fireEvent.press(screen.getByLabelText('Filtrar por tipo Despesa'));
    fireEvent.press(screen.getByLabelText('Filtrar pela categoria Alimentação › Restaurante'));
    fireEvent.changeText(screen.getByLabelText('Buscar na descrição ou observação'), '  mercado  ');
    fireEvent.press(screen.getByLabelText('Aplicar filtros'));

    await waitFor(() => expect(urlsDeConsulta()).toHaveLength(2));
    expect(urlsDeConsulta()[1]).toBe(`${CONSULTA_URL}?limite=50&de=2026-11-01`
      + '&ate=2026-11-30&categoriaId=34&status=PENDENTE&tipo=DESPESA&texto=mercado');
    await waitFor(() => expect(screen.queryByText('Filtrar lançamentos')).toBeNull());
    expect(screen.getByText('Filtros aplicados')).toBeTruthy();
    expect(screen.getByText('Busca: “mercado”')).toBeTruthy();
    expect(screen.getByText('01/11/2026 a 30/11/2026')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Limpar filtros aplicados'));
    await waitFor(() => expect(urlsDeConsulta()).toHaveLength(3));
    expect(urlsDeConsulta()[2]).toBe(`${CONSULTA_URL}?limite=50`);
    await waitFor(() => expect(screen.queryByText('Filtros aplicados')).toBeNull());
  });

  it('barra de > até no cliente sem chamar a API', async () => {
    comConsulta(async () => resposta(consulta([almoco])));
    renderLancamentos();
    await abrirFiltros();

    fireEvent.changeText(screen.getByLabelText('Data inicial do filtro'), '30/11/2026');
    fireEvent.changeText(screen.getByLabelText('Data final do filtro'), '01/11/2026');
    fireEvent.press(screen.getByLabelText('Aplicar filtros'));

    await screen.findByText('A data final deve ser igual ou posterior à inicial.');
    expect(screen.getByText('Filtrar lançamentos')).toBeTruthy();
    expect(urlsDeConsulta()).toHaveLength(1);
  });

  it('exibe errors[ate] do servidor no campo e mantém a lista anterior', async () => {
    let chamadas = 0;
    comConsulta(async () => {
      chamadas += 1;
      if (chamadas === 1) return resposta(consulta([almoco]));
      return resposta({
        code: 'VALOR_INVALIDO',
        message: 'Confira o período informado.',
        errors: [{ campo: 'ate', mensagem: 'A data final deve ser igual ou posterior à inicial.' }],
      }, 400);
    });
    renderLancamentos();
    await abrirFiltros();

    fireEvent.changeText(screen.getByLabelText('Data inicial do filtro'), '01/11/2026');
    fireEvent.changeText(screen.getByLabelText('Data final do filtro'), '30/11/2026');
    fireEvent.press(screen.getByLabelText('Aplicar filtros'));

    await screen.findByText('A data final deve ser igual ou posterior à inicial.');
    expect(chamadas).toBe(2);
    // O sheet continua aberto para corrigir e a lista anterior não some.
    expect(screen.getByText('Filtrar lançamentos')).toBeTruthy();
    expect(screen.getByText('Almoço')).toBeTruthy();
    expect(screen.queryByText('Confira o período informado.')).toBeNull();
  });

  it('data parcial bloqueia "Aplicar filtros" e não vira consulta sem período', async () => {
    comConsulta(async () => resposta(consulta([almoco])));
    renderLancamentos();
    await abrirFiltros();

    const campo = screen.getByLabelText('Data inicial do filtro');
    fireEvent.changeText(campo, '1');
    fireEvent.changeText(campo, '15');
    fireEvent.changeText(campo, '151');
    fireEvent.changeText(campo, '15/11');

    await screen.findByText(
      'Informe a data completa (dd/mm/aaaa) ou deixe o campo em branco.');
    expect(screen.getByLabelText('Aplicar filtros').props.accessibilityState)
      .toMatchObject({ disabled: true });
    fireEvent.press(screen.getByLabelText('Aplicar filtros'));
    expect(urlsDeConsulta()).toHaveLength(1);

    fireEvent.changeText(campo, '15/11/2026');
    await waitFor(() => expect(screen.getByLabelText('Aplicar filtros').props.accessibilityState)
      .toMatchObject({ disabled: false }));
    expect(screen.queryByText(
      'Informe a data completa (dd/mm/aaaa) ou deixe o campo em branco.')).toBeNull();
  });
});

describe('LancamentosScreen — saída do erro da consulta', () => {
  async function abrirFiltros() {
    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Filtros'));
    await screen.findByText('Filtrar lançamentos');
  }

  it('404 do filtro de conta descarta o recorte, recarrega uma vez e explica', async () => {
    let chamadas = 0;
    comConsulta(async () => {
      chamadas += 1;
      if (chamadas === 1) return resposta(consulta([almoco]));
      if (chamadas === 2) {
        return resposta({ code: 'NAO_ENCONTRADO', message: 'Conta não encontrada.' }, 404);
      }
      return resposta(consulta([almoco]));
    });
    renderLancamentos();
    await abrirFiltros();

    fireEvent.press(screen.getByLabelText('Filtrar pela conta Conta corrente'));
    fireEvent.press(screen.getByLabelText('Aplicar filtros'));

    await screen.findByText('Não encontramos a conta do filtro. '
      + 'O filtro de conta foi removido e a lista, recarregada.');
    const urls = urlsDeConsulta();
    expect(urls).toHaveLength(3);
    expect(urls[1]).toContain('contaId=12');
    expect(urls[2]).not.toContain('contaId=');
    expect(urls[2]).not.toContain('categoriaId=');
    await waitFor(() => expect(screen.queryByText('Filtrar lançamentos')).toBeNull());
    expect(screen.queryByText(/Conta: Conta corrente/)).toBeNull();
    expect(screen.getByText('Almoço')).toBeTruthy();
  });

  it('404 do filtro de categoria descarta o recorte, recarrega uma vez e explica', async () => {
    let chamadas = 0;
    comConsulta(async () => {
      chamadas += 1;
      if (chamadas === 1) return resposta(consulta([almoco]));
      if (chamadas === 2) {
        return resposta({ code: 'NAO_ENCONTRADO', message: 'Categoria não encontrada.' }, 404);
      }
      return resposta(consulta([almoco]));
    });
    renderLancamentos();
    await abrirFiltros();

    fireEvent.press(screen.getByLabelText('Filtrar pela categoria Alimentação › Restaurante'));
    fireEvent.press(screen.getByLabelText('Aplicar filtros'));

    await screen.findByText('Não encontramos a categoria do filtro. '
      + 'O filtro de categoria foi removido e a lista, recarregada.');
    const urls = urlsDeConsulta();
    expect(urls).toHaveLength(3);
    expect(urls[1]).toContain('categoriaId=34');
    expect(urls[2]).not.toContain('categoriaId=');
    expect(screen.getByText('Almoço')).toBeTruthy();
  });

  it('4xx persistente mantém a saída: "Filtros" habilitado e "Limpar filtros" no erro', async () => {
    let chamadas = 0;
    comConsulta(async () => {
      chamadas += 1;
      if (chamadas === 1) return resposta(consulta([almoco]));
      if (chamadas === 2) {
        return resposta({ code: 'VALOR_INVALIDO', message: 'Consulta recusada.' }, 400);
      }
      return resposta(consulta([almoco]));
    });
    renderLancamentos();
    await abrirFiltros();

    fireEvent.press(screen.getByLabelText('Filtrar por status Pendente'));
    fireEvent.press(screen.getByLabelText('Aplicar filtros'));

    await screen.findByText('Consulta recusada.');
    expect(screen.getByLabelText('Filtros').props.accessibilityState)
      .toMatchObject({ disabled: false });
    expect(screen.getByLabelText('Novo').props.accessibilityState)
      .toMatchObject({ disabled: true });

    fireEvent.press(screen.getByLabelText('Limpar filtros'));
    await screen.findByText('Almoço');
    await waitFor(() => expect(screen.queryByText('Consulta recusada.')).toBeNull());
    expect(screen.queryByText('Filtros aplicados')).toBeNull();
  });
});

describe('LancamentosScreen — seleção em lote', () => {
  it('só lançamentos simples são selecionáveis e "Selecionar todos" respeita o teto de 100', async () => {
    const muitos = Array.from({ length: 120 }, (_, i) => lancamento({
      id: i + 1, descricao: `Lançamento ${i + 1}`,
    }));
    comConsulta(async () => resposta(consulta([pernaSaida, ...muitos])), { lancamentos: [] });
    renderLancamentos();
    await screen.findByText('Lançamento 1');
    expect(screen.getByText('Para a poupança')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Selecionar'));
    await screen.findByText('Selecione lançamentos');
    expect(screen.getByLabelText('Selecionar lançamento Lançamento 1')).toBeTruthy();
    expect(screen.queryByLabelText(/^Selecionar lançamento Para a poupança/)).toBeNull();
    expect(screen.queryByLabelText(/^Selecionar.*transferência/i)).toBeNull();

    fireEvent.press(screen.getByLabelText('Selecionar todos'));
    await screen.findByText('100 lançamentos selecionados');
    expect(screen.getByText(
      'Selecionamos os primeiros 100 lançamentos. Marque o restante em outra ação.')).toBeTruthy();
  });

  it('envia o lote com {id, versao}, sem Idempotency-Key, e recarrega a primeira página', async () => {
    comLote(async () => resposta({ afetados: 2 }), {
      lancamentos: [salarioNovembro, almoco, pernaSaida, pernaEntrada],
    });
    renderLancamentos();
    await entrarEmSelecao();

    fireEvent.press(screen.getByLabelText('Selecionar lançamento Almoço'));
    fireEvent.press(screen.getByLabelText('Selecionar lançamento Salário de novembro'));
    await screen.findByText('2 lançamentos selecionados');

    const consultasAntes = urlsDeConsulta().length;
    fireEvent.press(screen.getByLabelText('Marcar pago'));

    await screen.findByText('2 lançamentos marcados como pago.');
    const [envio] = corposDeLote();
    expect(envio.url).toBe(`${API_ORIGIN}/api/financas/lancamentos/acoes-em-lote`);
    expect(envio.corpo).toEqual({
      acao: 'MARCAR_PAGO',
      pagoEm: dataHojeApi(),
      itens: [
        { id: 72, versao: 0 },
        { id: 71, versao: 0 },
      ],
    });
    expect(envio.corpo.itens).toHaveLength(2);
    expect(envio.cabecalhos).not.toHaveProperty('Idempotency-Key');
    expect(urlsDeConsulta().length).toBeGreaterThanOrEqual(consultasAntes + 1);
    // Sucesso limpa a seleção e a recarga não volta com cursor.
    await waitFor(() => expect(screen.queryByText('2 lançamentos selecionados')).toBeNull());
    expect(urlsDeConsulta().at(-1)).toBe(`${CONSULTA_URL}?limite=50`);
  });

  it('marca pendente e exclui com confirmação, sempre pela seleção', async () => {
    comLote(async () => resposta({ afetados: 1 }), { lancamentos: [almoco] });
    renderLancamentos();
    await entrarEmSelecao();
    fireEvent.press(screen.getByLabelText('Selecionar lançamento Almoço'));
    fireEvent.press(screen.getByLabelText('Marcar pendente'));
    await screen.findByText('1 lançamento marcado como pendente.');
    expect(corposDeLote()[0].corpo).toEqual({
      acao: 'MARCAR_PENDENTE', itens: [{ id: 71, versao: 0 }],
    });

    fireEvent.press(screen.getByLabelText('Selecionar'));
    fireEvent.press(screen.getByLabelText('Selecionar lançamento Almoço'));
    fireEvent.press(screen.getByLabelText('Excluir selecionados'));
    await screen.findByText('Excluir selecionados?');
    expect(screen.getByText(
      '1 lançamento será excluído definitivamente. Esta ação não pode ser desfeita.')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Confirmar exclusão'));

    await screen.findByText('1 lançamento excluído.');
    expect(corposDeLote()[1].corpo).toEqual({
      acao: 'EXCLUIR', itens: [{ id: 71, versao: 0 }],
    });
  });

  it('muda a categoria só com uma natureza e envia categoriaId', async () => {
    comLote(async () => resposta({ afetados: 1 }), { lancamentos: [almoco] });
    renderLancamentos();
    await entrarEmSelecao();
    fireEvent.press(screen.getByLabelText('Selecionar lançamento Almoço'));

    fireEvent.press(screen.getByLabelText('Mudar categoria'));
    await screen.findByText('Mudar categoria em lote');
    fireEvent.press(screen.getByLabelText('Alimentação › Restaurante'));
    fireEvent.press(screen.getByLabelText('Aplicar mudança de categoria'));

    await screen.findByText('1 lançamento com a categoria atualizada.');
    expect(corposDeLote()[0].corpo).toEqual({
      acao: 'MUDAR_CATEGORIA',
      categoriaId: 34,
      itens: [{ id: 71, versao: 0 }],
    });
  });

  it('não oferece mudar categoria com naturezas mistas na seleção', async () => {
    comConsulta(async () => resposta(consulta([almoco, salarioNovembro])));
    renderLancamentos();
    await entrarEmSelecao();
    fireEvent.press(screen.getByLabelText('Selecionar lançamento Almoço'));
    fireEvent.press(screen.getByLabelText('Selecionar lançamento Salário de novembro'));
    await screen.findByText('2 lançamentos selecionados');

    expect(screen.getByLabelText('Mudar categoria').props.accessibilityState)
      .toMatchObject({ disabled: true });
    expect(screen.getByText(/Mudar categoria.*exige uma seleção só de receitas ou só de despesas/))
      .toBeTruthy();
  });
});

describe('LancamentosScreen — erros do lote', () => {
  async function selecionarEEnviar(handler: (url: string, options: RequestInit) => Promise<unknown>) {
    comLote(handler, { lancamentos: [almoco] });
    renderLancamentos();
    await entrarEmSelecao();
    fireEvent.press(screen.getByLabelText('Selecionar lançamento Almoço'));
    fireEvent.press(screen.getByLabelText('Marcar pendente'));
  }

  it('409 limpa a seleção, recarrega a primeira página e explica', async () => {
    let consultas = 0;
    const base = leituras({ lancamentos: [almoco] });
    comModulos(async (url, options) => {
      if (url.includes('/api/financas/lancamentos/acoes-em-lote')) {
        return resposta({
          code: 'CONFLITO_CONCORRENCIA',
          message: 'O lançamento foi alterado por outra sessão. Recarregue e tente novamente.',
        }, 409);
      }
      if (url.includes('/api/financas/lancamentos/consulta')) consultas += 1;
      return base(url);
    });
    renderLancamentos();
    await entrarEmSelecao();
    fireEvent.press(screen.getByLabelText('Selecionar lançamento Almoço'));
    expect(consultas).toBe(1);
    fireEvent.press(screen.getByLabelText('Marcar pendente'));

    await screen.findByText(
      'O lançamento foi alterado por outra sessão. Recarregue e tente novamente.');
    await waitFor(() => expect(consultas).toBe(2));
    await waitFor(() => expect(screen.queryByText('Selecione lançamentos')).toBeNull());
    expect(screen.queryByLabelText('Selecionar lançamento Almoço')).toBeNull();
  });

  it('404 limpa a seleção e recarrega', async () => {
    await selecionarEEnviar(async () => resposta({ code: 'NAO_ENCONTRADO' }, 404));
    await screen.findByText('Registro não encontrado. Atualize a lista.');
    expect(screen.queryByLabelText('Selecionar lançamento Almoço')).toBeNull();
  });

  it('422 de categoria mantém a seleção e mostra o erro no sheet', async () => {
    comLote(async () => resposta({
      code: 'NATUREZA_INCOMPATIVEL',
      message: 'A categoria da despesa precisa ser de despesa.',
      errors: [{ campo: 'categoriaId', mensagem: 'A categoria da despesa precisa ser de despesa.' }],
    }, 422), { lancamentos: [almoco] });
    renderLancamentos();
    await entrarEmSelecao();
    fireEvent.press(screen.getByLabelText('Selecionar lançamento Almoço'));
    fireEvent.press(screen.getByLabelText('Mudar categoria'));
    await screen.findByText('Mudar categoria em lote');
    fireEvent.press(screen.getByLabelText('Alimentação › Restaurante'));
    fireEvent.press(screen.getByLabelText('Aplicar mudança de categoria'));

    await screen.findAllByText('A categoria da despesa precisa ser de despesa.');
    expect(screen.getByText('Mudar categoria em lote')).toBeTruthy();
    expect(screen.getByText('1 lançamento selecionado')).toBeTruthy();
  });

  it('400 mantém a seleção e mostra a mensagem', async () => {
    await selecionarEEnviar(async () => resposta({
      code: 'DADOS_INVALIDOS', message: 'Confira os dados informados e tente novamente.',
    }, 400));
    await screen.findByText('Confira os dados informados e tente novamente.');
    expect(screen.getByText('1 lançamento selecionado')).toBeTruthy();
  });

  it('erro de rede mantém a seleção; a retentativa manual com a versão velha vira 409, sem reenvio automático', async () => {
    let posts = 0;
    comLote(async () => {
      posts += 1;
      if (posts === 1) throw new Error('network');
      return resposta({
        code: 'CONFLITO_CONCORRENCIA',
        message: 'O lançamento foi alterado por outra sessão. Recarregue e tente novamente.',
      }, 409);
    }, { lancamentos: [almoco] });
    renderLancamentos();
    await entrarEmSelecao();
    fireEvent.press(screen.getByLabelText('Selecionar lançamento Almoço'));
    fireEvent.press(screen.getByLabelText('Marcar pago'));

    await screen.findByText(
      'Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.');
    // Sem reenvio automático: só uma tentativa até o toque seguinte.
    expect(posts).toBe(1);
    expect(screen.getByText('1 lançamento selecionado')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Marcar pago'));
    await screen.findByText(
      'O lançamento foi alterado por outra sessão. Recarregue e tente novamente.');
    expect(posts).toBe(2);
    expect(corposDeLote()[1].corpo.itens).toEqual([{ id: 71, versao: 0 }]);
    expect(screen.queryByLabelText('Selecionar lançamento Almoço')).toBeNull();
  });

  it('429 mantém a seleção e respeita o Retry-After', async () => {
    jest.useFakeTimers();
    try {
      await selecionarEEnviar(async () => resposta({
        code: 'MUITAS_REQUISICOES', message: 'Muitas requisições. Aguarde e tente novamente.',
      }, 429, { get: (nome: string) => (nome === 'Retry-After' ? '42' : null) }));
      await screen.findByText('Muitas requisições. Aguarde e tente novamente.');
      expect(screen.getByText('Aguarde 42 segundos antes de tentar novamente.')).toBeTruthy();
      expect(screen.getByText('1 lançamento selecionado')).toBeTruthy();
      expect(screen.getByLabelText('Marcar pago').props.accessibilityState)
        .toMatchObject({ disabled: true });

      act(() => { jest.advanceTimersByTime(42000); });
      await waitFor(() => expect(screen.getByLabelText('Marcar pago').props.accessibilityState)
        .toMatchObject({ disabled: false }));
    } finally {
      jest.useRealTimers();
    }
  });

  it('401 no lote encerra a sessão e limpa a tela', async () => {
    await selecionarEEnviar(async () => resposta({ code: 'NAO_AUTENTICADO' }, 401));
    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByText('Almoço')).toBeNull();
  });
});

describe('LancamentosScreen — privacidade', () => {
  it('não grava filtros, busca nem lançamentos em AsyncStorage/SecureStore', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    jest.mocked(SecureStore.setItemAsync).mockClear();
    try {
      comLote(async () => resposta({ afetados: 1 }), { lancamentos: [almoco] });
      renderLancamentos();
      await screen.findByText('Almoço');

      fireEvent.press(screen.getByLabelText('Filtros'));
      await screen.findByText('Filtrar lançamentos');
      fireEvent.changeText(screen.getByLabelText('Buscar na descrição ou observação'), 'mercado');
      fireEvent.press(screen.getByLabelText('Aplicar filtros'));
      await screen.findByText('Filtros aplicados');
      await waitFor(() => expect(urlsDeConsulta()).toHaveLength(2));

      fireEvent.press(screen.getByLabelText('Selecionar'));
      await screen.findByText('Selecione lançamentos');
      fireEvent.press(screen.getByLabelText('Selecionar lançamento Almoço'));
      fireEvent.press(screen.getByLabelText('Marcar pago'));
      await screen.findByText('1 lançamento marcado como pago.');

      expect(setItem).not.toHaveBeenCalled();
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    } finally {
      setItem.mockRestore();
    }
  });
});
