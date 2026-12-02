import React from 'react';
import { RefreshControl } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import LancamentosScreen from '../src/features/financas/LancamentosScreen';
import { AuthProvider } from '../src/state/AuthProvider';
import { ModuloProvider } from '../src/state/ModuloProvider';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { sessionStorage } from '../src/services/sessionStorage';
import { dataHojeApi, formatarDataApi } from '../src/domain/financas/data';
import { marcarFinancasAlteradas } from '../src/domain/financas/revalidacao';
import {
  limparMemoriaLancamentoRapido, solicitarFormularioCompleto,
} from '../src/domain/financas/lancamento-rapido';
import {
  CategoriaFinanceira, ContaFinanceira, LancamentoFinanceiro,
} from '../src/types/financas';

const mockEfeitosFoco: (() => void | (() => void))[] = [];

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true,
  }),
  usePathname: () => '/financas/lancamentos',
  // A tela recarrega no foco quando outra aba escreveu; o teste dispara o efeito manualmente.
  useFocusEffect: (effect: () => void | (() => void)) => { mockEfeitosFoco.push(effect); },
}));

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
  mockEfeitosFoco.length = 0;
  limparMemoriaLancamentoRapido();
  jest.mocked(sessionStorage.read).mockResolvedValue(usuario);
  jest.mocked(sessionStorage.write).mockResolvedValue(undefined);
});

function resposta(body: unknown, status = 200, headers?: { get: (nome: string) => string | null }) {
  return { ok: status < 400, status, headers, json: async () => body };
}

/** Página da consulta com os itens dados (sem cursor, a menos que o cenário peça). */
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
    observacao: 'Restaurante',
    versao: 0,
    criadoEm: '2026-11-29T15:04:05.123456Z',
    atualizadoEm: '2026-11-29T15:04:05.123456Z',
    ...campos,
  };
}

const corrente = conta({ id: 12, nome: 'Conta corrente' });
const carteira = conta({ id: 13, nome: 'Carteira' });
const contaAntiga = conta({ id: 14, nome: 'Conta antiga', arquivada: true,
  arquivadoEm: '2026-12-01T10:00:00Z' });
const contaAntigaNaoUsada = conta({ id: 15, nome: 'Conta arquivada', arquivada: true,
  arquivadoEm: '2026-12-01T10:00:00Z' });

const alimentacao = categoria({ id: 2, nome: 'Alimentação' });
const restaurante = categoria({ id: 34, nome: 'Restaurante', categoriaPaiId: 2 });
const salario = categoria({ id: 36, nome: 'Salário', natureza: 'RECEITA' });
const mercadoAntigo = categoria({ id: 35, nome: 'Mercado antigo', arquivada: true,
  arquivadoEm: '2026-12-01T10:00:00Z' });
const categoriaArquivadaNaoUsada = categoria({ id: 40, nome: 'Categoria arquivada',
  arquivada: true, arquivadoEm: '2026-12-01T10:00:00Z' });

const almoco = lancamento({ id: 71, descricao: 'Almoço' });
const salarioNovembro = lancamento({
  id: 72, tipo: 'RECEITA', descricao: 'Salário de novembro', valorCentavos: 500000,
  data: '2026-12-01', pagoEm: null, categoriaId: 36, observacao: null,
  versao: 0,
});

/** Responde `/api/modulos` como ligado e delega as chamadas de lançamentos ao teste. */
function comModulos(handler: (url: string, options: RequestInit) => Promise<unknown>) {
  fetchMock.mockImplementation((url: string, options: RequestInit) => {
    if (String(url).endsWith('/api/modulos')) {
      return Promise.resolve(resposta({ tarefas: true, financas: true }));
    }
    return handler(String(url), options);
  });
}

/** Handler de leitura padrão da tela (consulta paginada + contas + categorias). */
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

/** Combina as leituras padrão com uma escrita (POST/PUT/DELETE) do cenário. */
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

function digitarDescricao(texto: string) {
  fireEvent.changeText(screen.getByLabelText('Descrição'), texto);
}

function digitarValor(texto: string) {
  fireEvent.changeText(screen.getByLabelText('Valor do lançamento'), texto);
}

function digitarData(texto: string) {
  fireEvent.changeText(screen.getByLabelText('Data do lançamento'), texto);
}

function preencherNovoLancamento(descricao = 'Almoço', valor = '42,90') {
  digitarDescricao(descricao);
  digitarValor(valor);
  fireEvent.press(screen.getByLabelText('Categoria Alimentação › Restaurante'));
}

