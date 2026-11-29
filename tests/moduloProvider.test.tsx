import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MODULO_STORAGE_KEY, ModuloProvider, useModulo } from '../src/state/ModuloProvider';

const mockSession = { id: 1, nome: 'Teste', email: 'teste@demo.invalid', token: 'tok', server: 'https://demo.invalid' };
jest.mock('../src/state/AuthProvider', () => ({
  useAuth: () => ({ session: mockSession }),
}));

const fetchMock = jest.fn();
const wrapper = ({ children }: React.PropsWithChildren) => <ModuloProvider>{children}</ModuloProvider>;
const ok = (financas: unknown) => ({ ok: true, status: 200, json: async () => ({ tarefas: true, financas }) });

beforeEach(async () => {
  await AsyncStorage.clear();
  global.fetch = fetchMock;
  fetchMock.mockReset();
});

test('lê GET /api/modulos uma única vez por montagem, com Bearer', async () => {
  fetchMock.mockResolvedValue(ok(true));
  renderHook(useModulo, { wrapper });
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  expect(fetchMock).toHaveBeenCalledWith('https://demo.invalid/api/modulos',
    expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer tok' }) }));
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
