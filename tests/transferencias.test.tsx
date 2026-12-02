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
  CategoriaFinanceira, ContaFinanceira, LancamentoFinanceiro, TransferenciaFinanceira,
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

const GRUPO = '7b0d1e2a-4c3f-4a55-9b7e-2f8c1d0a6e44';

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

function perna(
  direcao: 'SAIDA' | 'ENTRADA',
  contaId: number,
  campos: Partial<LancamentoFinanceiro> = {},
): LancamentoFinanceiro {
  return lancamento({
    tipo: 'TRANSFERENCIA',
    descricao: 'Para a poupança',
    valorCentavos: 50000,
    data: '2026-12-05',
    pagoEm: '2026-12-05',
    contaId,
    categoriaId: null,
    grupoTransferenciaId: GRUPO,
    direcaoTransferencia: direcao,
    ...campos,
  });
}

function transferencia(campos: Partial<TransferenciaFinanceira> = {}): TransferenciaFinanceira {
  return {
    grupoId: GRUPO,
    contaOrigemId: 12,
    contaDestinoId: 13,
    valorCentavos: 50000,
    moeda: 'BRL',
    data: '2026-12-05',
    pagoEm: '2026-12-05',
    descricao: 'Para a poupança',
    versao: 0,
    ...campos,
  };
}

const corrente = conta({ id: 12, nome: 'Conta corrente' });
const poupanca = conta({ id: 13, nome: 'Poupança' });
const alimentacao = categoria({ id: 2, nome: 'Alimentação' });
const restaurante = categoria({ id: 34, nome: 'Restaurante', categoriaPaiId: 2 });

const saida = perna('SAIDA', 12, { id: 40 });
const entrada = perna('ENTRADA', 13, { id: 41 });

