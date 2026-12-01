import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ContasScreen from '../src/features/financas/ContasScreen';
import { AuthProvider } from '../src/state/AuthProvider';
import { ModuloProvider } from '../src/state/ModuloProvider';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { sessionStorage } from '../src/services/sessionStorage';
import { ContaFinanceira, ContaSaldo, SaldosDoEspaco } from '../src/types/financas';

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true,
  }),
  usePathname: () => '/financas/contas',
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
    cor: '#2F6FED',
    icone: 'bank',
    arquivada: false,
    arquivadoEm: null,
    versao: 3,
    criadoEm: '2026-11-29T15:04:05.123456Z',
    atualizadoEm: '2026-11-29T15:04:05.123456Z',
    ...campos,
  };
}

function saldoConta(campos: Partial<ContaSaldo> = {}): ContaSaldo {
  return {
    contaId: 12,
    nome: 'Conta corrente',
    tipo: 'CORRENTE',
    moeda: 'BRL',
    arquivada: false,
    saldoInicialCentavos: 100000,
    dataSaldoInicial: '2026-01-01',
    saldoRealizadoCentavos: 124900,
    saldoPrevistoCentavos: 104900,
    ...campos,
  };
}

function saldosDoEspaco(campos: Partial<SaldosDoEspaco> = {}): SaldosDoEspaco {
  return {
    hoje: '2026-11-29',
    data: '2026-11-29',
    moeda: 'BRL',
    contas: [saldoConta()],
    totalRealizadoCentavos: 124900,
    totalPrevistoCentavos: 104900,
    ...campos,
  };
}

type Handler = (url: string, options: RequestInit) => Promise<unknown>;

/** Responde `/api/modulos` como ligado e roteia contas/saldos para cada teste. */
function comRotas(rotas: { contas?: Handler; saldos?: Handler } = {}) {
  const contas = rotas.contas ?? (async () => resposta([]));
  const saldos = rotas.saldos ?? (async () => resposta(saldosDoEspaco()));
  fetchMock.mockImplementation((url: string, options: RequestInit) => {
    const texto = String(url);
    if (texto.endsWith('/api/modulos')) {
      return Promise.resolve(resposta({ tarefas: true, financas: true }));
    }
    if (texto.includes('/api/financas/saldos')) return saldos(texto, options);
    if (texto.includes('/api/financas/contas')) return contas(texto, options);
    return Promise.reject(new Error(`URL inesperada: ${texto}`));
  });
}

function chamadasSaldos(): string[] {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter(url => url.includes('/api/financas/saldos'));
}

function ultimaChamadaSaldos(): string {
  const chamadas = chamadasSaldos();
  return chamadas[chamadas.length - 1];
}

function renderContas() {
  return render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 0, left: 0, right: 0, bottom: 0 },
    }}>
      <ThemeProvider>
        <AuthProvider>
          <ModuloProvider>
            <ContasScreen />
          </ModuloProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

function campoDaData() {
  return screen.getByLabelText('Data de referência');
}

