import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import LancamentosScreen from '../src/features/financas/LancamentosScreen';
import { AuthProvider } from '../src/state/AuthProvider';
import { ModuloProvider } from '../src/state/ModuloProvider';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { sessionStorage } from '../src/services/sessionStorage';
import { dataHojeApi } from '../src/domain/financas/data';
import {
  CategoriaFinanceira, ContaFinanceira, EventoHistoricoLancamento, LancamentoFinanceiro,
} from '../src/types/financas';

jest.mock('expo-router', () => {
  // O histórico usa `useFocusEffect` para o "Voltar" do Android; sem navegador no teste, vira `useEffect`.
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

function resposta(
  body: unknown,
  status = 200,
  headers?: { get: (nome: string) => string | null },
) {
  return { ok: status < 400, status, headers, json: async () => body };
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
    observacao: null,
    versao: 0,
    criadoEm: '2026-11-29T15:04:05.123456Z',
    atualizadoEm: '2026-11-29T15:04:05.123456Z',
    ...campos,
  };
}

const corrente = conta({ id: 12, nome: 'Conta corrente' });
const carteira = conta({ id: 13, nome: 'Carteira' });
const alimentacao = categoria({ id: 2, nome: 'Alimentação' });
const restaurante = categoria({ id: 34, nome: 'Restaurante', categoriaPaiId: 2 });

function perna(
  direcao: 'SAIDA' | 'ENTRADA',
  contaId: number,
  campos: Partial<LancamentoFinanceiro> = {},
): LancamentoFinanceiro {
  return lancamento({
    id: direcao === 'SAIDA' ? 40 : 41,
    tipo: 'TRANSFERENCIA',
    descricao: 'Para a poupança',
    valorCentavos: 50000,
    data: '2026-12-05',
    pagoEm: '2026-12-05',
    contaId,
    categoriaId: null,
    grupoTransferenciaId: '7b0d1e2a-4c3f-4a55-9b7e-2f8c1d0a6e44',
    direcaoTransferencia: direcao,
    versao: 1,
    ...campos,
  });
}

const almoco = lancamento({ id: 71, descricao: 'Almoço' });
const ajustePositivo = lancamento({
  id: 99,
  tipo: 'AJUSTE',
  descricao: 'Correção do saldo inicial',
  valorCentavos: 5000,
  data: '2026-12-05',
  pagoEm: null,
  categoriaId: null,
  direcaoAjuste: 'POSITIVO',
  versao: 4,
});
const ajusteNegativo = lancamento({
  id: 100,
  tipo: 'AJUSTE',
  descricao: 'Saque esquecido',
  valorCentavos: 12345,
  data: '2026-12-06',
  pagoEm: '2026-12-06',
  categoriaId: null,
  direcaoAjuste: 'NEGATIVO',
  versao: 2,
});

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

/** Responde `/api/modulos` como ligado e delega as chamadas de lançamentos ao teste. */
function comModulos(handler: (url: string, options: RequestInit) => Promise<unknown>) {
  fetchMock.mockImplementation((url: string, options: RequestInit) => {
    if (String(url).endsWith('/api/modulos')) {
      return Promise.resolve(resposta({ tarefas: true, financas: true }));
    }
    return handler(String(url), options);
  });
}

function leituras(opcoes: {
  lancamentos?: LancamentoFinanceiro[];
  contas?: ContaFinanceira[];
  categorias?: CategoriaFinanceira[];
} = {}) {
  const lista = opcoes.lancamentos ?? [almoco];
  const contas = opcoes.contas ?? [corrente, carteira];
  const categorias = opcoes.categorias ?? [alimentacao, restaurante];
  return async (url: string) => {
    if (url.includes('/api/financas/lancamentos/consulta')) return resposta(consulta(lista));
    if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta(contas);
    if (url.endsWith('/api/financas/categorias?incluirArquivadas=true')) return resposta(categorias);
    throw new Error(`URL inesperada: ${url}`);
  };
}

function comEscrita(
  escrita: (url: string, options: RequestInit) => Promise<unknown>,
  opcoes: Parameters<typeof leituras>[0] = {},
) {
  const base = leituras(opcoes);
  comModulos((url, options) => (options.method && options.method !== 'GET'
    ? escrita(url, options) : base(url)));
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

function abrirNovoAjuste() {
  const abrir = screen.queryByLabelText('Novo') ?? screen.getByLabelText('Criar lançamento');
  fireEvent.press(abrir);
  fireEvent.press(screen.getByLabelText('Tipo Ajuste de saldo'));
}

function preencherAjuste(descricao = 'Correção do saldo inicial', valor = '50,00') {
  fireEvent.changeText(screen.getByLabelText('Descrição'), descricao);
  fireEvent.changeText(screen.getByLabelText('Valor do ajuste'), valor);
}

describe('LancamentosScreen — ajuste na lista', () => {
  it('exibe o ajuste de entrada com sinal +, badge, "Sem categoria" e status pelo pagoEm', async () => {
    comModulos(leituras({ lancamentos: [almoco, ajustePositivo, ajusteNegativo] }));
    renderLancamentos();

    await screen.findByText('Correção do saldo inicial');
    expect(screen.getByText('+ R$ 50,00')).toBeTruthy();
    expect(screen.getByText('Ajuste de entrada')).toBeTruthy();
    expect(screen.getByText('05/12/2026 · Conta corrente · Sem categoria')).toBeTruthy();
    expect(screen.getAllByText(/Sem categoria/)).toHaveLength(2);
    expect(screen.getByText('- R$ 123,45')).toBeTruthy();
    expect(screen.getByText('Ajuste de saída')).toBeTruthy();
    expect(screen.getByText('Pago em 06/12/2026')).toBeTruthy();
    expect(screen.getByText('Pendente')).toBeTruthy();
    expect(screen.getByLabelText('Editar ajuste Correção do saldo inicial')).toBeTruthy();
    expect(screen.getByLabelText('Histórico do ajuste Correção do saldo inicial')).toBeTruthy();
    expect(screen.getByLabelText('Excluir ajuste Correção do saldo inicial')).toBeTruthy();
    expect(screen.queryByText(/ainda não exibe ajustes/)).toBeNull();
    expect(screen.queryByText(/suporte/i)).toBeNull();
  });

  it('não mostra checkbox de ajuste e "Selecionar todos" o ignora', async () => {
    comModulos(leituras({ lancamentos: [almoco, ajustePositivo, ajusteNegativo] }));
    renderLancamentos();

    await screen.findByText('Correção do saldo inicial');
    fireEvent.press(screen.getByLabelText('Selecionar'));

    expect(screen.getByLabelText('Selecionar lançamento Almoço')).toBeTruthy();
    expect(screen.queryByLabelText('Selecionar lançamento Correção do saldo inicial')).toBeNull();
    expect(screen.queryByLabelText('Selecionar lançamento Saque esquecido')).toBeNull();

    fireEvent.press(screen.getByLabelText('Selecionar todos'));
    expect(screen.getByText('1 lançamento selecionado')).toBeTruthy();
    expect(screen.getByText(/Transferências e ajustes não entram na seleção/)).toBeTruthy();
  });
});

describe('LancamentosScreen — criação de ajuste', () => {
  it('cria ajuste de entrada pendente com Idempotency-Key, sem categoria/moeda e campos bloqueados', async () => {
    const envio: { corpo?: Record<string, unknown>; cabecalhos?: Record<string, string> } = {};
    let liberarPost!: (valor: unknown) => void;
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        envio.cabecalhos = options.headers as Record<string, string>;
        return new Promise(resolve => { liberarPost = resolve; });
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    abrirNovoAjuste();
    await screen.findByText('Novo ajuste');
    expect(screen.queryByLabelText('Categoria Alimentação')).toBeNull();
    expect(screen.getByText(
      'O ajuste não tem categoria: ele corrige o saldo e não entra nos relatórios por categoria.')).toBeTruthy();

    preencherAjuste();
    fireEvent.press(screen.getByLabelText('Criar ajuste'));

    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo).toEqual({
      direcao: 'POSITIVO',
      descricao: 'Correção do saldo inicial',
      valorCentavos: 5000,
      data: dataHojeApi(),
      pagoEm: null,
      contaId: 12,
      observacao: null,
    });
    for (const campo of ['moeda', 'categoriaId', 'tipo', 'versao', 'pago']) {
      expect(envio.corpo).not.toHaveProperty(campo);
    }
    expect(envio.cabecalhos?.['Idempotency-Key']).toMatch(/.+/);
    expect(screen.getByLabelText('Criar ajuste').props.accessibilityState)
      .toMatchObject({ disabled: true, busy: true });
    expect(screen.getByLabelText('Descrição').props.editable).toBe(false);
    expect(screen.getByLabelText('Direção Entrada').props.accessibilityState)
      .toMatchObject({ disabled: true });

    await act(async () => { liberarPost(resposta(ajustePositivo, 201)); });
    await screen.findByText('Ajuste criado.');
    expect(screen.queryByLabelText('Descrição')).toBeNull();
  });

  it('cria ajuste de saída pago com pagoEm de hoje e reusa a chave na retentativa', async () => {
    const envios: { corpo: Record<string, unknown>; chave?: string }[] = [];
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        envios.push({
          corpo: JSON.parse(String(options.body)) as Record<string, unknown>,
          chave: (options.headers as Record<string, string>)['Idempotency-Key'],
        });
        if (envios.length === 1) return resposta({ message: 'Falha temporária.' }, 500);
        return resposta({ ...ajusteNegativo, versao: 0 }, 201);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    abrirNovoAjuste();
    preencherAjuste('Saque esquecido', '123,45');
    fireEvent.press(screen.getByLabelText('Direção Saída'));
    fireEvent.press(screen.getByLabelText('Já foi pago'));
    fireEvent.press(screen.getByLabelText('Criar ajuste'));

    await waitFor(() => expect(envios).toHaveLength(1));
    expect(envios[0].corpo).toMatchObject({
      direcao: 'NEGATIVO',
      valorCentavos: 12345,
      pagoEm: dataHojeApi(),
    });
    await screen.findByText(
      'Não foi possível concluir a ação agora. Tente novamente em alguns instantes.');

    fireEvent.press(screen.getByLabelText('Criar ajuste'));
    await waitFor(() => expect(envios).toHaveLength(2));
    expect(envios[1].chave).toBe(envios[0].chave);
    expect(envios[1].corpo).toEqual(envios[0].corpo);
    await screen.findByText('Ajuste criado.');
  });

  it('mostra o 422 CHAVE_IDEMPOTENCIA_REUTILIZADA e preserva o formulário', async () => {
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        return resposta({
          code: 'CHAVE_IDEMPOTENCIA_REUTILIZADA',
          message: 'A chave já foi usada com outro conteúdo.',
        }, 422);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    abrirNovoAjuste();
    preencherAjuste();
    fireEvent.press(screen.getByLabelText('Criar ajuste'));

    await screen.findByText(
      'Esta ação já foi enviada com outros dados. Recarregue a lista e tente novamente.');
    expect(screen.getByLabelText('Descrição').props.value).toBe('Correção do saldo inicial');
    expect(screen.getByLabelText('Valor do ajuste').props.value).toBe('R$ 50,00');
  });

  it('mostra o 422 MOEDA_INCOMPATIVEL do servidor e preserva o formulário', async () => {
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        return resposta({
          code: 'MOEDA_INCOMPATIVEL',
          message: 'A moeda informada é diferente da moeda da conta.',
        }, 422);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    abrirNovoAjuste();
    preencherAjuste();
    fireEvent.press(screen.getByLabelText('Criar ajuste'));

    await screen.findByText('A moeda informada é diferente da moeda da conta.');
    expect(screen.getByLabelText('Descrição').props.value).toBe('Correção do saldo inicial');
  });

  it('não dispara duas criações de ajuste em dois toques no mesmo frame', async () => {
    let tentativas = 0;
    let liberarPost!: (valor: unknown) => void;
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        tentativas += 1;
        return new Promise(resolve => { liberarPost = resolve; });
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    abrirNovoAjuste();
    preencherAjuste();

    const botao = screen.getByLabelText('Criar ajuste');
    act(() => {
      fireEvent.press(botao);
      fireEvent.press(botao);
    });
    await waitFor(() => expect(tentativas).toBe(1));

    await act(async () => { liberarPost(resposta(ajustePositivo, 201)); });
    await screen.findByText('Ajuste criado.');
  });
});

describe('LancamentosScreen — edição de ajuste', () => {
  it('edita pela rota própria com a versao lida e sem Idempotency-Key', async () => {
    const envio: { url?: string; corpo?: Record<string, unknown>; cabecalhos?: Record<string, string> } = {};
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        envio.url = url;
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        envio.cabecalhos = options.headers as Record<string, string>;
        return resposta({
          ...ajustePositivo, direcaoAjuste: 'NEGATIVO', valorCentavos: 3000, versao: 5,
        });
      }
      return leituras({ lancamentos: [ajustePositivo] })(url);
    });
    renderLancamentos();

    await screen.findByText('Correção do saldo inicial');
    fireEvent.press(screen.getByLabelText('Editar ajuste Correção do saldo inicial'));
    await screen.findByText('Editar ajuste');
    expect(screen.getByLabelText('Tipo Ajuste de saldo').props.accessibilityState)
      .toMatchObject({ selected: true, disabled: true });
    expect(screen.getByLabelText('Direção Entrada').props.accessibilityState)
      .toMatchObject({ selected: true });
    expect(screen.queryByLabelText('Categoria Alimentação')).toBeNull();

    fireEvent.press(screen.getByLabelText('Direção Saída'));
    fireEvent.changeText(screen.getByLabelText('Valor do ajuste'), '30,00');
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.url).toMatch(/\/api\/financas\/ajustes\/99$/);
    expect(envio.corpo).toEqual({
      direcao: 'NEGATIVO',
      descricao: 'Correção do saldo inicial',
      valorCentavos: 3000,
      data: '2026-12-05',
      pagoEm: null,
      contaId: 12,
      observacao: null,
      versao: 4,
    });
    expect(envio.cabecalhos).not.toHaveProperty('Idempotency-Key');
    await screen.findByText('Ajuste atualizado.');
  });

  it('edita ajuste já pago preservando o pagoEm lido no corpo do PUT', async () => {
    const pago = { ...ajustePositivo, pagoEm: '2026-12-05' };
    const envio: { corpo?: Record<string, unknown> } = {};
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        return resposta({ ...pago, valorCentavos: 6000, versao: 5 });
      }
      return leituras({ lancamentos: [pago] })(url);
    });
    renderLancamentos();

    await screen.findByText('Correção do saldo inicial');
    fireEvent.press(screen.getByLabelText('Editar ajuste Correção do saldo inicial'));
    await screen.findByText('Editar ajuste');
    fireEvent.changeText(screen.getByLabelText('Valor do ajuste'), '60,00');
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo).toMatchObject({
      direcao: 'POSITIVO',
      valorCentavos: 6000,
      data: '2026-12-05',
      pagoEm: '2026-12-05',
      contaId: 12,
      versao: 4,
    });
    await screen.findByText('Ajuste atualizado.');
  });

  it('desmarcar "Já foi pago" na edição envia pagoEm nulo', async () => {
    const pago = { ...ajustePositivo, pagoEm: '2026-12-05' };
    const envio: { corpo?: Record<string, unknown> } = {};
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        return resposta({ ...ajustePositivo, versao: 5 });
      }
      return leituras({ lancamentos: [pago] })(url);
    });
    renderLancamentos();

    await screen.findByText('Correção do saldo inicial');
    fireEvent.press(screen.getByLabelText('Editar ajuste Correção do saldo inicial'));
    await screen.findByText('Editar ajuste');
    fireEvent.press(screen.getByLabelText('Já foi pago'));
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo).toMatchObject({ pagoEm: null, versao: 4, direcao: 'POSITIVO' });
    await screen.findByText('Ajuste atualizado.');
  });

  it('409 CONFLITO_CONCORRENCIA recarrega a lista e encerra a edição', async () => {
    let listas = 0;
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        return resposta({
          code: 'CONFLITO_CONCORRENCIA',
          message: 'O ajuste foi alterado por outra sessão. Recarregue e tente novamente.',
        }, 409);
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        listas += 1;
        return resposta(consulta([ajustePositivo]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao]);
    });
    renderLancamentos();

    await screen.findByText('Correção do saldo inicial');
    fireEvent.press(screen.getByLabelText('Editar ajuste Correção do saldo inicial'));
    await screen.findByText('Editar ajuste');
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await screen.findByText(
      'O ajuste foi alterado por outra sessão. Recarregue e tente novamente.');
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(2));
    expect(screen.queryByLabelText('Descrição')).toBeNull();
  });

  it('404 na edição recarrega a lista e encerra a edição', async () => {
    let listas = 0;
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        return resposta({ code: 'NAO_ENCONTRADO', message: 'Ajuste não encontrado.' }, 404);
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        listas += 1;
        return resposta(consulta([ajustePositivo]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao]);
    });
    renderLancamentos();

    await screen.findByText('Correção do saldo inicial');
    fireEvent.press(screen.getByLabelText('Editar ajuste Correção do saldo inicial'));
    await screen.findByText('Editar ajuste');
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await screen.findByText('Registro não encontrado. Atualize a lista.');
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(2));
    expect(screen.queryByLabelText('Descrição')).toBeNull();
  });
});