describe('LancamentosScreen — lista', () => {
  it('mantém a ordem do servidor e mostra sinal, data pt-BR, conta, categoria e status', async () => {
    comModulos(leituras());
    renderLancamentos();

    await screen.findByText('Salário de novembro');
    const edicoes = screen.getAllByLabelText(/^Editar lançamento /);
    expect(edicoes.map(botao => botao.props.accessibilityLabel)).toEqual([
      'Editar lançamento Salário de novembro',
      'Editar lançamento Almoço',
    ]);
    expect(screen.getByText('+ R$ 5.000,00')).toBeTruthy();
    expect(screen.getByText('- R$ 42,90')).toBeTruthy();
    expect(screen.getByText('01/12/2026 · Conta corrente · Salário')).toBeTruthy();
    expect(screen.getByText('29/11/2026 · Conta corrente · Alimentação › Restaurante')).toBeTruthy();
    expect(screen.getByText('Pago em 30/11/2026')).toBeTruthy();
    expect(screen.getByText('Pendente')).toBeTruthy();
    expect(screen.getByText('Despesa')).toBeTruthy();
    expect(screen.getByText('Receita')).toBeTruthy();
    expect(screen.getByText('2 lançamentos carregados')).toBeTruthy();

    // Contas e categorias vêm com as arquivadas para resolver nome/caminho do histórico (D108/D110).
    expect(fetchMock.mock.calls.some(([url]) => String(url)
      .endsWith('/api/financas/contas?incluirArquivadas=true'))).toBe(true);
    expect(fetchMock.mock.calls.some(([url]) => String(url)
      .endsWith('/api/financas/categorias?incluirArquivadas=true'))).toBe(true);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('usuarioId'))).toBe(false);
  });

  it('marca conta e categoria arquivadas usadas pelo lançamento', async () => {
    comModulos(leituras({
      lancamentos: [lancamento({ id: 73, descricao: 'Compra antiga', contaId: 14, categoriaId: 35 })],
      contas: [corrente, contaAntiga],
      categorias: [alimentacao, mercadoAntigo],
    }));
    renderLancamentos();

    await screen.findByText('Compra antiga');
    expect(screen.getByText('Conta arquivada')).toBeTruthy();
    expect(screen.getByText('Categoria arquivada')).toBeTruthy();
    expect(screen.getByText('29/11/2026 · Conta antiga · Mercado antigo')).toBeTruthy();
  });

  it('mostra carregando enquanto as três listas não chegam', async () => {
    let liberar!: (valor: unknown) => void;
    const pendente = new Promise(resolve => { liberar = resolve; });
    comModulos(async (url) => {
      if (url.includes('/api/financas/lancamentos/consulta')) return pendente;
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText(/Carregando lançamentos/);
    await act(async () => { liberar(resposta(consulta([almoco]))); });
    await screen.findByText('Almoço');
    expect(screen.queryByText(/Carregando lançamentos/)).toBeNull();
  });

  it('mostra o vazio com ação de criar', async () => {
    comModulos(leituras({ lancamentos: [] }));
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await screen.findByText('Novo lançamento');
    expect(screen.getByLabelText('Descrição')).toBeTruthy();
  });

  it('mostra erro de carga (falha em qualquer lista) e recarrega ao tocar em Tentar novamente', async () => {
    let chamadas = 0;
    comModulos(async (url) => {
      if (url.includes('/api/financas/lancamentos/consulta')) {
        chamadas += 1;
        if (chamadas === 1) throw new Error('network');
        return resposta(consulta([almoco]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText(
      'Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.');
    // Sem a carga conjunta não há lista nem formulário com selects incompletos: "Novo" fica desabilitado (D34).
    expect(screen.queryByText('Almoço')).toBeNull();
    expect(screen.getByLabelText('Novo').props.accessibilityState)
      .toMatchObject({ disabled: true });
    fireEvent.press(screen.getByLabelText('Tentar novamente'));
    await screen.findByText('Almoço');
    expect(screen.getByLabelText('Novo').props.accessibilityState)
      .toMatchObject({ disabled: false });
    expect(chamadas).toBe(2);
  });

  it('não repassa mensagem crua de corpo fora do contrato', async () => {
    comModulos(async (url) => {
      if (url.includes('/api/financas/lancamentos/consulta')) return resposta({ lancamentos: [] });
      return resposta([]);
    });
    renderLancamentos();

    await screen.findByText('Não foi possível concluir a ação. Tente novamente.');
    expect(screen.queryByText('Resposta inesperada do servidor.')).toBeNull();
    expect(screen.getByLabelText('Tentar novamente')).toBeTruthy();
  });

  it('401 na carga encerra a sessão e não renderiza a lista', async () => {
    comModulos(async () => resposta({ code: 'NAO_AUTENTICADO', message: 'Sessão expirada.' }, 401));
    renderLancamentos();

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByText('Nenhum lançamento por aqui')).toBeNull();
  });

  it('exibe um 400 da consulta com a mensagem do servidor e recarrega no retry', async () => {
    let chamadas = 0;
    comModulos(async (url) => {
      if (url.includes('/api/financas/lancamentos/consulta')) {
        chamadas += 1;
        if (chamadas === 1) {
          return resposta({
            code: 'VALOR_INVALIDO',
            message: 'Período inválido: a data inicial é maior que a final.',
            errors: [{ campo: 'ate', mensagem: 'A data final deve ser igual ou posterior à inicial.' }],
          }, 400);
        }
        return resposta(consulta([almoco]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Período inválido: a data inicial é maior que a final.');
    expect(screen.queryByText('Almoço')).toBeNull();
    fireEvent.press(screen.getByLabelText('Tentar novamente'));
    await screen.findByText('Almoço');
    expect(chamadas).toBe(2);
  });

  it('exibe ajuste criado no web na lista (a falha fechada da F1-T03 foi removida)', async () => {
    const ajuste = lancamento({
      id: 99, tipo: 'AJUSTE', descricao: 'Correção do saldo inicial', valorCentavos: 5000,
      pagoEm: null, categoriaId: null, direcaoAjuste: 'POSITIVO', observacao: null,
    });
    comModulos(async (url) => {
      if (url.includes('/api/financas/lancamentos/consulta')) {
        return resposta(consulta([almoco, ajuste]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Correção do saldo inicial');
    expect(screen.queryByText(/ainda não exibe ajustes/)).toBeNull();
    expect(screen.getByText('Almoço')).toBeTruthy();
    expect(screen.getByText('+ R$ 50,00')).toBeTruthy();
    expect(screen.getByText('Ajuste de entrada')).toBeTruthy();
    expect(screen.getByText('29/11/2026 · Conta corrente · Sem categoria')).toBeTruthy();
    expect(screen.getByText('Pendente')).toBeTruthy();
    expect(screen.getByText('2 lançamentos carregados')).toBeTruthy();
  });

  it('não permite pull-to-refresh com o formulário aberto (protege o que foi digitado)', async () => {
    comModulos(leituras());
    renderLancamentos();

    await screen.findByText('Almoço');
    expect(screen.UNSAFE_queryAllByType(RefreshControl)).toHaveLength(1);

    fireEvent.press(screen.getByLabelText('Novo'));
    await screen.findByText('Novo lançamento');
    expect(screen.UNSAFE_queryAllByType(RefreshControl)).toHaveLength(0);
  });
});

describe('LancamentosScreen — criação', () => {
  it('valida localmente antes de chamar a API', async () => {
    let posts = 0;
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') posts += 1;
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    fireEvent.press(screen.getByLabelText('Criar lançamento'));

    await screen.findByText('Confira os campos destacados.');
    expect(screen.getByText('Informe a descrição do lançamento.')).toBeTruthy();
    expect(screen.getByText('Informe o valor.')).toBeTruthy();
    expect(screen.getByText('Escolha a categoria do lançamento.')).toBeTruthy();
    expect(posts).toBe(0);
  });

  it('cria pendente com Idempotency-Key, centavos e sem moeda/pago no corpo', async () => {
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
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(envio.corpo).toBeTruthy());

    expect(envio.corpo).toEqual({
      tipo: 'DESPESA',
      descricao: 'Almoço',
      valorCentavos: 4290,
      data: dataHojeApi(),
      pagoEm: null,
      contaId: 12,
      categoriaId: 34,
      observacao: null,
    });
    expect(envio.corpo).not.toHaveProperty('moeda');
    expect(envio.corpo).not.toHaveProperty('pago');
    expect(envio.cabecalhos?.['Idempotency-Key']).toMatch(/.+/);
    expect(screen.getByLabelText('Criar lançamento').props.accessibilityState)
      .toMatchObject({ disabled: true, busy: true });

    await act(async () => { liberarPost(resposta(lancamento({ descricao: 'Almoço' }), 201)); });
    await screen.findByText('Lançamento criado.');
    expect(screen.queryByLabelText('Descrição')).toBeNull();
  });

  it('bloqueia todos os campos enquanto o envio está em voo', async () => {
    let liberarPost!: (valor: unknown) => void;
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        return new Promise(resolve => { liberarPost = resolve; });
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));

    await waitFor(() => expect(screen.getByLabelText('Descrição').props.editable).toBe(false));
    expect(screen.getByLabelText('Observação (opcional)').props.editable).toBe(false);
    expect(screen.getByLabelText('Valor do lançamento').props.accessibilityState)
      .toMatchObject({ disabled: true });
    expect(screen.getByLabelText('Data do lançamento').props.accessibilityState)
      .toMatchObject({ disabled: true });
    for (const label of ['Tipo Despesa', 'Tipo Receita', 'Conta Conta corrente',
      'Categoria Alimentação › Restaurante']) {
      expect(screen.getByLabelText(label).props.accessibilityState).toMatchObject({ disabled: true });
    }
    expect(screen.getByLabelText('Já foi pago').props.accessibilityState)
      .toMatchObject({ disabled: true });

    await act(async () => { liberarPost(resposta(lancamento(), 201)); });
    await screen.findByText('Lançamento criado.');
  });

  it('cria pago com pagoEm de hoje e mostra a data do pagamento', async () => {
    const envio: { corpo?: Record<string, unknown> } = {};
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        return resposta(lancamento({ pagoEm: dataHojeApi() }), 201);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Já foi pago'));
    expect(screen.getByText(`Pago em ${formatarDataApi(dataHojeApi())}`)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));

    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo?.pagoEm).toBe(dataHojeApi());
    await screen.findByText('Lançamento criado.');
  });

  it('filtra a categoria pela natureza, limpa a incompatível e envia o tipo escolhido', async () => {
    const envio: { corpo?: Record<string, unknown> } = {};
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        return resposta(lancamento({ tipo: 'RECEITA', categoriaId: 36 }), 201);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    expect(screen.getByLabelText('Categoria Alimentação')).toBeTruthy();
    expect(screen.getByLabelText('Categoria Alimentação › Restaurante')).toBeTruthy();
    expect(screen.queryByLabelText('Categoria Salário')).toBeNull();

    fireEvent.press(screen.getByLabelText('Categoria Alimentação › Restaurante'));
    fireEvent.press(screen.getByLabelText('Tipo Receita'));
    expect(screen.queryByLabelText('Categoria Alimentação › Restaurante')).toBeNull();
    expect(screen.getByLabelText('Categoria Salário')).toBeTruthy();

    digitarDescricao('Salário');
    digitarValor('5000,00');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await screen.findByText('Escolha a categoria do lançamento.');

    fireEvent.press(screen.getByLabelText('Categoria Salário'));
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo).toMatchObject({ tipo: 'RECEITA', categoriaId: 36 });
    await screen.findByText('Lançamento criado.');
  });

  it('mostra o aviso de RN-014 sem bloquear o envio', async () => {
    const envio: { corpo?: Record<string, unknown> } = {};
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        return resposta(lancamento({ data: '2026-11-01' }), 201);
      }
      return resposta([]);
    }, {
      lancamentos: [],
      contas: [conta({ id: 12, dataSaldoInicial: '2026-11-20' })],
    });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    digitarData('01/11/2026');

    await screen.findByText(
      'Esta data é anterior ao saldo inicial da conta (20/11/2026). '
      + 'O lançamento é aceito, mas não entra no saldo.');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo?.data).toBe('2026-11-01');
    await screen.findByText('Lançamento criado.');
  });

  it('não mostra o aviso de RN-014 com data igual ou posterior ao saldo inicial', async () => {
    comModulos(leituras({ lancamentos: [], contas: [conta({ dataSaldoInicial: '2026-11-20' })] }));
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    digitarData('20/11/2026');
    expect(screen.queryByText(/anterior ao saldo inicial/)).toBeNull();
  });

  it('mostra errors[] por campo e preserva o formulário no POST inválido', async () => {
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        return resposta({
          code: 'NATUREZA_INCOMPATIVEL',
          message: 'A categoria da despesa precisa ser de despesa.',
          errors: [{ campo: 'categoriaId', mensagem: 'A categoria da despesa precisa ser de despesa.' }],
        }, 422);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));

    await screen.findAllByText('A categoria da despesa precisa ser de despesa.');
    expect(screen.getAllByText('A categoria da despesa precisa ser de despesa.').length)
      .toBeGreaterThanOrEqual(1);
    expect(screen.getByLabelText('Descrição').props.value).toBe('Almoço');
    expect(screen.getByLabelText('Valor do lançamento').props.value).toBe('R$ 42,90');
  });

  it('explica o 413 CORPO_MUITO_GRANDE com a mensagem do servidor', async () => {
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        return resposta({
          code: 'CORPO_MUITO_GRANDE',
          message: 'O corpo da requisição excede o limite de 64 KB.',
        }, 413);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));

    await screen.findByText('O corpo da requisição excede o limite de 64 KB.');
    expect(screen.getByLabelText('Descrição').props.value).toBe('Almoço');
  });

  it('mostra errors[] de descrição, valor, data, conta e observação', async () => {
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        return resposta({
          code: 'DADOS_INVALIDOS',
          message: 'Confira os campos.',
          errors: [
            { campo: 'descricao', mensagem: 'Descrição recusada.' },
            { campo: 'valorCentavos', mensagem: 'Valor recusado.' },
            { campo: 'data', mensagem: 'Data recusada.' },
            { campo: 'contaId', mensagem: 'Conta recusada.' },
            { campo: 'observacao', mensagem: 'Observação recusada.' },
          ],
        }, 400);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));

    await screen.findByText('Confira os dados informados e tente novamente.');
    for (const mensagem of [
      'Descrição recusada.', 'Valor recusado.', 'Data recusada.', 'Conta recusada.', 'Observação recusada.',
    ]) {
      expect(screen.getByText(mensagem)).toBeTruthy();
    }
    fireEvent.changeText(screen.getByLabelText('Descrição'), 'Almoço correto');
    expect(screen.queryByText('Descrição recusada.')).toBeNull();
  });

  it('explica o 422 MOEDA_INCOMPATIVEL pela mensagem do servidor', async () => {
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        return resposta({
          code: 'MOEDA_INCOMPATIVEL',
          message: 'A moeda do lançamento precisa ser a da conta: BRL.',
        }, 422);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));

    await screen.findByText('A moeda do lançamento precisa ser a da conta: BRL.');
    expect(screen.getByLabelText('Descrição').props.value).toBe('Almoço');
  });

  it('409 CONTA_ARQUIVADA no POST preserva o formulário e reusa a chave na retentativa', async () => {
    const chaves: string[] = [];
    let arquivada = true;
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        chaves.push((options.headers as Record<string, string>)['Idempotency-Key']);
        if (arquivada) {
          arquivada = false;
          return resposta({
            code: 'CONTA_ARQUIVADA',
            message: 'A conta está arquivada. Desarquive-a para usar.',
          }, 409);
        }
        return resposta(lancamento(), 201);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));

    await screen.findByText('A conta está arquivada. Desarquive-a para usar.');
    expect(screen.getByLabelText('Descrição').props.value).toBe('Almoço');

    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(chaves).toHaveLength(2));
    expect(chaves[1]).toBe(chaves[0]);
    await screen.findByText('Lançamento criado.');
  });

  it('reusa a chave na retentativa do mesmo payload e renova ao mudar os dados', async () => {
    const chaves: string[] = [];
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        chaves.push((options.headers as Record<string, string>)['Idempotency-Key']);
        return resposta({ message: 'Falha temporária.' }, 500);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(chaves).toHaveLength(1));
    await screen.findByText(
      'Não foi possível concluir a ação agora. Tente novamente em alguns instantes.');

    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(chaves).toHaveLength(2));
    expect(chaves[1]).toBe(chaves[0]);

    digitarDescricao('Almoço de equipe');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(chaves).toHaveLength(3));
    expect(chaves[2]).not.toBe(chaves[0]);
  });

  it('renova a Idempotency-Key depois de sucesso e em 422 reutilizada', async () => {
    const chaves: string[] = [];
    let reutilizada = true;
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        chaves.push((options.headers as Record<string, string>)['Idempotency-Key']);
        if (reutilizada) {
          reutilizada = false;
          return resposta({ code: 'CHAVE_IDEMPOTENCIA_REUTILIZADA' }, 422);
        }
        return resposta(lancamento({ descricao: 'Almoço' }), 201);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(chaves).toHaveLength(1));
    await screen.findByText(
      'Esta ação já foi enviada com outros dados. Recarregue a lista e tente novamente.');

    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(chaves).toHaveLength(2));
    expect(chaves[1]).not.toBe(chaves[0]);
    await screen.findByText('Lançamento criado.');

    fireEvent.press(screen.getByLabelText('Novo'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(chaves).toHaveLength(3));
    expect(chaves[2]).not.toBe(chaves[1]);
  });

  it('fecha e reabre o formulário com nova chave, mas reusa na retentativa sem fechar', async () => {
    const chaves: string[] = [];
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        chaves.push((options.headers as Record<string, string>)['Idempotency-Key']);
        return resposta({ message: 'Falha temporária.' }, 500);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(chaves).toHaveLength(1));
    await screen.findByText(
      'Não foi possível concluir a ação agora. Tente novamente em alguns instantes.');

    // Retentativa sem fechar: mesma chave (mesmo payload).
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(chaves).toHaveLength(2));
    expect(chaves[1]).toBe(chaves[0]);
    await waitFor(() => expect(screen.getByLabelText('Cancelar').props.accessibilityState)
      .toMatchObject({ disabled: false }));

    // Fechar e reabrir é uma nova sessão de formulário: mesma payload, chave nova (D42).
    fireEvent.press(screen.getByLabelText('Cancelar'));
    await waitFor(() => expect(screen.queryByLabelText('Descrição')).toBeNull());
    fireEvent.press(screen.getByLabelText('Novo'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    await waitFor(() => expect(chaves).toHaveLength(3));
    expect(chaves[2]).not.toBe(chaves[0]);
  });

  it('não dispara duas criações em dois toques no mesmo frame', async () => {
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
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();

    const botao = screen.getByLabelText('Criar lançamento');
    act(() => {
      fireEvent.press(botao);
      fireEvent.press(botao);
    });
    await waitFor(() => expect(tentativas).toBe(1));

    await act(async () => { liberarPost(resposta(lancamento(), 201)); });
    await screen.findByText('Lançamento criado.');
  });

  it('401 na escrita encerra o formulário e delega ao fluxo de sessão existente', async () => {
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') return resposta({ code: 'NAO_AUTENTICADO' }, 401);
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    fireEvent.press(screen.getByLabelText('Criar lançamento'));
    preencherNovoLancamento();
    fireEvent.press(screen.getByLabelText('Criar lançamento'));

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByLabelText('Descrição')).toBeNull();
  });
});

