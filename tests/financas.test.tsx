import { act, fireEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import Root from '../app/_layout';
import Login from '../app/index';
import Cadastro from '../app/cadastro';
import Main from '../app/(main)/_layout';
import Tabs from '../app/(main)/(tabs)/_layout';
import Home from '../app/(main)/(tabs)/home';
import Tasks from '../app/(main)/(tabs)/tarefas';
import Planning from '../app/(main)/(tabs)/planejamento';
import Focus from '../app/(main)/(tabs)/foco';
import Profile from '../app/(main)/(tabs)/perfil';
import Form from '../app/(main)/novaTarefa';
import Categories from '../app/(main)/categorias';
import Security from '../app/(main)/seguranca';
import FinancasLayout from '../app/(main)/financas/_layout';
import Resumo from '../app/(main)/financas/resumo';
import Lancamentos from '../app/(main)/financas/lancamentos';
import NovoLancamento from '../app/(main)/financas/novoLancamento';
import PlanejarFin from '../app/(main)/financas/planejar';
import PerfilFin from '../app/(main)/financas/perfil';
import ContasFin from '../app/(main)/financas/contas';
import CategoriasFin from '../app/(main)/financas/categorias';
import { sessionStorage } from '../src/services/sessionStorage';

jest.mock('../src/services/sessionStorage', () => ({
  sessionStorage: { read: jest.fn(async () => null), write: jest.fn(async () => undefined) },
}));

const routes = {
  _layout: Root, index: Login, cadastro: Cadastro,
  '(main)/_layout': Main, '(main)/(tabs)/_layout': Tabs,
  '(main)/(tabs)/home': Home, '(main)/(tabs)/tarefas': Tasks,
  '(main)/(tabs)/planejamento': Planning, '(main)/(tabs)/foco': Focus,
  '(main)/(tabs)/perfil': Profile, '(main)/novaTarefa': Form,
  '(main)/editarTarefa': Form, '(main)/categorias': Categories,
  '(main)/seguranca': Security,
  '(main)/financas/_layout': FinancasLayout,
  '(main)/financas/resumo': Resumo,
  '(main)/financas/lancamentos': Lancamentos,
  '(main)/financas/novoLancamento': NovoLancamento,
  '(main)/financas/planejar': PlanejarFin,
  '(main)/financas/perfil': PerfilFin,
  '(main)/financas/contas': ContasFin,
  '(main)/financas/categorias': CategoriasFin,
};
const user = { id: 1, nome: 'DEMO Teste', email: 'teste@demo.invalid', token: 'test-token', server: 'http://localhost:8080' };
const fetchMock = jest.fn();

/** Corpo vazio válido de `/api/financas/saldos` (a tela de Contas consulta ao lado da lista). */
const saldosVazios = {
  hoje: '2026-11-29',
  data: '2026-11-29',
  moeda: 'BRL',
  contas: [],
  totalRealizadoCentavos: 0,
  totalPrevistoCentavos: 0,
};

/** Corpo vazio válido de `/api/financas/resumo` (a aba Resumo passou a consumir a rota na F1-T08). */
const resumoVazio = {
  hoje: '2026-11-29',
  mesInicio: '2026-11-01',
  mesFim: '2026-11-30',
  moeda: 'BRL',
  saldoTotalCentavos: 0,
  saldoArquivadasCentavos: 0,
  saldoPrevistoFimMesCentavos: 0,
  receitasMesCentavos: 0,
  despesasMesCentavos: 0,
  resultadoMesCentavos: 0,
  despesasPorCategoria: [],
  proximasContas: [],
};

function mockFetch(financas: unknown) {
  fetchMock.mockReset().mockImplementation(async (url: string) => ({
    ok: true, status: 200,
    json: async () => url.endsWith('/login') ? user
      : url.endsWith('/modulos') ? { tarefas: true, financas }
        : url.includes('/financas/lancamentos/consulta') ? { itens: [], proximoCursor: null, temMais: false }
          : url.endsWith('/financas/resumo') ? resumoVazio
            : url.includes('/financas/saldos') ? saldosVazios
              : [],
  }));
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.mocked(sessionStorage.read).mockResolvedValue(user);
  global.fetch = fetchMock;
});

test('flag desligada: seletor ausente e /financas volta para o Início', async () => {
  mockFetch(false);
  const navigation = renderRouter(routes, { initialUrl: '/home' });
  await screen.findByText('Seu dia, com mais intenção.');
  expect(screen.queryByLabelText('Finanças')).toBeNull();
  act(() => router.navigate('/financas'));
  await waitFor(() => expect(navigation.getPathname()).toBe('/home'));
  await screen.findByText('Seu dia, com mais intenção.');
}, 15000);

