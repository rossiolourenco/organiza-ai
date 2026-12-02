import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ResumoScreen from '../src/features/financas/ResumoScreen';
import { AuthProvider } from '../src/state/AuthProvider';
import { ModuloProvider } from '../src/state/ModuloProvider';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { sessionStorage } from '../src/services/sessionStorage';
import { ResumoFinanceiro } from '../src/types/financas';
import { marcarFinancasAlteradas } from '../src/domain/financas/revalidacao';

const mockRouter = {
  push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true,
};
const mockEfeitosFoco: (() => void | (() => void))[] = [];

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/financas/resumo',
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
  mockRouter.push.mockClear();
  mockEfeitosFoco.length = 0;
  jest.mocked(sessionStorage.read).mockResolvedValue(usuario);
  jest.mocked(sessionStorage.write).mockResolvedValue(undefined);
});

function resposta(body: unknown, status = 200, headers?: { get: (nome: string) => string | null }) {
  return { ok: status < 400, status, headers, json: async () => body };
}

/**
 * Fixture do §8 com números **incoerentes de propósito** para provar que a tela não recalcula nada:
 * ativas 1.200,00 + arquivadas 210,00 = 1.410,00 (a tela nunca mostra essa soma), previsto 1.150,00,
 * receitas 300,00 − despesas 120,00 = 180,00 (a tela mostra o resultado −25,00 do servidor) e as
 * categorias somam 150,00, diferente das despesas do mês.
 */
function resumoDoEspaco(campos: Partial<ResumoFinanceiro> = {}): ResumoFinanceiro {
  return {
    hoje: '2026-11-29',
    mesInicio: '2026-11-01',
    mesFim: '2026-11-30',
    moeda: 'BRL',
    saldoTotalCentavos: 120000,
    saldoArquivadasCentavos: 21000,
    saldoPrevistoFimMesCentavos: 115000,
    receitasMesCentavos: 30000,
    despesasMesCentavos: 12000,
    resultadoMesCentavos: -2500,
    despesasPorCategoria: [
      { categoriaId: 7, nome: 'Moradia', cor: '#AABBCC', centavos: 10000 },
      { categoriaId: 9, nome: 'Alimentação', cor: null, centavos: 5000 },
    ],
    proximasContas: [
      {
        id: 91, tipo: 'DESPESA', descricao: 'Aluguel', valorCentavos: 5000, moeda: 'BRL',
        data: '2026-11-30', contaId: 12, contaNome: 'Corrente',
        categoriaId: 8, categoriaNome: 'Aluguel',
      },
      {
        id: 92, tipo: 'RECEITA', descricao: 'Freela', valorCentavos: 2500, moeda: 'BRL',
        data: '2026-12-01', contaId: 12, contaNome: 'Corrente',
        categoriaId: null, categoriaNome: null,
      },
    ],
    ...campos,
  };
}

type Handler = (url: string, options: RequestInit) => Promise<unknown>;

/** Responde `/api/modulos` como ligado e roteia o resumo para cada teste. */
function comResumo(handler: Handler) {
  fetchMock.mockImplementation((url: string, options: RequestInit) => {
    const texto = String(url);
    if (texto.endsWith('/api/modulos')) {
      return Promise.resolve(resposta({ tarefas: true, financas: true }));
    }
    if (texto.endsWith('/api/financas/resumo')) return handler(texto, options);
    return Promise.reject(new Error(`URL inesperada: ${texto}`));
  });
}

function chamadasResumo(): number {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter(url => url.endsWith('/api/financas/resumo')).length;
}