describe('LancamentosScreen — exclusão de ajuste', () => {
  it('exclui pela rota própria e recarrega; 404 encerra a confirmação e recarrega', async () => {
    const deletes: string[] = [];
    let falhar404 = false;
    let listas = 0;
    comModulos(async (url, options) => {
      if (options.method === 'DELETE') {
        deletes.push(url);
        if (falhar404) {
          return resposta({ code: 'NAO_ENCONTRADO', message: 'Ajuste não encontrado.' }, 404);
        }
        return { ok: true, status: 204 };
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        listas += 1;
        return resposta(consulta(listas === 1 ? [ajustePositivo, ajusteNegativo] : [ajusteNegativo]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao]);
    });
    renderLancamentos();

    await screen.findByText('Correção do saldo inicial');
    fireEvent.press(screen.getByLabelText('Excluir ajuste Correção do saldo inicial'));
    await screen.findByText('Excluir ajuste?');
    expect(screen.getByText(/O ajuste “Correção do saldo inicial” será excluído definitivamente/))
      .toBeTruthy();
    fireEvent.press(screen.getByLabelText('Excluir ajuste'));
    await screen.findByText('Ajuste excluído.');
    expect(deletes).toHaveLength(1);
    // A rota individual de lançamento recusa ajuste (422 AJUSTE_EM_ROTA_PROPRIA): a URL tem que ser a própria.
    expect(deletes[0]).toMatch(/\/api\/financas\/ajustes\/99$/);
    expect(deletes[0]).not.toContain('/lancamentos/');

    falhar404 = true;
    await waitFor(() => expect(screen.getByLabelText('Excluir ajuste Saque esquecido')
      .props.accessibilityState).toMatchObject({ disabled: false }));
    fireEvent.press(screen.getByLabelText('Excluir ajuste Saque esquecido'));
    await screen.findByText('Excluir ajuste?');
    fireEvent.press(screen.getByLabelText('Excluir ajuste'));
    await screen.findByText('Registro não encontrado. Atualize a lista.');
    expect(deletes).toHaveLength(2);
    expect(deletes[1]).toMatch(/\/api\/financas\/ajustes\/100$/);
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(3));
  });
});

