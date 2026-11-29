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
};
const user = { id: 1, nome: 'DEMO Teste', email: 'teste@demo.invalid', token: 'test-token', server: 'http://localhost:8080' };
const fetchMock = jest.fn();

function mockFetch(financas: unknown) {
  fetchMock.mockReset().mockImplementation(async (url: string) => ({
    ok: true, status: 200,
    json: async () => url.endsWith('/login') ? user
      : url.endsWith('/modulos') ? { tarefas: true, financas }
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

test('flag ligada: seletor aparece e leva à casca honesta (sem chamada financeira)', async () => {
  mockFetch(true);
  const navigation = renderRouter(routes, { initialUrl: '/home' });
  await screen.findByText('Seu dia, com mais intenção.');
  await screen.findByLabelText('Finanças');

  fireEvent.press(screen.getByLabelText('Finanças'));
  await screen.findByText('Resumo chega em breve');
  expect(navigation.getPathname()).toContain('/financas');
  expect(await AsyncStorage.getItem('organiza-modulo-ativo')).toBe('financas');
  // RC-06: a casca não consulta nenhum endpoint de Finanças.
  expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/financas'))).toBe(false);
}, 15000);
