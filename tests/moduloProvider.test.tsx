import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MODULO_STORAGE_KEY, ModuloProvider, useModulo } from '../src/state/ModuloProvider';

let mockId = 1;
let mockNome = 'Teste';
const mockExpire = jest.fn();
jest.mock('../src/state/AuthProvider', () => ({
  useAuth: () => ({
    session: { id: mockId, nome: mockNome, email: 'teste@demo.invalid', token: 'tok', server: 'https://demo.invalid' },
    expire: mockExpire,
  }),
}));

const fetchMock = jest.fn();
const wrapper = ({ children }: React.PropsWithChildren) => <ModuloProvider>{children}</ModuloProvider>;
const ok = (financas: unknown) => ({ ok: true, status: 200, json: async () => ({ tarefas: true, financas }) });

beforeEach(async () => {
  await AsyncStorage.clear();
  global.fetch = fetchMock;
  fetchMock.mockReset();
  mockExpire.mockReset();
  mockId = 1;
  mockNome = 'Teste';
});

test('lê GET /api/modulos uma única vez por montagem, com Bearer', async () => {
  fetchMock.mockResolvedValue(ok(true));
  renderHook(useModulo, { wrapper });
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  expect(fetchMock).toHaveBeenCalledWith('https://demo.invalid/api/modulos',
    expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer tok' }) }));
});

test('não refaz a leitura quando a sessão muda só o nome (mesmo id/server/token)', async () => {
  fetchMock.mockResolvedValue(ok(true));
  const { rerender } = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  mockNome = 'Outro Nome';
  rerender(undefined);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
});

test('financas=true habilita e financas=false desabilita', async () => {
  fetchMock.mockResolvedValue(ok(true));
  const ligado = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(ligado.result.current.carregado).toBe(true));
  expect(ligado.result.current.financasHabilitado).toBe(true);
  ligado.unmount();

  fetchMock.mockResolvedValue(ok(false));
  const desligado = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(desligado.result.current.carregado).toBe(true));
  expect(desligado.result.current.financasHabilitado).toBe(false);
  desligado.unmount();
});

test('falha fechada: erro de rede e corpo inválido viram financas=false', async () => {
  fetchMock.mockRejectedValue(new Error('network'));
  const rede = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(rede.result.current.carregado).toBe(true));
  expect(rede.result.current.financasHabilitado).toBe(false);
  rede.unmount();

  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => [] });
  const invalido = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(invalido.result.current.carregado).toBe(true));
  expect(invalido.result.current.financasHabilitado).toBe(false);
  invalido.unmount();
});

test('401 em /api/modulos encerra a sessão e falha fechado', async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
  const hook = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(hook.result.current.carregado).toBe(true));
  expect(hook.result.current.financasHabilitado).toBe(false);
  expect(mockExpire).toHaveBeenCalledWith('tok');
});

test('expire não é chamado em erro de rede, 5xx nem timeout', async () => {
  // Erro de rede.
  fetchMock.mockRejectedValue(new Error('network'));
  let hook = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(hook.result.current.carregado).toBe(true));
  expect(mockExpire).not.toHaveBeenCalled();
  hook.unmount();

  // 5xx.
  fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
  hook = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(hook.result.current.carregado).toBe(true));
  expect(mockExpire).not.toHaveBeenCalled();
  hook.unmount();

  // Timeout (abort).
  fetchMock.mockRejectedValue(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
  hook = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(hook.result.current.carregado).toBe(true));
  expect(mockExpire).not.toHaveBeenCalled();
  hook.unmount();
});

test('selecionar módulo grava e expõe a preferência', async () => {
  fetchMock.mockResolvedValue(ok(true));
  const hook = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(hook.result.current.carregado).toBe(true));

  await act(async () => { await hook.result.current.selecionarModulo('financas'); });
  expect(hook.result.current.moduloAtivo).toBe('financas');
  expect(await AsyncStorage.getItem(MODULO_STORAGE_KEY)).toBe('financas');

  await act(async () => { await hook.result.current.selecionarModulo('tarefas'); });
  expect(hook.result.current.moduloAtivo).toBe('tarefas');
  expect(await AsyncStorage.getItem(MODULO_STORAGE_KEY)).toBe('tarefas');
});

test('resolução tardia da preferência não sobrescreve escolha explícita', async () => {
  let resolvePref!: (v: string | null) => void;
  jest.mocked(AsyncStorage.getItem).mockImplementationOnce(() => new Promise(res => { resolvePref = res; }));
  fetchMock.mockResolvedValue(ok(true));
  const hook = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(hook.result.current.carregado).toBe(true));

  await act(async () => { await hook.result.current.selecionarModulo('financas'); });
  expect(hook.result.current.moduloAtivo).toBe('financas');

  await act(async () => { resolvePref('tarefas'); });
  expect(hook.result.current.moduloAtivo).toBe('financas');
});

test('preferência financas é retomada só com a flag ligada', async () => {
  await AsyncStorage.setItem(MODULO_STORAGE_KEY, 'financas');
  fetchMock.mockResolvedValue(ok(true));
  const ligado = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(ligado.result.current.moduloAtivo).toBe('financas'));
  ligado.unmount();

  fetchMock.mockResolvedValue(ok(false));
  const desligado = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(desligado.result.current.carregado).toBe(true));
  expect(desligado.result.current.moduloAtivo).toBe('tarefas');
  desligado.unmount();
});

test('preferência inválida cai em tarefas', async () => {
  await AsyncStorage.setItem(MODULO_STORAGE_KEY, 'xyz');
  fetchMock.mockResolvedValue(ok(true));
  const hook = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(hook.result.current.carregado).toBe(true));
  expect(hook.result.current.moduloAtivo).toBe('tarefas');
});

test('AsyncStorage.getItem rejeitando cai em tarefas sem exceção', async () => {
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('disco cheio'));
  fetchMock.mockResolvedValue(ok(true));
  const hook = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(hook.result.current.carregado).toBe(true));
  expect(hook.result.current.moduloAtivo).toBe('tarefas');
});

test('remontagem com nova sessão (via key) descarta o estado e relê GET /api/modulos', async () => {
  fetchMock.mockResolvedValue(ok(true));
  const first = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(first.result.current.carregado).toBe(true));
  expect(first.result.current.financasHabilitado).toBe(true);
  first.unmount();

  mockId = 2;
  fetchMock.mockResolvedValue(ok(false));
  const second = renderHook(useModulo, { wrapper });
  await waitFor(() => expect(second.result.current.carregado).toBe(true));
  expect(second.result.current.financasHabilitado).toBe(false);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  second.unmount();
});