describe('LancamentosScreen — filtro e histórico do ajuste', () => {
  it('aplica o filtro tipo=AJUSTE e mostra o resumo', async () => {
    const consultas: string[] = [];
    comModulos(async (url) => {
      if (url.includes('/api/financas/lancamentos/consulta')) {
        consultas.push(url);
        return resposta(consulta([ajustePositivo]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao]);
    });
    renderLancamentos();

    await screen.findByText('Correção do saldo inicial');
    fireEvent.press(screen.getByLabelText('Filtros'));
    fireEvent.press(screen.getByLabelText('Filtrar por tipo Ajuste de saldo'));
    fireEvent.press(screen.getByLabelText('Aplicar filtros'));

    await waitFor(() => expect(consultas.some(url => url.includes('tipo=AJUSTE'))).toBe(true));
    expect(screen.getByText('Tipo: Ajuste de saldo')).toBeTruthy();
  });

  it('mostra a direção do ajuste no histórico, sem IP/UA', async () => {
    const evento: EventoHistoricoLancamento = {
      id: 902,
      ocorridoEm: '2026-11-30T12:00:00.123456Z',
      autorUsuarioId: usuario.id,
      operacao: 'ALTERAR',
      antes: {
        id: 99, tipo: 'AJUSTE', direcaoAjuste: 'POSITIVO', descricao: 'Correção do saldo inicial',
        valorCentavos: 5000, moeda: 'BRL', data: '2026-12-05', pagoEm: null, contaId: 12,
        categoriaId: null, versao: 0, ip: '203.0.113.9', userAgent: 'curl/8',
      },
      depois: {
        id: 99, tipo: 'AJUSTE', direcaoAjuste: 'NEGATIVO', descricao: 'Correção do saldo inicial',
        valorCentavos: 5000, moeda: 'BRL', data: '2026-12-05', pagoEm: null, contaId: 12,
        categoriaId: null, versao: 1,
      },
    };
    comModulos(async (url) => {
      if (url.includes('/historico')) {
        return resposta({ itens: [evento], proximoCursor: null, temMais: false });
      }
      return leituras({ lancamentos: [ajustePositivo] })(url);
    });
    renderLancamentos();

    await screen.findByText('Correção do saldo inicial');
    fireEvent.press(screen.getByLabelText('Histórico do ajuste Correção do saldo inicial'));
    await screen.findByText('Alterado');
    expect(screen.getByText('Direção do ajuste')).toBeTruthy();
    expect(screen.getByText('Entrada')).toBeTruthy();
    expect(screen.getByText('Saída')).toBeTruthy();
    expect(screen.getByText('Você')).toBeTruthy();
    expect(screen.queryByText(/203\.0\.113/)).toBeNull();
    expect(screen.queryByText(/curl\/8/)).toBeNull();
  });
});

describe('LancamentosScreen — ajuste: rate limit, sessão e storage', () => {
  it('mostra a mensagem do servidor e respeita o Retry-After real', async () => {
    jest.useFakeTimers();
    try {
      comEscrita(async (_url, options) => {
        if (options.method === 'POST') {
          return resposta({
            code: 'MUITAS_REQUISICOES', message: 'Muitas requisições. Aguarde e tente novamente.',
          }, 429, { get: (nome: string) => (nome === 'Retry-After' ? '42' : null) });
        }
        return resposta([]);
      }, { lancamentos: [] });
      renderLancamentos();

      await screen.findByText('Nenhum lançamento por aqui');
      abrirNovoAjuste();
      preencherAjuste();
      fireEvent.press(screen.getByLabelText('Criar ajuste'));

      await screen.findByText('Muitas requisições. Aguarde e tente novamente.');
      expect(screen.getByText('Aguarde 42 segundos antes de tentar novamente.')).toBeTruthy();
      expect(screen.getByLabelText('Criar ajuste').props.accessibilityState)
        .toMatchObject({ disabled: true });

      act(() => { jest.advanceTimersByTime(42000); });
      await waitFor(() => expect(screen.getByLabelText('Criar ajuste').props.accessibilityState)
        .toMatchObject({ disabled: false }));
    } finally {
      jest.useRealTimers();
    }
  });

  it('401 na escrita encerra o formulário e delega ao fluxo de sessão existente', async () => {
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') return resposta({ code: 'NAO_AUTENTICADO' }, 401);
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    abrirNovoAjuste();
    preencherAjuste();
    fireEvent.press(screen.getByLabelText('Criar ajuste'));

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByLabelText('Descrição')).toBeNull();
  });

  it('não grava ajuste em AsyncStorage/SecureStore (carga, criação, exclusão e 401)', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    jest.mocked(SecureStore.setItemAsync).mockClear();
    let excluido = false;
    let falhar401 = false;
    try {
      comModulos(async (url, options) => {
        if (options.method === 'POST') {
          if (falhar401) return resposta({ code: 'NAO_AUTENTICADO' }, 401);
          return resposta(ajustePositivo, 201);
        }
        if (options.method === 'DELETE') {
          excluido = true;
          return { ok: true, status: 204 };
        }
        if (url.includes('/api/financas/lancamentos/consulta')) {
          return resposta(consulta(excluido ? [] : [ajustePositivo]));
        }
        if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
        return resposta([alimentacao]);
      });
      renderLancamentos();

      await screen.findByText('Correção do saldo inicial');
      fireEvent.press(screen.getByLabelText('Novo'));
      fireEvent.press(screen.getByLabelText('Tipo Ajuste de saldo'));
      preencherAjuste();
      fireEvent.press(screen.getByLabelText('Criar ajuste'));
      await screen.findByText('Ajuste criado.');

      await waitFor(() => expect(screen.getByLabelText(/^Excluir ajuste /)
        .props.accessibilityState).toMatchObject({ disabled: false }));
      fireEvent.press(screen.getByLabelText(/^Excluir ajuste /));
      await screen.findByText('Excluir ajuste?');
      fireEvent.press(screen.getByLabelText('Excluir ajuste'));
      await screen.findByText('Ajuste excluído.');

      falhar401 = true;
      await waitFor(() => expect(screen.getByLabelText('Novo').props.accessibilityState)
        .toMatchObject({ disabled: false }));
      fireEvent.press(screen.getByLabelText('Novo'));
      fireEvent.press(screen.getByLabelText('Tipo Ajuste de saldo'));
      preencherAjuste();
      fireEvent.press(screen.getByLabelText('Criar ajuste'));
      await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
      expect(screen.queryByLabelText('Descrição')).toBeNull();

      expect(setItem).not.toHaveBeenCalled();
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    } finally {
      setItem.mockRestore();
    }
  });
});

describe('LancamentosScreen — ajuste depois da transferência', () => {
  it('mantém a transferência como linha neutra e o ajuste como linha própria', async () => {
    const saida = perna('SAIDA', 12, { id: 40 });
    const entrada = perna('ENTRADA', 13, { id: 41 });
    comModulos(leituras({ lancamentos: [saida, entrada, ajustePositivo] }));
    renderLancamentos();

    await screen.findByText('Para a poupança');
    expect(screen.getByText('R$ 500,00')).toBeTruthy();
    expect(screen.getByText('+ R$ 50,00')).toBeTruthy();
    expect(screen.getByText('2 lançamentos carregados')).toBeTruthy();
  });
});