function renderResumo() {
  return render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 0, left: 0, right: 0, bottom: 0 },
    }}>
      <ThemeProvider>
        <AuthProvider>
          <ModuloProvider>
            <ResumoScreen />
          </ModuloProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('ResumoScreen — dashboard do resumo financeiro', () => {
  it('mostra os valores literais do servidor e nunca soma os blocos de saldo (RN-015/D243)', async () => {
    comResumo(async () => resposta(resumoDoEspaco()));
    renderResumo();

    await screen.findByText('Quanto você tem hoje');
    expect(screen.getByText('R$ 1.200,00')).toBeTruthy();
    expect(screen.getByText('R$ 1.150,00')).toBeTruthy();
    expect(screen.getByText('R$ 210,00')).toBeTruthy();
    expect(screen.getByText('R$ 300,00')).toBeTruthy();
    expect(screen.getByText('R$ 120,00')).toBeTruthy();
    // A soma dos blocos (1.410,00) e a diferença receitas − despesas (180,00) não são calculadas aqui.
    expect(screen.queryByText('R$ 1.410,00')).toBeNull();
    expect(screen.queryByText('R$ 180,00')).toBeNull();
    expect(screen.getByText('-R$ 25,00')).toBeTruthy();
  });

  it('mantem a ordem e os valores das despesas por categoria (ordem do servidor)', async () => {
    comResumo(async () => resposta(resumoDoEspaco()));
    renderResumo();

    await screen.findByText('Despesas por categoria');
    // Sem `sort`: a ordem é a do corpo (Moradia antes de Alimentação), e cada valor é o da linha.
    const nomes = screen.getAllByText(/^(Moradia|Alimentação)$/).map(no => no.props.children);
    expect(nomes).toEqual(['Moradia', 'Alimentação']);
    expect(screen.getByText('R$ 100,00')).toBeTruthy();
    expect(screen.getByText('R$ 50,00')).toBeTruthy();
  });

  it('exibe as arquivadas em bloco separado, fora do total (RN-015/D243)', async () => {
    comResumo(async () => resposta(resumoDoEspaco()));
    renderResumo();

    await screen.findByText('Contas arquivadas — bloco separado, fora do total');
    expect(screen.getByText('Saldo das contas arquivadas')).toBeTruthy();
    expect(screen.getByText(
      'A tela não soma este bloco ao saldo das contas ativas (RN-015).')).toBeTruthy();
    expect(screen.getByText('Saldo das contas ativas')).toBeTruthy();
  });

  it('aceita resultado negativo e zero literais do servidor (RN-001)', async () => {
    comResumo(async () => resposta(resumoDoEspaco({ resultadoMesCentavos: 0 })));
    renderResumo();

    await screen.findByText('Resultado do mês');
    expect(screen.getByText('R$ 0,00')).toBeTruthy();
  });

  it('mostra o periodo do mes civil e o hoje do servidor (RN-080)', async () => {
    comResumo(async () => resposta(resumoDoEspaco()));
    renderResumo();

    await screen.findByText('Mês civil do servidor: 01/11/2026 a 30/11/2026.');
    expect(screen.getByText('Só contas ativas, partindo do realizado de hoje (29/11/2026).')).toBeTruthy();
  });

  it('aplica so cor valida: uma cor fora do contrato vira erro com retry, nunca texto cru', async () => {
    let chamadas = 0;
    comResumo(async () => {
      chamadas += 1;
      if (chamadas === 1) {
        return resposta(resumoDoEspaco({
          despesasPorCategoria: [{ categoriaId: 7, nome: 'Moradia', cor: 'red', centavos: 10000 }],
        }));
      }
      return resposta(resumoDoEspaco());
    });
    renderResumo();

    expect(await screen.findByText(
      'Não foi possível carregar o resumo. Tente novamente.')).toBeTruthy();
    expect(screen.queryByText('red')).toBeNull();
    expect(screen.queryByText('Moradia')).toBeNull();
    // Nada de meia página: nenhum valor monetário do corpo inválido é exibido.
    expect(screen.queryByText('R$ 1.200,00')).toBeNull();

    fireEvent.press(screen.getByLabelText('Tentar novamente'));

    await screen.findByText('Moradia');
    expect(screen.getByTestId('cor-categoria-7').props.style.backgroundColor).toBe('#AABBCC');
    expect(chamadas).toBe(2);
  });

  it('mantem a ordem do servidor nas proximas contas e usa o sinal do tipo (RN-012)', async () => {
    comResumo(async () => resposta(resumoDoEspaco()));
    renderResumo();

    await screen.findByText('Próximas contas');
    const descricoes = screen.getAllByText(/^(Aluguel|Freela)$/).map(no => no.props.children);
    expect(descricoes).toEqual(['Aluguel', 'Freela']);
    expect(screen.getByText('- R$ 50,00')).toBeTruthy();
    expect(screen.getByText('+ R$ 25,00')).toBeTruthy();
    expect(screen.getByText('30/11/2026 · Despesa')).toBeTruthy();
    expect(screen.getByText('01/12/2026 · Receita')).toBeTruthy();
    expect(screen.getByText('Corrente · Aluguel')).toBeTruthy();
    expect(screen.getByText('Corrente · Sem categoria')).toBeTruthy();
  });

  it('estados vazios das duas listas', async () => {
    comResumo(async () => resposta(resumoDoEspaco({
      despesasPorCategoria: [], proximasContas: [],
    })));
    renderResumo();

    await screen.findByText('Nenhuma despesa registrada no mês.');
    expect(screen.getByText('Nenhuma conta pendente a partir de hoje.')).toBeTruthy();
  });

  it('mostra carregando e depois o dashboard', async () => {
    let liberar!: (valor: unknown) => void;
    const pendente = new Promise(resolve => { liberar = resolve; });
    comResumo(() => pendente);
    renderResumo();

    await screen.findByText('Carregando resumo…');
    await act(async () => { liberar(resposta(resumoDoEspaco())); });
    await screen.findByText('Quanto você tem hoje');
    expect(screen.queryByText('Carregando resumo…')).toBeNull();
  });

  it('erro de rede mostra retry e a nova tentativa carrega o dashboard', async () => {
    let chamadas = 0;
    comResumo(async () => {
      chamadas += 1;
      if (chamadas === 1) throw new Error('network');
      return resposta(resumoDoEspaco());
    });
    renderResumo();

    expect(await screen.findByText(
      'Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Tentar novamente'));

    await screen.findByText('Quanto você tem hoje');
    expect(chamadas).toBe(2);
  });

  it('401 encerra a sessão e nao renderiza o dashboard', async () => {
    comResumo(async () => resposta({ code: 'NAO_AUTENTICADO', message: 'Sessão expirada.' }, 401));
    renderResumo();

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByText('Quanto você tem hoje')).toBeNull();
  });

  it('Atualizar descarta a resposta antiga/fora de ordem', async () => {
    const pendentes: ((valor: unknown) => void)[] = [];
    comResumo(() => new Promise(resolve => { pendentes.push(resolve); }));
    renderResumo();

    await waitFor(() => expect(pendentes).toHaveLength(1));
    // "Atualizar" dispara a segunda consulta; a primeira (antiga) chega depois e é descartada.
    fireEvent.press(screen.getByLabelText('Atualizar'));
    await waitFor(() => expect(pendentes).toHaveLength(2));

    await act(async () => {
      pendentes[1](resposta(resumoDoEspaco({ saldoTotalCentavos: 249800 })));
    });
    await screen.findByText('R$ 2.498,00');

    await act(async () => {
      pendentes[0](resposta(resumoDoEspaco({ saldoTotalCentavos: 777777 })));
    });
    await waitFor(() => expect(screen.queryByText('R$ 7.777,77')).toBeNull());
    expect(screen.getByText('R$ 2.498,00')).toBeTruthy();
  });

  it('recarga mantem os valores antigos até a nova resposta (sem esconder o dashboard)', async () => {
    let liberarRecarga!: (valor: unknown) => void;
    const recarga = new Promise(resolve => { liberarRecarga = resolve; });
    let chamadas = 0;
    comResumo(async () => {
      chamadas += 1;
      if (chamadas === 1) return resposta(resumoDoEspaco());
      return recarga;
    });
    renderResumo();

    await screen.findByText('R$ 1.200,00');

    fireEvent.press(screen.getByLabelText('Atualizar'));
    await waitFor(() => expect(chamadas).toBe(2));

    // Durante a recarga o último resumo continua visível e o skeleton não volta.
    expect(screen.getByText('R$ 1.200,00')).toBeTruthy();
    expect(screen.queryByText('Carregando resumo…')).toBeNull();

    await act(async () => {
      liberarRecarga(resposta(resumoDoEspaco({ saldoTotalCentavos: 249800 })));
    });
    await screen.findByText('R$ 2.498,00');
    expect(screen.queryByText('R$ 1.200,00')).toBeNull();
  });

  it('os links abrem a aba Lancamentos existente, sem inventar filtro', async () => {
    comResumo(async () => resposta(resumoDoEspaco()));
    renderResumo();

    await screen.findByText('Ver todos os lançamentos');
    fireEvent.press(screen.getByLabelText('Ver todos os lançamentos na aba Lançamentos'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/financas/lancamentos');

    fireEvent.press(screen.getByLabelText('Ver lançamentos da categoria Moradia'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/financas/lancamentos');
    expect(mockRouter.push.mock.calls.every(([destino]) => destino === '/financas/lancamentos')).toBe(true);
  });

  it('nao grava resumo em AsyncStorage/SecureStore', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    jest.mocked(SecureStore.setItemAsync).mockClear();
    try {
      comResumo(async () => resposta(resumoDoEspaco()));
      renderResumo();

      await screen.findByText('Quanto você tem hoje');
      fireEvent.press(screen.getByLabelText('Atualizar'));
      await waitFor(() => expect(chamadasResumo()).toBeGreaterThanOrEqual(2));

      expect(setItem).not.toHaveBeenCalled();
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    } finally {
      setItem.mockRestore();
    }
  });

  it('recarrega no foco somente quando outra aba registrou uma escrita (F1-T09)', async () => {
    comResumo(async () => resposta(resumoDoEspaco()));
    renderResumo();

    await screen.findByText('Quanto você tem hoje');
    const chamadasIniciais = chamadasResumo();
    expect(mockEfeitosFoco.length).toBeGreaterThan(0);

    // Foco sem escrita não faz requisição nova.
    act(() => { mockEfeitosFoco[mockEfeitosFoco.length - 1](); });
    expect(chamadasResumo()).toBe(chamadasIniciais);

    // Lançamento rápido marcou a revisão: o próximo foco relê o resumo do servidor.
    act(() => { marcarFinancasAlteradas(); });
    await act(async () => { mockEfeitosFoco[mockEfeitosFoco.length - 1](); });
    await waitFor(() => expect(chamadasResumo()).toBe(chamadasIniciais + 1));
  });
});
