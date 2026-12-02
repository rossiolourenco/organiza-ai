import React from 'react';
import { BackHandler } from 'react-native';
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
import { formatarDataHoraApi } from '../src/domain/financas/data';
import {
  CategoriaFinanceira, ContaFinanceira, EventoHistoricoLancamento, LancamentoFinanceiro,
} from '../src/types/financas';

jest.mock('expo-router', () => {
  // O histórico usa `useFocusEffect` para o "Voltar" do Android; sem navegador no teste, o efeito vira um
  // `useEffect` comum (o componente só é montado quando a tela está ativa).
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

function resposta(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body };
}

function consulta(itens: LancamentoFinanceiro[]) {
  return { itens, proximoCursor: null, temMais: false };
}

const corrente = {
  id: 12, nome: 'Conta corrente', tipo: 'CORRENTE', saldoInicialCentavos: 0,
  dataSaldoInicial: '2026-01-01', moeda: 'BRL', cor: null, icone: null, arquivada: false,
  arquivadoEm: null, versao: 0, criadoEm: '2026-11-29T15:04:05.123456Z',
  atualizadoEm: '2026-11-29T15:04:05.123456Z',
} as ContaFinanceira;

const carteira = { ...corrente, id: 13, nome: 'Poupança' } as ContaFinanceira;

const categoria = {
  id: 2, nome: 'Alimentação', natureza: 'DESPESA', categoriaPaiId: null, cor: null, icone: null,
  arquivada: false, arquivadoEm: null, versao: 0, criadoEm: '2026-11-29T15:04:05.123456Z',
  atualizadoEm: '2026-11-29T15:04:05.123456Z',
} as CategoriaFinanceira;

const restaurante = { ...categoria, id: 34, nome: 'Restaurante', categoriaPaiId: 2 } as CategoriaFinanceira;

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

const almoco = lancamento();
const grupo = '7b0d1e2a-4c3f-4a55-9b7e-2f8c1d0a6e44';
const pernaSaida = lancamento({
  id: 40, tipo: 'TRANSFERENCIA', descricao: 'Para a poupança', valorCentavos: 50000,
  data: '2026-12-05', pagoEm: '2026-12-05', contaId: 12, categoriaId: null,
  grupoTransferenciaId: grupo, direcaoTransferencia: 'SAIDA', observacao: null,
});
const pernaEntrada = lancamento({
  ...pernaSaida, id: 41, contaId: 13, direcaoTransferencia: 'ENTRADA',
});

const snapshotAntes = {
  id: 71, tipo: 'DESPESA', descricao: 'Almoço', valorCentavos: 4290, moeda: 'BRL',
  data: '2026-11-29', pagoEm: '2026-11-29', contaId: 12, categoriaId: 34,
  observacao: 'Restaurante', versao: 0,
  ip: '203.0.113.9', userAgent: 'curl/8', espacoId: 3,
};
const snapshotDepois = {
  id: 71, tipo: 'DESPESA', descricao: 'Almoço de equipe', valorCentavos: 5990, moeda: 'BRL',
  data: '2026-11-29', pagoEm: null, contaId: 12, categoriaId: 34,
  observacao: null, versao: 1,
};

const alteracao: EventoHistoricoLancamento = {
  id: 902,
  ocorridoEm: '2026-11-30T12:00:00.123456Z',
  autorUsuarioId: 1,
  operacao: 'ALTERAR',
  antes: snapshotAntes,
  depois: snapshotDepois,
  // Campos que a rota não devolve: a tela nunca pode renderizá-los.
  ip: '203.0.113.9',
  userAgent: 'curl/8',
  espacoId: 3,
} as EventoHistoricoLancamento;

const criacao: EventoHistoricoLancamento = {
  id: 901,
  ocorridoEm: '2026-11-29T15:00:00Z',
  autorUsuarioId: null,
  operacao: 'CRIAR',
  antes: null,
  depois: { ...snapshotAntes, ip: undefined, userAgent: undefined, espacoId: undefined },
};

function leituras(opcoes: { lancamentos?: LancamentoFinanceiro[] } = {}) {
  const lista = opcoes.lancamentos ?? [almoco];
  return async (url: string) => {
    if (url.includes('/api/financas/lancamentos/consulta')) return resposta(consulta(lista));
    if (url.endsWith('/api/financas/contas?incluirArquivadas=true')) {
      return resposta([corrente, carteira]);
    }
    if (url.endsWith('/api/financas/categorias?incluirArquivadas=true')) {
      return resposta([categoria, restaurante]);
    }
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

function comHistorico(
  historicoHandler: (url: string, options: RequestInit) => Promise<unknown>,
  opcoes: Parameters<typeof leituras>[0] = {},
) {
  const base = leituras(opcoes);
  comModulos((url, options) => (url.includes('/historico')
    ? historicoHandler(url, options) : base(url)));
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

function urlsDeHistorico(): string[] {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter(url => url.includes('/historico'));
}

function urlsDeConsulta(): string[] {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter(url => url.includes('/api/financas/lancamentos/consulta'));
}

describe('LancamentosScreen — histórico em tela própria', () => {
  it('abre o histórico do lançamento, mostra antes/depois e nunca IP/UA', async () => {
    comHistorico(async () => resposta({
      itens: [alteracao, criacao], proximoCursor: null, temMais: false,
    }));
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Histórico do lançamento Almoço'));

    await screen.findByText('Histórico de Almoço');
    expect(urlsDeHistorico()).toEqual([
      `${API_ORIGIN}/api/financas/lancamentos/71/historico?limite=50`,
    ]);
    expect(screen.getByText('Alterado')).toBeTruthy();
    expect(screen.getByText('Criado')).toBeTruthy();
    expect(screen.getByText('Você')).toBeTruthy();
    expect(screen.getByText('Autor não disponível')).toBeTruthy();
    expect(screen.getByText(formatarDataHoraApi(alteracao.ocorridoEm) as string)).toBeTruthy();
    expect(screen.getByText('Almoço de equipe')).toBeTruthy();
    expect(screen.getByText('R$ 59,90')).toBeTruthy();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);

    // PII/campos técnicos do snapshot não são renderizados.
    expect(screen.queryByText('203.0.113.9')).toBeNull();
    expect(screen.queryByText('curl/8')).toBeNull();
    expect(screen.queryByText('userAgent')).toBeNull();
    expect(screen.queryByText('espacoId')).toBeNull();
  });

  it('abre o histórico da perna de saída de uma transferência', async () => {
    comHistorico(async () => resposta({ itens: [], proximoCursor: null, temMais: false }), {
      lancamentos: [pernaSaida, pernaEntrada],
    });
    renderLancamentos();

    await screen.findByText('Para a poupança');
    fireEvent.press(screen.getByLabelText(
      'Histórico da transferência Para a poupança (Conta corrente → Poupança, 05/12/2026)'));

    await screen.findByText('Histórico de Para a poupança');
    expect(urlsDeHistorico()[0]).toBe(
      `${API_ORIGIN}/api/financas/lancamentos/40/historico?limite=50`);
    expect(screen.getByText('Nenhuma alteração registrada')).toBeTruthy();
  });

  it('pagina o histórico com o cursor e não duplica eventos', async () => {
    const maisAntigo = { ...criacao, id: 900, operacao: 'CRIAR' };
    let pagina = 0;
    comHistorico(async () => {
      pagina += 1;
      if (pagina === 1) {
        return resposta({ itens: [alteracao], proximoCursor: '901', temMais: true });
      }
      return resposta({ itens: [alteracao, maisAntigo], proximoCursor: null, temMais: false });
    });
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Histórico do lançamento Almoço'));
    await screen.findByText('Histórico de Almoço');
    fireEvent.press(screen.getByLabelText('Carregar mais histórico'));

    await waitFor(() => expect(urlsDeHistorico()).toHaveLength(2));
    expect(urlsDeHistorico()[1]).toBe(
      `${API_ORIGIN}/api/financas/lancamentos/71/historico?limite=50&cursor=901`);
    expect(screen.getAllByText('Alterado')).toHaveLength(1);
    expect(screen.getByText('Criado')).toBeTruthy();
    expect(screen.queryByLabelText('Carregar mais histórico')).toBeNull();
  });

  it('404 explica que o lançamento não existe mais e oferece tentar novamente', async () => {
    comHistorico(async () => resposta({ code: 'NAO_ENCONTRADO' }, 404));
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Histórico do lançamento Almoço'));

    await screen.findByText(
      'Este lançamento não existe mais. O histórico não está disponível.');
    expect(screen.getByLabelText('Tentar novamente')).toBeTruthy();
  });

  it('401 no histórico encerra a sessão', async () => {
    comHistorico(async () => resposta({ code: 'NAO_AUTENTICADO' }, 401));
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Histórico do lançamento Almoço'));

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByText('Histórico de Almoço')).toBeNull();
  });

  it('Voltar retorna à lista preservada, sem recarregar', async () => {
    comHistorico(async () => resposta({
      itens: [alteracao], proximoCursor: null, temMais: false,
    }));
    renderLancamentos();

    await screen.findByText('Almoço');
    const consultasAntes = urlsDeConsulta().length;
    fireEvent.press(screen.getByLabelText('Histórico do lançamento Almoço'));
    await screen.findByText('Histórico de Almoço');
    fireEvent.press(screen.getByLabelText('Voltar'));

    await screen.findByText('Almoço');
    expect(urlsDeConsulta()).toHaveLength(consultasAntes);
  });

  it('o botão Voltar do Android fecha o histórico e consome o evento', async () => {
    const adicionar = jest.spyOn(BackHandler, 'addEventListener');
    try {
      comHistorico(async () => resposta({
        itens: [alteracao], proximoCursor: null, temMais: false,
      }));
      renderLancamentos();

      await screen.findByText('Almoço');
      fireEvent.press(screen.getByLabelText('Histórico do lançamento Almoço'));
      await screen.findByText('Histórico de Almoço');

      const chamada = adicionar.mock.calls.find(([evento]) => evento === 'hardwareBackPress');
      expect(chamada).toBeTruthy();
      const tratar = chamada?.[1];
      let tratado: boolean | null | undefined = false;
      act(() => { tratado = tratar?.(); });

      expect(tratado).toBe(true);
      await screen.findByText('Almoço');
      expect(screen.queryByText('Histórico de Almoço')).toBeNull();
    } finally {
      adicionar.mockRestore();
    }
  });

  it('401 no "Carregar mais" do histórico encerra a sessão e não busca outra página', async () => {
    let chamadas = 0;
    comHistorico(async () => {
      chamadas += 1;
      if (chamadas === 1) {
        return resposta({ itens: [alteracao], proximoCursor: '901', temMais: true });
      }
      return resposta({ code: 'NAO_AUTENTICADO' }, 401);
    });
    renderLancamentos();

    await screen.findByText('Almoço');
    fireEvent.press(screen.getByLabelText('Histórico do lançamento Almoço'));
    await screen.findByText('Histórico de Almoço');
    fireEvent.press(screen.getByLabelText('Carregar mais histórico'));

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(chamadas).toBe(2);
    expect(screen.queryByText('Histórico de Almoço')).toBeNull();
    expect(screen.queryByText('Alterado')).toBeNull();
  });

  it('não grava histórico em AsyncStorage/SecureStore', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    jest.mocked(SecureStore.setItemAsync).mockClear();
    try {
      comHistorico(async () => resposta({
        itens: [alteracao], proximoCursor: null, temMais: false,
      }));
      renderLancamentos();

      await screen.findByText('Almoço');
      fireEvent.press(screen.getByLabelText('Histórico do lançamento Almoço'));
      await screen.findByText('Histórico de Almoço');

      expect(setItem).not.toHaveBeenCalled();
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    } finally {
      setItem.mockRestore();
    }
  });
});