test('flag ligada: seletor aparece (grupo rotulado e estado selecionado) e leva ao resumo', async () => {
  mockFetch(true);
  const navigation = renderRouter(routes, { initialUrl: '/home' });
  await screen.findByText('Seu dia, com mais intenção.');
  await screen.findByLabelText('Finanças');

  expect(screen.getByLabelText('Seletor de módulo: Tarefas ou Finanças')).toBeTruthy();
  expect(screen.getByLabelText('Tarefas').props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByLabelText('Finanças').props.accessibilityState).toMatchObject({ selected: false });

  fireEvent.press(screen.getByLabelText('Finanças'));
  await screen.findByText('Quanto você tem hoje');
  expect(navigation.getPathname()).toContain('/financas');
  expect(await AsyncStorage.getItem('organiza-modulo-ativo')).toBe('financas');
  // A aba Resumo é a única tela que consulta o módulo ao abrir: uma leitura pura do resumo.
  const chamadasFinanceiras = fetchMock.mock.calls
    .map(([url]) => String(url)).filter(url => url.includes('/financas'));
  expect(chamadasFinanceiras.length).toBeGreaterThanOrEqual(1);
  expect(chamadasFinanceiras.every(url => url.endsWith('/api/financas/resumo'))).toBe(true);
  expect(chamadasFinanceiras[0]).not.toContain('?');
}, 15000);

test('deep link /financas com preferência tarefas mostra Finanças selecionado', async () => {
  mockFetch(true);
  const navigation = renderRouter(routes, { initialUrl: '/financas' });
  await screen.findByText('Quanto você tem hoje');
  expect(navigation.getPathname()).toContain('/financas');
  expect(screen.getByLabelText('Finanças').props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByLabelText('Tarefas').props.accessibilityState).toMatchObject({ selected: false });
}, 15000);

test('tocar no módulo já selecionado ainda grava a preferência (RF-07/CA6)', async () => {
  await AsyncStorage.setItem('organiza-modulo-ativo', 'tarefas');
  mockFetch(true);
  const navigation = renderRouter(routes, { initialUrl: '/financas' });
  await screen.findByText('Quanto você tem hoje');
  expect(screen.getByLabelText('Finanças').props.accessibilityState).toMatchObject({ selected: true });

  fireEvent.press(screen.getByLabelText('Finanças'));
  await waitFor(async () => {
    expect(await AsyncStorage.getItem('organiza-modulo-ativo')).toBe('financas');
  });
  // Permanece em Finanças (não navega de novo).
  expect(navigation.getPathname()).toContain('/financas');
}, 15000);

test('carregando o guard não revela "Finanças" antes do redirect (flag desligada)', async () => {
  let resolveModulos!: (r: { ok: boolean; status: number; json: () => Promise<unknown> }) => void;
  fetchMock.mockImplementation((url: string) => {
    if (url.endsWith('/modulos')) return new Promise(res => { resolveModulos = res; });
    return Promise.resolve({ ok: true, status: 200, json: async () => url.endsWith('/login') ? user : [] });
  });
  const navigation = renderRouter(routes, { initialUrl: '/financas' });
  await screen.findByText('Preparando seu espaço');
  expect(screen.queryByText('Finanças')).toBeNull();
  await act(async () => {
    resolveModulos({ ok: true, status: 200, json: async () => ({ tarefas: true, financas: false }) });
  });
  await waitFor(() => expect(navigation.getPathname()).toBe('/home'));
}, 15000);

test('retomada: preferência financas + flag ligada abre Finanças ao cair na Home', async () => {
  await AsyncStorage.setItem('organiza-modulo-ativo', 'financas');
  mockFetch(true);
  const navigation = renderRouter(routes, { initialUrl: '/home' });
  await screen.findByText('Quanto você tem hoje');
  expect(navigation.getPathname()).toContain('/financas');
}, 15000);

test('não retoma Finanças com a flag desligada (fica na Home)', async () => {
  await AsyncStorage.setItem('organiza-modulo-ativo', 'financas');
  mockFetch(false);
  const navigation = renderRouter(routes, { initialUrl: '/home' });
  await screen.findByText('Seu dia, com mais intenção.');
  expect(navigation.getPathname()).toBe('/home');
}, 15000);

test('abas de Finanças existem e o seletor volta para Tarefas gravando a preferência', async () => {
  mockFetch(true);
  const navigation = renderRouter(routes, { initialUrl: '/home' });
  await screen.findByText('Seu dia, com mais intenção.');
  fireEvent.press(screen.getByLabelText('Finanças'));
  await screen.findByText('Quanto você tem hoje');

  for (const label of ['Resumo — aba', 'Lançamentos — aba', 'Lançamento rápido — aba', 'Planejar — aba', 'Perfil — aba']) {
    expect(screen.getByLabelText(label)).toBeTruthy();
  }

  fireEvent.press(screen.getByLabelText('Tarefas'));
  await waitFor(() => expect(navigation.getPathname()).toBe('/home'));
  expect(await AsyncStorage.getItem('organiza-modulo-ativo')).toBe('tarefas');
}, 15000);