describe('LancamentosScreen — edição concorrente', () => {
  it('desmarca "Já foi pago" na edição e envia pagoEm nulo', async () => {
    let corpoEnviado: Record<string, unknown> | null = null;
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        corpoEnviado = JSON.parse(String(options.body)) as Record<string, unknown>;
        return resposta({ ...almoco, pagoEm: null, versao: 1 });
      }
      if (url.includes('/api/financas/lancamentos/consulta')) return resposta(consulta([almoco]));
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Editar lançamento Almoço'));
    await screen.findByText('Editar lançamento');
    expect(screen.getByTestId('lancamento-pago-em')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Já foi pago'));
    expect(screen.queryByTestId('lancamento-pago-em')).toBeNull();
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await waitFor(() => expect(corpoEnviado).toBeTruthy());
    expect(corpoEnviado).toMatchObject({ pagoEm: null, versao: 0 });
    await screen.findByText('Lançamento atualizado.');
  });

  it('marca pago na edição e envia pagoEm de hoje', async () => {
    let corpoEnviado: Record<string, unknown> | null = null;
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        corpoEnviado = JSON.parse(String(options.body)) as Record<string, unknown>;
        return resposta({ ...salarioNovembro, pagoEm: dataHojeApi(), versao: 1 });
      }
      if (url.includes('/api/financas/lancamentos/consulta')) return resposta(consulta([salarioNovembro]));
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao, restaurante, salario]);
    });
    renderLancamentos();

    await screen.findByText('Salário de novembro');
    fireEvent.press(screen.getByLabelText('Editar lançamento Salário de novembro'));
    await screen.findByText('Editar lançamento');
    expect(screen.queryByText(/^Pago em /)).toBeNull();

    fireEvent.press(screen.getByLabelText('Já foi pago'));
    expect(screen.getByTestId('lancamento-pago-em')).toBeTruthy();
    expect(screen.getByText(`Pago em ${formatarDataApi(dataHojeApi())}`)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await waitFor(() => expect(corpoEnviado).toBeTruthy());
    expect(corpoEnviado).toMatchObject({ pagoEm: dataHojeApi(), versao: 0 });
    await screen.findByText('Lançamento atualizado.');
  });

  it('envia a versao lida e mostra conta/categoria arquivadas somente na edição da que já usa', async () => {
    const envio: { corpo?: Record<string, unknown>; cabecalhos?: Record<string, string> } = {};
    let listas = 0;
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        envio.cabecalhos = options.headers as Record<string, string>;
        return resposta(lancamento({ descricao: 'Compra antiga', versao: 3 }));
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        listas += 1;
        return resposta(consulta([lancamento({
          id: 73, descricao: 'Compra antiga', contaId: 14, categoriaId: 35, versao: 2,
        })]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) {
        return resposta([corrente, contaAntiga, contaAntigaNaoUsada]);
      }
      return resposta([alimentacao, restaurante, mercadoAntigo, categoriaArquivadaNaoUsada]);
    });
    renderLancamentos();

    await screen.findByText('Compra antiga');
    fireEvent.press(screen.getByLabelText('Editar lançamento Compra antiga'));
    await screen.findByText('Editar lançamento');

    expect(screen.getByLabelText('Conta Conta antiga (arquivada)').props.accessibilityState)
      .toMatchObject({ selected: true });
    expect(screen.getByLabelText('Categoria Mercado antigo (arquivada)').props.accessibilityState)
      .toMatchObject({ selected: true });
    // As demais arquivadas não são oferecidas para um lançamento novo/edição de outro histórico.
    expect(screen.queryByLabelText('Conta Conta arquivada (arquivada)')).toBeNull();
    expect(screen.queryByLabelText('Categoria Categoria arquivada (arquivada)')).toBeNull();

    fireEvent.press(screen.getByLabelText('Salvar alterações'));
    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo).toEqual({
      tipo: 'DESPESA',
      descricao: 'Compra antiga',
      valorCentavos: 4290,
      data: '2026-11-29',
      pagoEm: '2026-11-30',
      contaId: 14,
      categoriaId: 35,
      observacao: 'Restaurante',
      versao: 2,
    });
    expect(envio.cabecalhos).not.toHaveProperty('Idempotency-Key');
    await screen.findByText('Lançamento atualizado.');
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(2));
  });

  it('409 CONFLITO_CONCORRENCIA na edição recarrega a lista e encerra a edição', async () => {
    let listas = 0;
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        return resposta({
          code: 'CONFLITO_CONCORRENCIA',
          message: 'O lançamento foi alterado por outra sessão. Recarregue e tente novamente.',
        }, 409);
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        listas += 1;
        return resposta(consulta([almoco]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Editar lançamento Almoço'));
    await screen.findByText('Editar lançamento');
    digitarDescricao('Almoço de equipe');
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await screen.findByText(
      'O lançamento foi alterado por outra sessão. Recarregue e tente novamente.');
    expect(screen.queryByLabelText('Descrição')).toBeNull();
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(2));
  });

  it('404 na edição recarrega a lista e encerra a edição', async () => {
    comModulos(async (_url, options) => {
      if (options.method === 'PUT') {
        return resposta({ code: 'NAO_ENCONTRADO', message: 'Lançamento não encontrado.' }, 404);
      }
      if (_url.includes('/api/financas/lancamentos/consulta')) return resposta(consulta([almoco]));
      if (_url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Editar lançamento Almoço'));
    await screen.findByText('Editar lançamento');
    digitarDescricao('Almoço de equipe');
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await screen.findByText('Registro não encontrado. Atualize a lista.');
    expect(screen.queryByLabelText('Descrição')).toBeNull();
  });

  it('409 CATEGORIA_ARQUIVADA na edição encerra e recarrega', async () => {
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        return resposta({
          code: 'CATEGORIA_ARQUIVADA',
          message: 'A categoria está arquivada. Desarquive-a para usar.',
        }, 409);
      }
      if (url.includes('/api/financas/lancamentos/consulta')) return resposta(consulta([almoco]));
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Editar lançamento Almoço'));
    await screen.findByText('Editar lançamento');
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await screen.findByText('A categoria está arquivada. Desarquive-a para usar.');
    expect(screen.queryByLabelText('Descrição')).toBeNull();
  });
});

describe('LancamentosScreen — exclusão', () => {
  it('exclui somente após confirmação, sem Idempotency-Key', async () => {
    let excluido = false;
    const cabecalhos: Record<string, string>[] = [];
    const base = leituras({ lancamentos: [almoco] });
    comModulos(async (url, options) => {
      if (options.method === 'DELETE') {
        cabecalhos.push(options.headers as Record<string, string>);
        excluido = true;
        return { ok: true, status: 204 };
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        return resposta(consulta(excluido ? [] : [almoco]));
      }
      return base(url);
    });
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Excluir lançamento Almoço'));
    await screen.findByText('Excluir lançamento?');
    expect(screen.getByText(
      '“Almoço” será excluído definitivamente. Esta ação não pode ser desfeita.')).toBeTruthy();
    expect(excluido).toBe(false);
    fireEvent.press(screen.getByLabelText('Excluir lançamento'));

    await screen.findByText('Lançamento excluído.');
    await screen.findByText('Nenhum lançamento por aqui');
    expect(excluido).toBe(true);
    expect(cabecalhos).toHaveLength(1);
    expect(cabecalhos[0]).not.toHaveProperty('Idempotency-Key');
  });

  it('409 na exclusão mostra a mensagem do servidor e recarrega', async () => {
    let listas = 0;
    comModulos(async (url, options) => {
      if (options.method === 'DELETE') {
        return resposta({
          code: 'CONFLITO_CONCORRENCIA',
          message: 'O lançamento foi alterado por outra sessão. Recarregue e tente novamente.',
        }, 409);
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        listas += 1;
        return resposta(consulta([almoco]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Excluir lançamento Almoço'));
    await screen.findByText('Excluir lançamento?');
    fireEvent.press(screen.getByLabelText('Excluir lançamento'));

    await screen.findByText(
      'O lançamento foi alterado por outra sessão. Recarregue e tente novamente.');
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(2));
  });

  it('401 na exclusão encerra a sessão e fecha a confirmação', async () => {
    comModulos(async (url, options) => {
      if (options.method === 'DELETE') {
        return resposta({ code: 'NAO_AUTENTICADO', message: 'Sessão expirada.' }, 401);
      }
      if (url.includes('/api/financas/lancamentos/consulta')) return resposta(consulta([almoco]));
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Excluir lançamento Almoço'));
    await screen.findByText('Excluir lançamento?');
    fireEvent.press(screen.getByLabelText('Excluir lançamento'));

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByText('Excluir lançamento?')).toBeNull();
  });

  it('não dispara duas exclusões em dois toques no mesmo frame', async () => {
    let acoes = 0;
    let liberar!: (valor: unknown) => void;
    comModulos(async (url, options) => {
      if (options.method === 'DELETE') {
        acoes += 1;
        return new Promise(resolve => { liberar = resolve; });
      }
      if (url.includes('/api/financas/lancamentos/consulta')) return resposta(consulta([almoco]));
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) return resposta([corrente]);
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Excluir lançamento Almoço'));
    await screen.findByText('Excluir lançamento?');
    const botao = screen.getByLabelText('Excluir lançamento');
    act(() => {
      fireEvent.press(botao);
      fireEvent.press(botao);
    });
    await waitFor(() => expect(acoes).toBe(1));

    await act(async () => { liberar({ ok: true, status: 204 }); });
    await screen.findByText('Lançamento excluído.');
  });
});

describe('LancamentosScreen — rate limit', () => {
  it('mostra a mensagem do servidor e respeita o Retry-After no envio', async () => {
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
      fireEvent.press(screen.getByLabelText('Criar lançamento'));
      preencherNovoLancamento();
      fireEvent.press(screen.getByLabelText('Criar lançamento'));

      await screen.findByText('Muitas requisições. Aguarde e tente novamente.');
      expect(screen.getByText('Aguarde 42 segundos antes de tentar novamente.')).toBeTruthy();
      expect(screen.getByLabelText('Criar lançamento').props.accessibilityState)
        .toMatchObject({ disabled: true });

      act(() => { jest.advanceTimersByTime(42000); });
      await waitFor(() => expect(screen.getByLabelText('Criar lançamento').props.accessibilityState)
        .toMatchObject({ disabled: false }));
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('LancamentosScreen — persistência', () => {
  it('não grava lançamento em AsyncStorage/SecureStore (carga, criação, exclusão e 401)', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    jest.mocked(SecureStore.setItemAsync).mockClear();
    let excluido = false;
    let falhar401 = false;
    try {
      const base = leituras({ lancamentos: [] });
      comModulos(async (url, options) => {
        if (options.method === 'POST') {
          if (falhar401) return resposta({ code: 'NAO_AUTENTICADO' }, 401);
          return resposta(lancamento(), 201);
        }
        if (options.method === 'DELETE') {
          excluido = true;
          return { ok: true, status: 204 };
        }
        if (url.includes('/api/financas/lancamentos/consulta')) {
          return resposta(consulta(excluido ? [] : [almoco]));
        }
        return base(url);
      });
      renderLancamentos();

      await screen.findByText('Almoço');
      fireEvent.press(screen.getByLabelText('Novo'));
      preencherNovoLancamento();
      fireEvent.press(screen.getByLabelText('Criar lançamento'));
      await screen.findByText('Lançamento criado.');

      await waitFor(() => expect(screen.getByLabelText('Excluir lançamento Almoço')
        .props.accessibilityState).toMatchObject({ disabled: false }));
      fireEvent.press(screen.getByLabelText('Excluir lançamento Almoço'));
      await screen.findByText('Excluir lançamento?');
      fireEvent.press(screen.getByLabelText('Excluir lançamento'));
      await screen.findByText('Lançamento excluído.');

      // 401 na escrita: encerra a sessão e o formulário, sem tocar em storage de dados financeiros.
      falhar401 = true;
      await waitFor(() => expect(screen.getByLabelText('Novo').props.accessibilityState)
        .toMatchObject({ disabled: false }));
      fireEvent.press(screen.getByLabelText('Novo'));
      preencherNovoLancamento();
      fireEvent.press(screen.getByLabelText('Criar lançamento'));
      await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
      expect(screen.queryByLabelText('Descrição')).toBeNull();

      expect(setItem).not.toHaveBeenCalled();
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    } finally {
      setItem.mockRestore();
    }
  });
});

describe('LancamentosScreen — revalidação por escrita em outra aba (F1-T09)', () => {
  function urlsDaConsulta() {
    return fetchMock.mock.calls
      .map(([url]) => String(url))
      .filter(url => url.includes('/api/financas/lancamentos/consulta'));
  }

  it('recarrega no foco somente quando outra aba registrou uma escrita', async () => {
    comModulos(leituras());
    renderLancamentos();

    await screen.findByText('Almoço');
    const chamadasIniciais = urlsDaConsulta().length;
    expect(mockEfeitosFoco.length).toBeGreaterThan(0);

    // Foco sem escrita (ex.: trocar de aba e voltar) não faz requisição nova.
    act(() => { mockEfeitosFoco[mockEfeitosFoco.length - 1](); });
    expect(urlsDaConsulta()).toHaveLength(chamadasIniciais);

    // Lançamento rápido marcou a revisão: o próximo foco recarrega a primeira página.
    act(() => { marcarFinancasAlteradas(); });
    await act(async () => { mockEfeitosFoco[mockEfeitosFoco.length - 1](); });
    await waitFor(() => expect(urlsDaConsulta().length).toBe(chamadasIniciais + 1));
  });

  it('abre o formulário completo em branco quando o rápido pede "Usar formulário completo"', async () => {
    comModulos(leituras({ lancamentos: [] }));
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    act(() => { solicitarFormularioCompleto(1); });
    await act(async () => { mockEfeitosFoco[mockEfeitosFoco.length - 1](); });
    await screen.findByText('Novo lançamento');
    expect(screen.getByLabelText('Tipo Despesa').props.accessibilityState)
      .toMatchObject({ selected: true });
    expect(screen.getByLabelText('Descrição').props.value).toBe('');
  });

  it('não sobrescreve formulário aberto nem seleção em voo quando o rápido pede o formulário completo', async () => {
    comModulos(leituras());
    renderLancamentos();
    await screen.findByText('Almoço');

    fireEvent.press(screen.getByLabelText('Novo'));
    fireEvent.changeText(screen.getByLabelText('Descrição'), 'Rascunho preservado');
    act(() => { solicitarFormularioCompleto(1); });
    await act(async () => { mockEfeitosFoco[mockEfeitosFoco.length - 1](); });
    expect(screen.getByLabelText('Descrição').props.value).toBe('Rascunho preservado');
    expect(screen.getByText('Novo lançamento')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Cancelar'));
    await waitFor(() => expect(screen.queryByText('Novo lançamento')).toBeNull());
    fireEvent.press(screen.getByLabelText('Selecionar'));
    act(() => { solicitarFormularioCompleto(1); });
    await act(async () => { mockEfeitosFoco[mockEfeitosFoco.length - 1](); });
    expect(screen.queryByText('Novo lançamento')).toBeNull();
  });
});