/** Responde `/api/modulos` como ligado e delega as chamadas de lançamentos ao teste. */
function comModulos(handler: (url: string, options: RequestInit) => Promise<unknown>) {
  fetchMock.mockImplementation((url: string, options: RequestInit) => {
    if (String(url).endsWith('/api/modulos')) {
      return Promise.resolve(resposta({ tarefas: true, financas: true }));
    }
    return handler(String(url), options);
  });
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

function leituras(opcoes: {
  lancamentos?: LancamentoFinanceiro[];
  contas?: ContaFinanceira[];
  categorias?: CategoriaFinanceira[];
} = {}) {
  const lista = opcoes.lancamentos ?? [saida, entrada];
  const contas = opcoes.contas ?? [corrente, poupanca];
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

function abrirNovaTransferencia() {
  const abrir = screen.queryByLabelText('Novo') ?? screen.getByLabelText('Criar lançamento');
  fireEvent.press(abrir);
  fireEvent.press(screen.getByLabelText('Tipo Transferência'));
}

function preencherTransferencia(descricao = 'Para a poupança', valor = '500,00') {
  fireEvent.changeText(screen.getByLabelText('Descrição'), descricao);
  fireEvent.changeText(screen.getByLabelText('Valor da transferência'), valor);
}

function dataDaTransferencia(): string {
  return dataHojeApi();
}

describe('LancamentosScreen — transferência consolidada', () => {
  it('mostra as duas pernas como uma linha neutra, com origem → destino, status e badge', async () => {
    comModulos(leituras());
    renderLancamentos();

    await screen.findByText('Para a poupança');
    expect(screen.getByText('1 lançamento carregado')).toBeTruthy();
    expect(screen.getByText('05/12/2026 · Conta corrente → Poupança')).toBeTruthy();
    expect(screen.getByText('R$ 500,00')).toBeTruthy();
    expect(screen.queryByText('- R$ 500,00')).toBeNull();
    expect(screen.queryByText('+ R$ 500,00')).toBeNull();
    expect(screen.getByText('Transferência')).toBeTruthy();
    expect(screen.getByText('Pago em 05/12/2026')).toBeTruthy();
    expect(screen.getByLabelText(
      'Editar transferência Para a poupança (Conta corrente → Poupança, 05/12/2026)',
    )).toBeTruthy();
    expect(screen.queryByText(/ainda não exibe ajustes/)).toBeNull();
  });

  it('conta cada linha da lista: lançamento comum + transferência = dois itens', async () => {
    comModulos(leituras({ lancamentos: [lancamento(), saida, entrada] }));
    renderLancamentos();

    await screen.findByText('Almoço');
    expect(screen.getByText('2 lançamentos carregados')).toBeTruthy();
    expect(screen.getByText('- R$ 42,90')).toBeTruthy();
    expect(screen.getByText('R$ 500,00')).toBeTruthy();
  });

  it('marca o par incompleto como somente leitura com orientação própria', async () => {
    comModulos(leituras({ lancamentos: [saida] }));
    renderLancamentos();

    await screen.findByText('Para a poupança');
    expect(screen.getByText('Par incompleto')).toBeTruthy();
    expect(screen.getByText(
      'Par incompleto: a outra perna pode estar fora dos filtros aplicados. '
      + 'Ajuste os filtros ou recarregue a lista.')).toBeTruthy();
    expect(screen.queryByText(/suporte/i)).toBeNull();
    expect(screen.getByLabelText(
      'Editar transferência Para a poupança (Conta corrente → —, 05/12/2026)',
    ).props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByLabelText(
      'Excluir transferência Para a poupança (Conta corrente → —, 05/12/2026)',
    ).props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByLabelText(
      'Histórico da transferência Para a poupança (Conta corrente → —, 05/12/2026)',
    ).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('marca versões divergentes como somente leitura com orientação própria', async () => {
    comModulos(leituras({
      lancamentos: [saida, perna('ENTRADA', 13, { id: 41, versao: 1 })],
    }));
    renderLancamentos();

    await screen.findByText('Para a poupança');
    expect(screen.getByText('Versões divergentes')).toBeTruthy();
    expect(screen.getByText(
      'Versões divergentes: recarregue a lista e tente de novo; se persistir, avise o suporte.',
    )).toBeTruthy();
    expect(screen.getByLabelText(/^Editar transferência /).props.accessibilityState)
      .toMatchObject({ disabled: true });
    expect(screen.getByLabelText(/^Excluir transferência /).props.accessibilityState)
      .toMatchObject({ disabled: true });
  });

  it('não exclui nem abre histórico de par parcial: as ações ficam desabilitadas e nenhum DELETE é disparado', async () => {
    let deletes = 0;
    comModulos(async (_url, options) => {
      if (options.method === 'DELETE') {
        deletes += 1;
        return { ok: true, status: 204 };
      }
      if (_url.includes('/api/financas/lancamentos/consulta')) return resposta(consulta([saida]));
      if (_url.endsWith('/api/financas/contas?incluirArquivadas=true')) {
        return resposta([corrente, poupanca]);
      }
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Para a poupança');
    // Sem próxima página: a perna ausente pode estar fora dos filtros — nunca "avise o suporte".
    expect(screen.getByText(
      'Par incompleto: a outra perna pode estar fora dos filtros aplicados. '
      + 'Ajuste os filtros ou recarregue a lista.')).toBeTruthy();
    expect(screen.queryByText(/suporte/i)).toBeNull();

    const excluir = screen.getByLabelText(/^Excluir transferência /);
    expect(excluir.props.accessibilityState).toMatchObject({ disabled: true });
    const historico = screen.getByLabelText(/^Histórico da transferência /);
    expect(historico.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(excluir);
    fireEvent.press(historico);

    expect(screen.queryByText('Excluir transferência?')).toBeNull();
    expect(screen.queryByText('Histórico de Para a poupança')).toBeNull();
    expect(deletes).toBe(0);
  });

  it('par parcial com próxima página pede "Carregar mais" e completar o par libera o histórico', async () => {
    let pagina = 0;
    comModulos(async (url) => {
      if (url.includes('/api/financas/lancamentos/consulta')) {
        pagina += 1;
        return pagina === 1
          ? resposta(consulta([saida], { proximoCursor: 'c1', temMais: true }))
          : resposta(consulta([entrada]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) {
        return resposta([corrente, poupanca]);
      }
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Para a poupança');
    expect(screen.getByText(
      'Par incompleto: a outra perna pode estar na próxima página. '
      + 'Carregue mais lançamentos para completar o par.')).toBeTruthy();
    expect(screen.queryByText(/suporte/i)).toBeNull();
    expect(screen.getByLabelText(/^Histórico da transferência /).props.accessibilityState)
      .toMatchObject({ disabled: true });

    fireEvent.press(screen.getByLabelText('Carregar mais lançamentos'));
    await waitFor(() => expect(screen.queryByText(/Par incompleto/)).toBeNull());
    expect(screen.getByLabelText(/^Histórico da transferência /).props.accessibilityState)
      .toMatchObject({ disabled: false });
    expect(screen.getByLabelText(/^Excluir transferência /).props.accessibilityState)
      .toMatchObject({ disabled: false });
  });

  it('mostra pendente quando pagoEm é nulo e a conta arquivada usada pelo histórico', async () => {
    const antiga = conta({ id: 14, nome: 'Conta antiga', arquivada: true });
    comModulos(leituras({
      lancamentos: [
        perna('SAIDA', 14, { id: 40, pagoEm: null }),
        perna('ENTRADA', 13, { id: 41, pagoEm: null }),
      ],
      contas: [corrente, poupanca, antiga],
    }));
    renderLancamentos();

    await screen.findByText('Para a poupança');
    expect(screen.getByText('Pendente')).toBeTruthy();
    expect(screen.getByText('Conta arquivada')).toBeTruthy();
    expect(screen.getByText('05/12/2026 · Conta antiga → Poupança')).toBeTruthy();
  });
});

describe('LancamentosScreen — criação de transferência', () => {
  it('cria pelo modo Transferência com Idempotency-Key e o corpo do contrato', async () => {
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
    abrirNovaTransferencia();
    await screen.findByText('Nova transferência');
    preencherTransferencia();
    fireEvent.press(screen.getByLabelText('Transferir'));

    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo).toEqual({
      contaOrigemId: 12,
      contaDestinoId: 13,
      valorCentavos: 50000,
      data: dataDaTransferencia(),
      pagoEm: null,
      descricao: 'Para a poupança',
    });
    for (const campo of ['moeda', 'observacao', 'categoriaId', 'versao', 'tipo']) {
      expect(envio.corpo).not.toHaveProperty(campo);
    }
    expect(envio.cabecalhos?.['Idempotency-Key']).toMatch(/.+/);
    expect(screen.getByLabelText('Transferir').props.accessibilityState)
      .toMatchObject({ disabled: true, busy: true });
    // D41: todos os campos ficam bloqueados enquanto o POST está em voo.
    expect(screen.getByLabelText('Descrição').props.editable).toBe(false);
    expect(screen.getByLabelText('Valor da transferência').props.accessibilityState)
      .toMatchObject({ disabled: true });
    expect(screen.getByLabelText('Data da transferência').props.accessibilityState)
      .toMatchObject({ disabled: true });
    expect(screen.getByLabelText('Origem Conta corrente').props.accessibilityState)
      .toMatchObject({ disabled: true });
    expect(screen.getByLabelText('Destino Poupança').props.accessibilityState)
      .toMatchObject({ disabled: true });

    await act(async () => { liberarPost(resposta(transferencia(), 201)); });
    await screen.findByText('Transferência criada.');
    expect(screen.queryByLabelText('Descrição')).toBeNull();
  });

  it('cria paga com pagoEm de hoje', async () => {
    const envio: { corpo?: Record<string, unknown> } = {};
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        return resposta(transferencia({ pagoEm: dataHojeApi() }), 201);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    abrirNovaTransferencia();
    preencherTransferencia();
    fireEvent.press(screen.getByLabelText('Já foi pago'));
    fireEvent.press(screen.getByLabelText('Transferir'));

    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo?.pagoEm).toBe(dataHojeApi());
    await screen.findByText('Transferência criada.');
  });

  it('recusa origem igual ao destino antes de chamar a API', async () => {
    let posts = 0;
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') posts += 1;
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    abrirNovaTransferencia();
    preencherTransferencia();
    fireEvent.press(screen.getByLabelText('Origem Poupança'));
    fireEvent.press(screen.getByLabelText('Transferir'));

    await screen.findByText('Escolha contas diferentes.');
    expect(screen.getByText('Confira os campos destacados.')).toBeTruthy();
    expect(posts).toBe(0);
    expect(screen.getByLabelText('Descrição').props.value).toBe('Para a poupança');
  });

  it('mostra o 422 TRANSFERENCIA_MESMA_CONTA no campo de destino e preserva o formulário', async () => {
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        return resposta({
          code: 'TRANSFERENCIA_MESMA_CONTA',
          message: 'A conta de destino precisa ser diferente da de origem.',
          errors: [{
            campo: 'contaDestinoId',
            mensagem: 'A conta de destino precisa ser diferente da de origem.',
          }],
        }, 422);
      }
      return resposta([]);
    }, { lancamentos: [] });
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    abrirNovaTransferencia();
    preencherTransferencia();
    fireEvent.press(screen.getByLabelText('Transferir'));

    await screen.findAllByText('A conta de destino precisa ser diferente da de origem.');
    expect(screen.getByLabelText('Descrição').props.value).toBe('Para a poupança');
  });

  it('explica o 413 CORPO_MUITO_GRANDE e preserva o formulário', async () => {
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
    abrirNovaTransferencia();
    preencherTransferencia();
    fireEvent.press(screen.getByLabelText('Transferir'));

    await screen.findByText('O corpo da requisição excede o limite de 64 KB.');
    expect(screen.getByLabelText('Descrição').props.value).toBe('Para a poupança');
    expect(screen.getByLabelText('Valor da transferência').props.value).toBe('R$ 500,00');
  });

  it('avisa (sem bloquear) quando as contas usam moedas diferentes', async () => {
    const dolar = conta({ id: 13, nome: 'Conta em dólar', moeda: 'USD' });
    comModulos(leituras({ lancamentos: [], contas: [corrente, dolar] }));
    renderLancamentos();

    await screen.findByText('Nenhum lançamento por aqui');
    abrirNovaTransferencia();
    await screen.findByText(
      'As contas escolhidas usam moedas diferentes. '
      + 'A transferência precisa ser entre contas da mesma moeda.');
  });

  it('reusa a chave na retentativa idêntica e renova depois de sucesso', async () => {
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
    abrirNovaTransferencia();
    preencherTransferencia();
    fireEvent.press(screen.getByLabelText('Transferir'));
    await waitFor(() => expect(chaves).toHaveLength(1));
    await screen.findByText(
      'Não foi possível concluir a ação agora. Tente novamente em alguns instantes.');

    fireEvent.press(screen.getByLabelText('Transferir'));
    await waitFor(() => expect(chaves).toHaveLength(2));
    expect(chaves[1]).toBe(chaves[0]);

    fireEvent.changeText(screen.getByLabelText('Descrição'), 'Para a reserva');
    fireEvent.press(screen.getByLabelText('Transferir'));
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
    abrirNovaTransferencia();
    preencherTransferencia();

    const botao = screen.getByLabelText('Transferir');
    act(() => {
      fireEvent.press(botao);
      fireEvent.press(botao);
    });
    await waitFor(() => expect(tentativas).toBe(1));

    await act(async () => { liberarPost(resposta(transferencia(), 201)); });
    await screen.findByText('Transferência criada.');
  });
});

describe('LancamentosScreen — edição de transferência', () => {
  it('edita pela unidade com a versao das duas pernas e sem Idempotency-Key', async () => {
    const envio: { corpo?: Record<string, unknown>; cabecalhos?: Record<string, string> } = {};
    let listas = 0;
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        envio.cabecalhos = options.headers as Record<string, string>;
        return resposta(transferencia({ valorCentavos: 30000, versao: 3 }));
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        listas += 1;
        return resposta(consulta([saida, entrada]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) {
        return resposta([corrente, poupanca]);
      }
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Para a poupança');
    fireEvent.press(screen.getByLabelText(
      'Editar transferência Para a poupança (Conta corrente → Poupança, 05/12/2026)'));
    await screen.findByText('Editar transferência');
    expect(screen.getByLabelText('Tipo Transferência').props.accessibilityState)
      .toMatchObject({ selected: true, disabled: true });
    expect(screen.queryByLabelText('Categoria Alimentação')).toBeNull();
    expect(screen.queryByLabelText('Observação (opcional)')).toBeNull();

    fireEvent.changeText(screen.getByLabelText('Valor da transferência'), '300,00');
    fireEvent.press(screen.getByLabelText('Salvar transferência'));

    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo).toEqual({
      contaOrigemId: 12,
      contaDestinoId: 13,
      valorCentavos: 30000,
      data: '2026-12-05',
      pagoEm: '2026-12-05',
      descricao: 'Para a poupança',
      versao: 0,
    });
    expect(envio.cabecalhos).not.toHaveProperty('Idempotency-Key');
    await screen.findByText('Transferência atualizada.');
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(2));
  });

  it('409 CONFLITO_CONCORRENCIA recarrega a lista e encerra a edição', async () => {
    let listas = 0;
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        return resposta({
          code: 'CONFLITO_CONCORRENCIA',
          message: 'A transferência foi alterada por outra sessão. Recarregue e tente novamente.',
        }, 409);
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        listas += 1;
        return resposta(consulta([saida, entrada]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) {
        return resposta([corrente, poupanca]);
      }
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Para a poupança');
    fireEvent.press(screen.getByLabelText(
      'Editar transferência Para a poupança (Conta corrente → Poupança, 05/12/2026)'));
    await screen.findByText('Editar transferência');
    fireEvent.changeText(screen.getByLabelText('Descrição'), 'Para a reserva');
    fireEvent.press(screen.getByLabelText('Salvar transferência'));

    await screen.findByText(
      'A transferência foi alterada por outra sessão. Recarregue e tente novamente.');
    expect(screen.queryByLabelText('Descrição')).toBeNull();
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(2));
  });

  it('409 CONTA_ARQUIVADA na edição encerra e recarrega', async () => {
    let listas = 0;
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        return resposta({
          code: 'CONTA_ARQUIVADA',
          message: 'A conta está arquivada. Desarquive-a para usar.',
        }, 409);
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        listas += 1;
        return resposta(consulta([saida, entrada]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) {
        return resposta([corrente, poupanca]);
      }
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Para a poupança');
    fireEvent.press(screen.getByLabelText(
      'Editar transferência Para a poupança (Conta corrente → Poupança, 05/12/2026)'));
    await screen.findByText('Editar transferência');
    fireEvent.press(screen.getByLabelText('Salvar transferência'));

    await screen.findByText('A conta está arquivada. Desarquive-a para usar.');
    expect(screen.queryByLabelText('Descrição')).toBeNull();
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(2));
  });

  it('404 na edição recarrega a lista e encerra a edição', async () => {
    comModulos(async (url, options) => {
      if (options.method === 'PUT') {
        return resposta({
          code: 'NAO_ENCONTRADO',
          message: 'Transferência não encontrada.',
        }, 404);
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        return resposta(consulta([saida, entrada]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) {
        return resposta([corrente, poupanca]);
      }
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Para a poupança');
    fireEvent.press(screen.getByLabelText(
      'Editar transferência Para a poupança (Conta corrente → Poupança, 05/12/2026)'));
    await screen.findByText('Editar transferência');
    fireEvent.press(screen.getByLabelText('Salvar transferência'));

    await screen.findByText('Registro não encontrado. Atualize a lista.');
    expect(screen.queryByLabelText('Descrição')).toBeNull();
  });
});

describe('LancamentosScreen — exclusão de transferência', () => {
  it('exclui as duas pernas somente após confirmação, sem Idempotency-Key', async () => {
    let excluido = false;
    const urls: string[] = [];
    const cabecalhos: Record<string, string>[] = [];
    const base = leituras();
    comModulos(async (url, options) => {
      if (options.method === 'DELETE') {
        urls.push(url);
        cabecalhos.push(options.headers as Record<string, string>);
        excluido = true;
        return { ok: true, status: 204 };
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        return resposta(consulta(excluido ? [] : [saida, entrada]));
      }
      return base(url);
    });
    renderLancamentos();

    await screen.findByText('Para a poupança');
    fireEvent.press(screen.getByLabelText(
      'Excluir transferência Para a poupança (Conta corrente → Poupança, 05/12/2026)'));
    await screen.findByText('Excluir transferência?');
    expect(screen.getByText(
      'A transferência “Para a poupança” (Conta corrente → Poupança, 05/12/2026) será excluída '
      + 'definitivamente, nas duas contas. Esta ação não pode ser desfeita.')).toBeTruthy();
    expect(excluido).toBe(false);

    fireEvent.press(screen.getByLabelText('Excluir transferência'));
    await screen.findByText('Transferência excluída.');
    await screen.findByText('Nenhum lançamento por aqui');
    expect(excluido).toBe(true);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toMatch(
      new RegExp(`/api/financas/transferencias/${GRUPO}$`));
    expect(cabecalhos[0]).not.toHaveProperty('Idempotency-Key');
  });

  it('409 na exclusão mostra a mensagem do servidor e recarrega', async () => {
    let listas = 0;
    comModulos(async (url, options) => {
      if (options.method === 'DELETE') {
        return resposta({
          code: 'CONFLITO_CONCORRENCIA',
          message: 'A transferência foi alterada por outra sessão. Recarregue e tente novamente.',
        }, 409);
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        listas += 1;
        return resposta(consulta([saida, entrada]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) {
        return resposta([corrente, poupanca]);
      }
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Para a poupança');
    fireEvent.press(screen.getByLabelText(/^Excluir transferência /));
    await screen.findByText('Excluir transferência?');
    fireEvent.press(screen.getByLabelText('Excluir transferência'));

    await screen.findByText(
      'A transferência foi alterada por outra sessão. Recarregue e tente novamente.');
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(2));
  });

  it('401 na exclusão encerra a sessão e fecha a confirmação', async () => {
    comModulos(async (url, options) => {
      if (options.method === 'DELETE') {
        return resposta({ code: 'NAO_AUTENTICADO', message: 'Sessão expirada.' }, 401);
      }
      if (url.includes('/api/financas/lancamentos/consulta')) {
        return resposta(consulta([saida, entrada]));
      }
      if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) {
        return resposta([corrente, poupanca]);
      }
      return resposta([alimentacao, restaurante]);
    });
    renderLancamentos();

    await screen.findByText('Para a poupança');
    fireEvent.press(screen.getByLabelText(/^Excluir transferência /));
    await screen.findByText('Excluir transferência?');
    fireEvent.press(screen.getByLabelText('Excluir transferência'));

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByText('Excluir transferência?')).toBeNull();
  });
});

describe('LancamentosScreen — transferência: rate limit e sessão', () => {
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
      abrirNovaTransferencia();
      preencherTransferencia();
      fireEvent.press(screen.getByLabelText('Transferir'));

      await screen.findByText('Muitas requisições. Aguarde e tente novamente.');
      expect(screen.getByText('Aguarde 42 segundos antes de tentar novamente.')).toBeTruthy();
      expect(screen.getByLabelText('Transferir').props.accessibilityState)
        .toMatchObject({ disabled: true });

      act(() => { jest.advanceTimersByTime(42000); });
      await waitFor(() => expect(screen.getByLabelText('Transferir').props.accessibilityState)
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
    abrirNovaTransferencia();
    preencherTransferencia();
    fireEvent.press(screen.getByLabelText('Transferir'));

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByLabelText('Descrição')).toBeNull();
  });

  it('não grava transferência em AsyncStorage/SecureStore (carga, criação, exclusão e 401)', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    jest.mocked(SecureStore.setItemAsync).mockClear();
    let excluido = false;
    let falhar401 = false;
    try {
      const base = leituras();
      comModulos(async (url, options) => {
        if (options.method === 'POST') {
          if (falhar401) return resposta({ code: 'NAO_AUTENTICADO' }, 401);
          return resposta(transferencia(), 201);
        }
        if (options.method === 'DELETE') {
          excluido = true;
          return { ok: true, status: 204 };
        }
        if (url.includes('/api/financas/lancamentos/consulta')) {
          return resposta(consulta(excluido ? [] : [saida, entrada]));
        }
        return base(url);
      });
      renderLancamentos();

      await screen.findByText('Para a poupança');
      fireEvent.press(screen.getByLabelText('Novo'));
      fireEvent.press(screen.getByLabelText('Tipo Transferência'));
      preencherTransferencia();
      fireEvent.press(screen.getByLabelText('Transferir'));
      await screen.findByText('Transferência criada.');

      await waitFor(() => expect(screen.getByLabelText(/^Excluir transferência /)
        .props.accessibilityState).toMatchObject({ disabled: false }));
      fireEvent.press(screen.getByLabelText(/^Excluir transferência /));
      await screen.findByText('Excluir transferência?');
      fireEvent.press(screen.getByLabelText('Excluir transferência'));
      await screen.findByText('Transferência excluída.');

      falhar401 = true;
      await waitFor(() => expect(screen.getByLabelText('Novo').props.accessibilityState)
        .toMatchObject({ disabled: false }));
      fireEvent.press(screen.getByLabelText('Novo'));
      fireEvent.press(screen.getByLabelText('Tipo Transferência'));
      preencherTransferencia();
      fireEvent.press(screen.getByLabelText('Transferir'));
      await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
      expect(screen.queryByLabelText('Descrição')).toBeNull();

      expect(setItem).not.toHaveBeenCalled();
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    } finally {
      setItem.mockRestore();
    }
  });
});