test('/financas/perfil reaproveita a tela existente', async () => {
  mockFetch(true);
  renderRouter(routes, { initialUrl: '/financas/perfil' });
  await screen.findByText('Seu espaço.');
}, 15000);

test('Contas é alcançável pelo Planejar e não vira uma sexta aba', async () => {
  mockFetch(true);
  const navigation = renderRouter(routes, { initialUrl: '/financas/planejar' });
  await screen.findByText('Contas');

  for (const label of ['Resumo — aba', 'Lançamentos — aba', 'Lançamento rápido — aba', 'Planejar — aba', 'Perfil — aba']) {
    expect(screen.getByLabelText(label)).toBeTruthy();
  }
  expect(screen.queryByLabelText('Contas — aba')).toBeNull();

  fireEvent.press(screen.getByLabelText('Contas financeiras — abrir'));
  await screen.findByText('Sua primeira conta começa aqui');
  expect(navigation.getPathname()).toContain('/financas/contas');
  expect(screen.queryByLabelText('Contas — aba')).toBeNull();
}, 15000);

test('deep link /financas/contas com a flag desligada volta para o Início', async () => {
  mockFetch(false);
  const navigation = renderRouter(routes, { initialUrl: '/financas/contas' });
  await screen.findByText('Seu dia, com mais intenção.');
  expect(navigation.getPathname()).toBe('/home');
  expect(screen.queryByText('Sua primeira conta começa aqui')).toBeNull();
}, 15000);

test('Categorias é alcançável pelo Planejar e não vira uma sexta aba', async () => {
  mockFetch(true);
  const navigation = renderRouter(routes, { initialUrl: '/financas/planejar' });
  await screen.findByText('Categorias');

  for (const label of ['Resumo — aba', 'Lançamentos — aba', 'Lançamento rápido — aba', 'Planejar — aba', 'Perfil — aba']) {
    expect(screen.getByLabelText(label)).toBeTruthy();
  }
  expect(screen.queryByLabelText('Categorias — aba')).toBeNull();

  fireEvent.press(screen.getByLabelText('Categorias financeiras — abrir'));
  await screen.findByText('Nenhuma categoria por aqui');
  expect(navigation.getPathname()).toContain('/financas/categorias');
  expect(screen.queryByLabelText('Categorias — aba')).toBeNull();
}, 15000);

test('deep link /financas/categorias com a flag desligada volta para o Início', async () => {
  mockFetch(false);
  const navigation = renderRouter(routes, { initialUrl: '/financas/categorias' });
  await screen.findByText('Seu dia, com mais intenção.');
  expect(navigation.getPathname()).toBe('/home');
  expect(screen.queryByText('Nenhuma categoria por aqui')).toBeNull();
}, 15000);

test('Lançamentos é uma das cinco abas e carrega a lista honesta', async () => {
  mockFetch(true);
  const navigation = renderRouter(routes, { initialUrl: '/financas' });
  await screen.findByText('Quanto você tem hoje');

  for (const label of ['Resumo — aba', 'Lançamentos — aba', 'Lançamento rápido — aba', 'Planejar — aba', 'Perfil — aba']) {
    expect(screen.getByLabelText(label)).toBeTruthy();
  }
  fireEvent.press(screen.getByLabelText('Lançamentos — aba'));
  await screen.findByText('Nenhum lançamento por aqui');
  expect(navigation.getPathname()).toContain('/financas/lancamentos');
  expect(screen.queryByLabelText('Lançamentos ocultos — aba')).toBeNull();
}, 15000);

test('deep link /financas/lancamentos com a flag desligada volta para o Início', async () => {
  mockFetch(false);
  const navigation = renderRouter(routes, { initialUrl: '/financas/lancamentos' });
  await screen.findByText('Seu dia, com mais intenção.');
  expect(navigation.getPathname()).toBe('/home');
  expect(screen.queryByText('Nenhum lançamento por aqui')).toBeNull();
}, 15000);

test('aba + abre o lançamento rápido com despesa, hoje e pendente (F1-T09)', async () => {
  mockFetch(true);
  const navigation = renderRouter(routes, { initialUrl: '/financas/novoLancamento' });
  await screen.findByText('Novo lançamento');
  expect(navigation.getPathname()).toContain('/financas/novoLancamento');
  expect(screen.getByLabelText('Tipo Despesa').props.accessibilityState)
    .toMatchObject({ selected: true });
  expect(screen.getByLabelText('Já foi pago').props.accessibilityState)
    .toMatchObject({ checked: false });
  expect(screen.queryByText(/chega em breve/)).toBeNull();
}, 15000);

test('deep link /financas/novoLancamento com a flag desligada volta para o Início', async () => {
  mockFetch(false);
  const navigation = renderRouter(routes, { initialUrl: '/financas/novoLancamento' });
  await screen.findByText('Seu dia, com mais intenção.');
  expect(navigation.getPathname()).toBe('/home');
  expect(screen.queryByText('Novo lançamento')).toBeNull();
}, 15000);