describe('ContasScreen — card de saldos', () => {
  it('mostra realizado/previsto por conta e os totais exatamente como vieram, sem somar', async () => {
    // Totais de propósito incoerentes com as linhas: o servidor é a autoridade (D168).
    comRotas({
      contas: async () => resposta([conta(), conta({ id: 13, nome: 'Poupança', tipo: 'POUPANCA' })]),
      saldos: async () => resposta(saldosDoEspaco({
        contas: [
          saldoConta(),
          saldoConta({
            contaId: 13, nome: 'Poupança', tipo: 'POUPANCA',
            saldoInicialCentavos: 500, saldoRealizadoCentavos: 500, saldoPrevistoCentavos: 500,
          }),
        ],
        totalRealizadoCentavos: 999999,
        totalPrevistoCentavos: 777777,
      })),
    });
    renderContas();

    await screen.findByText('Conta corrente');
    expect(await screen.findByText('Realizado R$ 1.249,00 · Previsto R$ 1.049,00')).toBeTruthy();
    expect(screen.getByText('Realizado R$ 5,00 · Previsto R$ 5,00')).toBeTruthy();
    // Totais literais do corpo — a soma das linhas seria R$ 1.254,00.
    expect(screen.getByText('R$ 9.999,99')).toBeTruthy();
    expect(screen.getByText('R$ 7.777,77')).toBeTruthy();
    expect(screen.queryByText('R$ 1.254,00')).toBeNull();
    expect(screen.getByText('Realizado em 29/11/2026')).toBeTruthy();
    expect(screen.getByText('Previsto em 29/11/2026')).toBeTruthy();
  });

  it('primeira carga omite data e o campo recebe o hoje do servidor', async () => {
    comRotas({ contas: async () => resposta([conta()]) });
    renderContas();

    await screen.findByText('Conta corrente');
    await waitFor(() => expect(campoDaData().props.value).toBe('29/11/2026'));
    expect(chamadasSaldos()[0]).not.toContain('data=');
    expect(chamadasSaldos()[0]).toContain('incluirArquivadas=false');
  });

  it('não apaga a data parcial digitada quando a primeira resposta chega', async () => {
    let liberar!: (valor: unknown) => void;
    const pendente = new Promise(resolve => { liberar = resolve; });
    comRotas({
      contas: async () => resposta([conta()]),
      saldos: () => pendente,
    });
    renderContas();

    await screen.findByText('Carregando saldos…');
    // Data parcial: o `CampoData` emite `null`, mas o usuário tocou no campo (D65).
    fireEvent.changeText(campoDaData(), '15');
    expect(campoDaData().props.value).toBe('15');

    await act(async () => { liberar(resposta(saldosDoEspaco())); });
    await screen.findByText('Realizado em 29/11/2026');

    expect(campoDaData().props.value).toBe('15');
  });

  it('Ver saldo envia a data digitada e Hoje reconsulta sem data', async () => {
    comRotas({
      contas: async () => resposta([conta()]),
      saldos: async url => resposta(saldosDoEspaco({
        data: url.includes('data=2026-12-31') ? '2026-12-31' : '2026-11-29',
      })),
    });
    renderContas();

    await screen.findByText('Realizado em 29/11/2026');

    fireEvent.changeText(campoDaData(), '31122026');
    fireEvent.press(screen.getByLabelText('Ver saldo'));

    await screen.findByText('Realizado em 31/12/2026');
    expect(ultimaChamadaSaldos()).toContain('data=2026-12-31');
    expect(campoDaData().props.value).toBe('31/12/2026');

    fireEvent.press(screen.getByLabelText('Hoje'));

    await screen.findByText('Realizado em 29/11/2026');
    expect(ultimaChamadaSaldos()).not.toContain('data=');
    expect(campoDaData().props.value).toBe('29/11/2026');
  });

  it('resposta de 31/12 resolvida depois da de 15/01 não sobrescreve a mais nova', async () => {
    const pendentes: ((valor: unknown) => void)[] = [];
    comRotas({
      contas: async () => resposta([conta()]),
      saldos: async (url) => {
        // Carga inicial (sem data) responde; as consultas seguintes ficam pendentes para o teste ordenar.
        if (!url.includes('data=')) return resposta(saldosDoEspaco());
        return new Promise(resolve => { pendentes.push(resolve); });
      },
    });
    renderContas();

    await screen.findByText('Realizado em 29/11/2026');

    // Consulta antiga (31/12) e, com ela em voo, o toggle dispara a mais nova (o servidor aplica 15/01).
    fireEvent.changeText(campoDaData(), '31122026');
    fireEvent.press(screen.getByLabelText('Ver saldo'));
    await waitFor(() => expect(pendentes).toHaveLength(1));
    fireEvent.press(screen.getByLabelText('Incluir contas arquivadas no saldo'));
    await waitFor(() => expect(pendentes).toHaveLength(2));

    // A mais nova (15/01) chega primeiro e é a que fica.
    await act(async () => {
      pendentes[1](resposta(saldosDoEspaco({
        data: '2026-01-15', totalRealizadoCentavos: 249800, totalPrevistoCentavos: 209800,
      })));
    });
    await screen.findByText('Realizado em 15/01/2026');
    expect(screen.getByText('R$ 2.498,00')).toBeTruthy();

    // A antiga (31/12) chega depois e é descartada pela geração.
    await act(async () => {
      pendentes[0](resposta(saldosDoEspaco({
        data: '2026-12-31',
        contas: [saldoConta({ saldoRealizadoCentavos: 777777, saldoPrevistoCentavos: 777777 })],
        totalRealizadoCentavos: 777777,
        totalPrevistoCentavos: 777777,
      })));
    });
    await waitFor(() => expect(screen.queryByText('R$ 7.777,77')).toBeNull());
    expect(screen.getByText('Realizado em 15/01/2026')).toBeTruthy();
    expect(screen.queryByText('Realizado em 31/12/2026')).toBeNull();
    expect(screen.getByText('R$ 2.498,00')).toBeTruthy();
  });

  it('não consulta com a data vazia e mostra o recado no campo', async () => {
    comRotas({ contas: async () => resposta([conta()]) });
    renderContas();

    await screen.findByText('Conta corrente');
    await waitFor(() => expect(campoDaData().props.value).toBe('29/11/2026'));
    const antes = chamadasSaldos().length;

    fireEvent.changeText(campoDaData(), '');
    fireEvent.press(screen.getByLabelText('Ver saldo'));

    expect(await screen.findByText('Informe a data de referência ou use Hoje.')).toBeTruthy();
    expect(chamadasSaldos()).toHaveLength(antes);
  });

  it('marca errors[data] no campo sem esconder a lista', async () => {
    let chamadas = 0;
    comRotas({
      contas: async () => resposta([conta()]),
      saldos: async (url) => {
        chamadas += 1;
        if (chamadas === 1) return resposta(saldosDoEspaco());
        expect(url).toContain('data=2026-12-31');
        return resposta({
          code: 'VALOR_INVALIDO',
          message: 'Data inválida. Use AAAA-MM-DD.',
          errors: [{ campo: 'data', mensagem: 'Data inválida. Use AAAA-MM-DD.' }],
        }, 400);
      },
    });
    renderContas();

    await screen.findByText('Conta corrente');
    await screen.findByText('Realizado em 29/11/2026');

    fireEvent.changeText(campoDaData(), '31122026');
    fireEvent.press(screen.getByLabelText('Ver saldo'));

    expect(await screen.findByText('Data inválida. Use AAAA-MM-DD.')).toBeTruthy();
    // Sem duplicar a frase específica: o card fica com o contexto genérico e o campo com o `errors[data]`.
    expect(screen.getByText('Não foi possível carregar os saldos.')).toBeTruthy();
    expect(screen.queryByText('Não foi possível carregar os saldos. Data inválida. Use AAAA-MM-DD.'))
      .toBeNull();
    expect(screen.getByText('Conta corrente')).toBeTruthy();
    expect(screen.getByLabelText('Tentar novamente os saldos')).toBeTruthy();
  });

  it('erro dos saldos não derruba a lista e o retry recarrega', async () => {
    let chamadas = 0;
    comRotas({
      contas: async () => resposta([conta()]),
      saldos: async () => {
        chamadas += 1;
        if (chamadas === 1) throw new Error('network');
        return resposta(saldosDoEspaco());
      },
    });
    renderContas();

    await screen.findByText('Conta corrente');
    expect(await screen.findByText(
      'Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.')).toBeTruthy();
    expect(screen.getByText('Conta corrente')).toBeTruthy();
    expect(screen.queryByText('Realizado em 29/11/2026')).toBeNull();

    fireEvent.press(screen.getByLabelText('Tentar novamente os saldos'));

    expect(await screen.findByText('Realizado em 29/11/2026')).toBeTruthy();
    expect(chamadas).toBe(2);
  });

  it('falha depois de uma leitura boa limpa os valores antigos e mostra o retry', async () => {
    let chamadas = 0;
    comRotas({
      contas: async () => resposta([conta()]),
      saldos: async () => {
        chamadas += 1;
        if (chamadas === 1) return resposta(saldosDoEspaco());
        throw new Error('network');
      },
    });
    renderContas();

    await screen.findByText('Realizado R$ 1.249,00 · Previsto R$ 1.049,00');
    expect(screen.getByText('R$ 1.249,00')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Incluir contas arquivadas no saldo'));

    expect(await screen.findByText(
      'Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.')).toBeTruthy();
    // Nada do período anterior fica na tela (D61): nem totais, nem valores por conta.
    expect(screen.queryByText('R$ 1.249,00')).toBeNull();
    expect(screen.queryByText('Realizado em 29/11/2026')).toBeNull();
    expect(screen.queryByText('Realizado R$ 1.249,00 · Previsto R$ 1.049,00')).toBeNull();
    expect(screen.getByText('Conta corrente')).toBeTruthy();
    expect(screen.getByLabelText('Tentar novamente os saldos')).toBeTruthy();
  });

  it('recarrega os saldos depois de escrita de conta e no Atualizar, sem fixar a data no modo Hoje', async () => {
    comRotas({
      contas: async (url, options) => {
        if (url.endsWith('/arquivar')) return resposta(conta({ arquivada: true }));
        if (options.method === 'PUT' || options.method === 'POST' || options.method === 'DELETE') {
          return resposta(conta());
        }
        return resposta([conta()]);
      },
      saldos: async () => resposta(saldosDoEspaco()),
    });
    renderContas();

    await screen.findByText('Conta corrente');
    await waitFor(() => expect(chamadasSaldos()).toHaveLength(1));

    fireEvent.press(screen.getByLabelText('Arquivar conta Conta corrente'));
    await screen.findByText('Conta arquivada.');

    await waitFor(() => expect(chamadasSaldos()).toHaveLength(2));
    // Depois de "Hoje"/carga inicial, a recarga de fundo volta a perguntar o hoje do servidor (D66).
    expect(chamadasSaldos()[1]).not.toContain('data=');

    await waitFor(() => expect(screen.getByLabelText('Atualizar').props.accessibilityState)
      .toMatchObject({ disabled: false }));
    fireEvent.press(screen.getByLabelText('Atualizar'));

    await waitFor(() => expect(chamadasSaldos()).toHaveLength(3));
    expect(chamadasSaldos()[2]).not.toContain('data=');
  });

  it('esconde o saldo por conta enquanto uma nova consulta corre', async () => {
    let liberar!: (valor: unknown) => void;
    let chamadas = 0;
    comRotas({
      contas: async () => resposta([conta()]),
      saldos: async () => {
        chamadas += 1;
        if (chamadas === 1) return resposta(saldosDoEspaco());
        return new Promise(resolve => { liberar = resolve; });
      },
    });
    renderContas();

    await screen.findByText('Realizado R$ 1.249,00 · Previsto R$ 1.049,00');

    fireEvent.press(screen.getByLabelText('Incluir contas arquivadas no saldo'));
    await screen.findByText('Carregando saldos…');

    // Mudou a data/filtro: o valor da leitura anterior não fica na linha (D68), como os totais no card.
    expect(screen.queryByText('Realizado R$ 1.249,00 · Previsto R$ 1.049,00')).toBeNull();
    expect(screen.queryByText('R$ 1.249,00')).toBeNull();

    await act(async () => { liberar(resposta(saldosDoEspaco())); });
    expect(await screen.findByText('Realizado R$ 1.249,00 · Previsto R$ 1.049,00')).toBeTruthy();
  });

  it('depois de Hoje a recarga de fundo volta a omitir data (virada do dia)', async () => {
    let hoje = '2026-11-29';
    comRotas({
      contas: async (url) => {
        if (url.endsWith('/arquivar')) return resposta(conta({ arquivada: true }));
        return resposta([conta()]);
      },
      saldos: async () => resposta(saldosDoEspaco({ hoje, data: hoje })),
    });
    renderContas();

    await screen.findByText('Realizado em 29/11/2026');

    // 23:59 no fuso do espaço: "Hoje" pergunta de novo (sem data) e o servidor já responde 30/11.
    hoje = '2026-11-30';
    fireEvent.press(screen.getByLabelText('Hoje'));
    await screen.findByText('Realizado em 30/11/2026');
    expect(ultimaChamadaSaldos()).not.toContain('data=');
    expect(campoDaData().props.value).toBe('30/11/2026');

    // 00:05: a recarga pós-escrita não pode fixar o 30/11 — volta a perguntar o hoje do servidor (D66).
    hoje = '2026-12-01';
    fireEvent.press(screen.getByLabelText('Arquivar conta Conta corrente'));
    await screen.findByText('Conta arquivada.');

    await waitFor(() => expect(ultimaChamadaSaldos()).not.toContain('data='));
    expect(await screen.findByText('Realizado em 01/12/2026')).toBeTruthy();
  });

  it('mantém a data aplicada nas recargas depois de Ver saldo', async () => {
    comRotas({
      contas: async (url) => {
        if (url.endsWith('/arquivar')) return resposta(conta({ arquivada: true }));
        return resposta([conta()]);
      },
      saldos: async url => resposta(saldosDoEspaco({
        data: url.includes('data=2026-12-31') ? '2026-12-31' : '2026-11-29',
      })),
    });
    renderContas();

    await screen.findByText('Realizado em 29/11/2026');
    fireEvent.changeText(campoDaData(), '31122026');
    fireEvent.press(screen.getByLabelText('Ver saldo'));
    await screen.findByText('Realizado em 31/12/2026');

    await waitFor(() => expect(screen.getByLabelText('Atualizar').props.accessibilityState)
      .toMatchObject({ disabled: false }));
    fireEvent.press(screen.getByLabelText('Atualizar'));

    await waitFor(() => expect(chamadasSaldos().length).toBeGreaterThanOrEqual(3));
    expect(ultimaChamadaSaldos()).toContain('data=2026-12-31');
  });

  it('inclui as arquivadas no saldo e no total quando o toggle é ligado (RN-015)', async () => {
    const arquivada = conta({
      id: 13, nome: 'Conta antiga', arquivada: true, arquivadoEm: '2026-01-10T10:00:00Z',
    });
    comRotas({
      contas: async () => resposta([conta(), arquivada]),
      saldos: async url => resposta(url.includes('incluirArquivadas=true')
        ? saldosDoEspaco({
          contas: [saldoConta(), saldoConta({ contaId: 13, arquivada: true })],
          totalRealizadoCentavos: 249800,
          totalPrevistoCentavos: 209800,
        })
        : saldosDoEspaco()),
    });
    renderContas();

    await screen.findByText('Conta antiga');
    await screen.findByText('Realizado em 29/11/2026');
    expect(screen.queryByText('Realizado R$ 1.249,00 · Previsto R$ 1.049,00')).toBeTruthy();
    expect(screen.getAllByText('Realizado R$ 1.249,00 · Previsto R$ 1.049,00')).toHaveLength(1);

    fireEvent.press(screen.getByLabelText('Incluir contas arquivadas no saldo'));

    await waitFor(() => expect(ultimaChamadaSaldos()).toContain('incluirArquivadas=true'));
    await screen.findByText('R$ 2.498,00');
    expect(screen.getAllByText('Realizado R$ 1.249,00 · Previsto R$ 1.049,00')).toHaveLength(2);
    expect(screen.getByText(
      'Os totais vêm do servidor e incluem as contas arquivadas porque você as incluiu.')).toBeTruthy();
  });

  it('401 nos saldos delega ao fluxo de sessão existente', async () => {
    comRotas({
      contas: async () => resposta([]),
      saldos: async () => resposta({ code: 'NAO_AUTENTICADO', message: 'Sessão expirada.' }, 401),
    });
    renderContas();

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByText('Sua primeira conta começa aqui')).toBeNull();
  });

  it('mostra carregando os saldos enquanto a resposta não chega', async () => {
    let liberar!: (valor: unknown) => void;
    const pendente = new Promise(resolve => { liberar = resolve; });
    comRotas({
      contas: async () => resposta([conta()]),
      saldos: () => pendente,
    });
    renderContas();

    await screen.findByText('Carregando saldos…');
    await act(async () => { liberar(resposta(saldosDoEspaco())); });
    await screen.findByText('Realizado em 29/11/2026');
    expect(screen.queryByText('Carregando saldos…')).toBeNull();
  });

  it('não grava saldo em AsyncStorage/SecureStore', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    jest.mocked(SecureStore.setItemAsync).mockClear();
    try {
      comRotas({ contas: async () => resposta([conta()]) });
      renderContas();

      await screen.findByText('Conta corrente');
      await screen.findByText('Realizado em 29/11/2026');
      fireEvent.press(screen.getByLabelText('Hoje'));
      await waitFor(() => expect(chamadasSaldos().length).toBeGreaterThanOrEqual(2));

      expect(setItem).not.toHaveBeenCalled();
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    } finally {
      setItem.mockRestore();
    }
  });
});
