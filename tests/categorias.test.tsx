import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import CategoriasScreen from '../src/features/financas/CategoriasScreen';
import { AuthProvider } from '../src/state/AuthProvider';
import { ModuloProvider } from '../src/state/ModuloProvider';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { sessionStorage } from '../src/services/sessionStorage';
import { CategoriaFinanceira } from '../src/types/financas';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true,
  }),
  usePathname: () => '/financas/categorias',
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
  mockPush.mockReset();
  jest.mocked(sessionStorage.read).mockResolvedValue(usuario);
  jest.mocked(sessionStorage.write).mockResolvedValue(undefined);
});

function resposta(body: unknown, status = 200, headers?: { get: (nome: string) => string | null }) {
  return { ok: status < 400, status, headers, json: async () => body };
}

function categoria(campos: Partial<CategoriaFinanceira> = {}): CategoriaFinanceira {
  return {
    id: 1,
    nome: 'Moradia',
    natureza: 'DESPESA',
    categoriaPaiId: null,
    cor: '#B45309',
    icone: 'home',
    arquivada: false,
    arquivadoEm: null,
    versao: 0,
    criadoEm: '2026-11-29T15:04:05.123456Z',
    atualizadoEm: '2026-11-29T15:04:05.123456Z',
    ...campos,
  };
}

const moradia = categoria({ id: 1, nome: 'Moradia' });
const alimentacao = categoria({ id: 2, nome: 'Alimentação', cor: '#DC2626', icone: 'utensils' });
const mercado = categoria({ id: 3, nome: 'Mercado', categoriaPaiId: 2, cor: null, icone: null });
const salario = categoria({
  id: 4, nome: 'Salário', natureza: 'RECEITA', cor: '#16A34A', icone: 'wallet',
});
const outrosArquivado = categoria({
  id: 5, nome: 'Outros', arquivada: true, arquivadoEm: '2026-12-01T10:00:00Z',
});
const aluguelArquivado = categoria({
  id: 6, nome: 'Aluguel', categoriaPaiId: 5, cor: null, icone: null,
  arquivada: true, arquivadoEm: '2026-12-01T10:00:00Z',
});

/** Responde `/api/modulos` como ligado e delega as chamadas de categorias ao teste. */
function comModulos(handler: (url: string, options: RequestInit) => Promise<unknown>) {
  fetchMock.mockImplementation((url: string, options: RequestInit) => {
    if (String(url).endsWith('/api/modulos')) {
      return Promise.resolve(resposta({ tarefas: true, financas: true }));
    }
    return handler(String(url), options);
  });
}

function renderCategorias() {
  return render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 0, left: 0, right: 0, bottom: 0 },
    }}>
      <ThemeProvider>
        <AuthProvider>
          <ModuloProvider>
            <CategoriasScreen />
          </ModuloProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

function abrirNova() {
  fireEvent.press(screen.getByLabelText('Nova'));
}

function digitarNome(nome: string) {
  fireEvent.changeText(screen.getByLabelText('Nome da categoria'), nome);
}

describe('CategoriasScreen — lista em dois níveis', () => {
  it('agrupa despesa → receita, indenta filhas e mostra o vínculo pai/filha', async () => {
    comModulos(async () => resposta([moradia, alimentacao, mercado, salario]));
    renderCategorias();

    await screen.findByText('Alimentação');
    expect(screen.getByText('Despesas')).toBeTruthy();
    expect(screen.getByText('Receitas')).toBeTruthy();
    expect(screen.getByText('Categoria principal · 1 subcategoria')).toBeTruthy();
    expect(screen.getByText('Subcategoria de Alimentação')).toBeTruthy();
    expect(screen.getByText('3 categorias')).toBeTruthy();
    expect(screen.getByText('1 categoria')).toBeTruthy();

    expect(screen.getByLabelText('Editar categoria Alimentação')).toBeTruthy();
    expect(screen.getByLabelText('Editar subcategoria Mercado de Alimentação')).toBeTruthy();
    expect(screen.getByLabelText('Adicionar subcategoria em Alimentação')).toBeTruthy();
    expect(screen.queryByLabelText('Adicionar subcategoria em Mercado')).toBeNull();
    expect(fetchMock.mock.calls.some(([url]) => String(url)
      .endsWith('/api/financas/categorias?incluirArquivadas=true'))).toBe(true);
  });

  it('mostra as arquivadas por padrão, com selo e sem edição; o toggle só filtra no cliente', async () => {
    let listas = 0;
    comModulos(async () => { listas += 1; return resposta([moradia, outrosArquivado, aluguelArquivado]); });
    renderCategorias();

    await screen.findByText('Outros');
    expect(screen.getByText('Aluguel')).toBeTruthy();
    expect(screen.getAllByText('Arquivada')).toHaveLength(2);
    expect(screen.getByLabelText('Mostrar arquivadas').props.accessibilityState)
      .toMatchObject({ checked: true });
    expect(screen.queryByLabelText('Editar categoria Outros')).toBeNull();
    expect(screen.getByLabelText('Desarquivar categoria Outros')).toBeTruthy();
    const chamadas = listas;

    fireEvent.press(screen.getByLabelText('Mostrar arquivadas'));
    expect(screen.queryByText('Outros')).toBeNull();
    expect(screen.queryByText('Aluguel')).toBeNull();
    expect(screen.getByText('Moradia')).toBeTruthy();
    expect(listas).toBe(chamadas);

    fireEvent.press(screen.getByLabelText('Mostrar arquivadas'));
    await screen.findByText('Outros');
  });

  it('mostra carregando enquanto a lista não chega', async () => {
    let liberar!: (valor: unknown) => void;
    const pendente = new Promise(resolve => { liberar = resolve; });
    comModulos(() => pendente);
    renderCategorias();

    await screen.findByText(/Carregando categorias/);
    await act(async () => { liberar(resposta([alimentacao])); });
    await screen.findByText('Alimentação');
    expect(screen.queryByText(/Carregando categorias/)).toBeNull();
  });

  it('mostra o vazio com ação de criar', async () => {
    comModulos(async () => resposta([]));
    renderCategorias();

    await screen.findByText('Nenhuma categoria por aqui');
    fireEvent.press(screen.getByLabelText('Criar categoria'));
    await screen.findByText('Nova categoria');
    expect(screen.getByLabelText('Nome da categoria')).toBeTruthy();
  });

  it('mostra erro de carga e recarrega ao tocar em Tentar novamente', async () => {
    let chamadas = 0;
    comModulos(async () => {
      chamadas += 1;
      if (chamadas === 1) throw new Error('network');
      return resposta([alimentacao]);
    });
    renderCategorias();

    await screen.findByText(
      'Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.');
    fireEvent.press(screen.getByLabelText('Tentar novamente'));
    await screen.findByText('Alimentação');
    expect(chamadas).toBe(2);
  });

  it('não repassa mensagem crua de corpo fora do contrato', async () => {
    comModulos(async () => resposta({ categorias: [] }));
    renderCategorias();

    await screen.findByText('Não foi possível concluir a ação. Tente novamente.');
    expect(screen.queryByText('Resposta inesperada do servidor.')).toBeNull();
    expect(screen.getByLabelText('Tentar novamente')).toBeTruthy();
  });

  it('401 na carga encerra a sessão e não renderiza a lista', async () => {
    comModulos(async () => resposta({ code: 'NAO_AUTENTICADO', message: 'Sessão expirada.' }, 401));
    renderCategorias();

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByText('Alimentação')).toBeNull();
    expect(screen.queryByText('Nenhuma categoria por aqui')).toBeNull();
  });
});

describe('CategoriasScreen — criação', () => {
  it('valida localmente antes de chamar a API', async () => {
    let posts = 0;
    comModulos(async (_url, options) => {
      if (options.method === 'POST') posts += 1;
      return resposta([]);
    });
    renderCategorias();

    await screen.findByText('Nenhuma categoria por aqui');
    abrirNova();
    fireEvent.press(screen.getByLabelText('Criar categoria'));

    await screen.findByText('Confira os campos destacados.');
    expect(screen.getByText('Informe o nome da categoria.')).toBeTruthy();
    expect(posts).toBe(0);
  });

  it('cria raiz com natureza, cor, ícone e Idempotency-Key', async () => {
    const envio: { corpo?: Record<string, unknown>; cabecalhos?: Record<string, string> } = {};
    let liberarPost!: (valor: unknown) => void;
    comModulos(async (_url, options) => {
      if (options.method === 'POST') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        envio.cabecalhos = options.headers as Record<string, string>;
        return new Promise(resolve => { liberarPost = resolve; });
      }
      return resposta([]);
    });
    renderCategorias();

    await screen.findByText('Nenhuma categoria por aqui');
    abrirNova();
    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Natureza Receita'));
    fireEvent.press(screen.getByLabelText('Cor #DC2626'));
    fireEvent.press(screen.getByLabelText('Ícone Alimentação'));
    fireEvent.press(screen.getByLabelText('Criar categoria'));
    await waitFor(() => expect(envio.corpo).toBeTruthy());

    expect(envio.corpo).toEqual({
      nome: 'Mercado',
      natureza: 'RECEITA',
      categoriaPaiId: null,
      cor: '#DC2626',
      icone: 'utensils',
    });
    expect(envio.cabecalhos?.['Idempotency-Key']).toMatch(/.+/);
    expect(screen.getByLabelText('Criar categoria').props.accessibilityState)
      .toMatchObject({ disabled: true, busy: true });

    await act(async () => { liberarPost(resposta(categoria({ nome: 'Mercado', natureza: 'RECEITA' }), 201)); });
    await screen.findByText('Categoria criada.');
    expect(screen.queryByLabelText('Nome da categoria')).toBeNull();
  });

  it('cria subcategoria pelo atalho da raiz com natureza herdada e travada', async () => {
    const envio: { corpo?: Record<string, unknown> } = {};
    comModulos(async (_url, options) => {
      if (options.method === 'POST') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        return resposta({ ...mercado, versao: 0 }, 201);
      }
      return resposta([alimentacao]);
    });
    renderCategorias();

    await screen.findByText('Alimentação');
    fireEvent.press(screen.getByLabelText('Adicionar subcategoria em Alimentação'));
    await screen.findByText('Nova subcategoria');
    expect(screen.getByLabelText('Categoria principal: Alimentação').props.accessibilityState)
      .toMatchObject({ selected: true });
    expect(screen.getByLabelText('Natureza Despesa').props.accessibilityState)
      .toMatchObject({ selected: true, disabled: true });
    expect(screen.getByLabelText('Natureza Receita').props.accessibilityState)
      .toMatchObject({ disabled: true });

    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Criar subcategoria'));

    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo).toEqual({
      nome: 'Mercado',
      natureza: 'DESPESA',
      categoriaPaiId: 2,
      cor: null,
      icone: null,
    });
    await screen.findByText('Categoria criada.');
  });

  it('permite escolher a categoria principal no formulário de nova categoria', async () => {
    const envio: { corpo?: Record<string, unknown> } = {};
    comModulos(async (_url, options) => {
      if (options.method === 'POST') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        return resposta({ ...mercado, versao: 0 }, 201);
      }
      return resposta([alimentacao]);
    });
    renderCategorias();

    await screen.findByText('Alimentação');
    abrirNova();
    fireEvent.press(screen.getByLabelText('Categoria principal: Alimentação'));
    expect(screen.getByLabelText('Natureza Despesa').props.accessibilityState)
      .toMatchObject({ disabled: true });
    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Criar subcategoria'));

    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo).toMatchObject({ categoriaPaiId: 2, natureza: 'DESPESA' });
  });

  it('mostra errors[] por campo e preserva o formulário no POST inválido', async () => {
    comModulos(async (_url, options) => {
      if (options.method === 'POST') {
        return resposta({
          code: 'DADOS_INVALIDOS',
          message: 'Confira os campos.',
          errors: [
            { campo: 'nome', mensagem: 'Nome inválido no servidor.' },
            { campo: 'natureza', mensagem: 'Natureza inválida no servidor.' },
            { campo: 'categoriaPaiId', mensagem: 'Pai inválido no servidor.' },
            { campo: 'cor', mensagem: 'Cor inválida no servidor.' },
            { campo: 'icone', mensagem: 'Ícone inválido no servidor.' },
          ],
        }, 400);
      }
      return resposta([]);
    });
    renderCategorias();

    await screen.findByText('Nenhuma categoria por aqui');
    abrirNova();
    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Criar categoria'));

    await screen.findByText('Confira os dados informados e tente novamente.');
    for (const mensagem of [
      'Nome inválido no servidor.', 'Natureza inválida no servidor.', 'Pai inválido no servidor.',
      'Cor inválida no servidor.', 'Ícone inválido no servidor.',
    ]) {
      expect(screen.getByText(mensagem)).toBeTruthy();
    }
    expect(screen.getByLabelText('Nome da categoria').props.value).toBe('Mercado');

    fireEvent.changeText(screen.getByLabelText('Nome da categoria'), 'Mercado correto');
    expect(screen.queryByText('Nome inválido no servidor.')).toBeNull();
    expect(screen.queryByText('Pai inválido no servidor.')).toBeNull();
  });

  it('explica o 409 CATEGORIA_DUPLICADA com nome reservado por arquivada', async () => {
    comModulos(async (_url, options) => {
      if (options.method === 'POST') {
        return resposta({
          code: 'CATEGORIA_DUPLICADA',
          message: 'Já existe uma categoria com esse nome neste nível.',
          errors: [{ campo: 'nome', mensagem: 'Já existe uma categoria com esse nome neste nível.' }],
        }, 409);
      }
      return resposta([alimentacao, outrosArquivado]);
    });
    renderCategorias();

    await screen.findByText('Alimentação');
    abrirNova();
    digitarNome('Outros');
    fireEvent.press(screen.getByLabelText('Criar categoria'));

    await screen.findByText(
      /O nome está reservado por uma categoria arquivada neste nível: desarquive-a ou use outro nome\./);
    expect(screen.getAllByText('Já existe uma categoria com esse nome neste nível.').length)
      .toBeGreaterThanOrEqual(1);
    expect(screen.getByLabelText('Nome da categoria').props.value).toBe('Outros');
  });

  it('não acrescenta o aviso de arquivada quando não há correspondência local', async () => {
    comModulos(async (_url, options) => {
      if (options.method === 'POST') {
        return resposta({
          code: 'CATEGORIA_DUPLICADA',
          message: 'Já existe uma categoria com esse nome neste nível.',
        }, 409);
      }
      return resposta([alimentacao]);
    });
    renderCategorias();

    await screen.findByText('Alimentação');
    abrirNova();
    digitarNome('Outros');
    fireEvent.press(screen.getByLabelText('Criar categoria'));

    await screen.findByText('Já existe uma categoria com esse nome neste nível.');
    expect(screen.queryByText(/O nome está reservado por uma categoria arquivada/)).toBeNull();
  });

  it('reusa a chave na retentativa do mesmo payload e renova ao mudar os dados', async () => {
    const chaves: string[] = [];
    comModulos(async (_url, options) => {
      if (options.method === 'POST') {
        chaves.push((options.headers as Record<string, string>)['Idempotency-Key']);
        return resposta({ message: 'Falha temporária.' }, 500);
      }
      return resposta([]);
    });
    renderCategorias();

    await screen.findByText('Nenhuma categoria por aqui');
    abrirNova();
    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Criar categoria'));
    await waitFor(() => expect(chaves).toHaveLength(1));
    await screen.findByText(
      'Não foi possível concluir a ação agora. Tente novamente em alguns instantes.');

    fireEvent.press(screen.getByLabelText('Criar categoria'));
    await waitFor(() => expect(chaves).toHaveLength(2));
    expect(chaves[1]).toBe(chaves[0]);

    digitarNome('Mercado renomeado');
    fireEvent.press(screen.getByLabelText('Criar categoria'));
    await waitFor(() => expect(chaves).toHaveLength(3));
    expect(chaves[2]).not.toBe(chaves[0]);
  });

  it('renova a Idempotency-Key depois de um envio bem-sucedido e em 422 reutilizada', async () => {
    const chaves: string[] = [];
    let falhar = true;
    comModulos(async (_url, options) => {
      if (options.method === 'POST') {
        chaves.push((options.headers as Record<string, string>)['Idempotency-Key']);
        if (falhar) return resposta({ code: 'CHAVE_IDEMPOTENCIA_REUTILIZADA' }, 422);
        return resposta(categoria({ nome: 'Mercado' }), 201);
      }
      return resposta([]);
    });
    renderCategorias();

    await screen.findByText('Nenhuma categoria por aqui');
    abrirNova();
    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Criar categoria'));
    await waitFor(() => expect(chaves).toHaveLength(1));
    await screen.findByText(
      'Esta ação já foi enviada com outros dados. Recarregue a lista e tente novamente.');

    falhar = false;
    fireEvent.press(screen.getByLabelText('Criar categoria'));
    await waitFor(() => expect(chaves).toHaveLength(2));
    expect(chaves[1]).not.toBe(chaves[0]);
    await screen.findByText('Categoria criada.');

    abrirNova();
    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Criar categoria'));
    await waitFor(() => expect(chaves).toHaveLength(3));
    expect(chaves[2]).not.toBe(chaves[1]);
  });

  it('fecha e reabre o formulário com nova chave, mantendo o reuso na retentativa', async () => {
    const chaves: string[] = [];
    comModulos(async (_url, options) => {
      if (options.method === 'POST') {
        chaves.push((options.headers as Record<string, string>)['Idempotency-Key']);
        return resposta({ message: 'Falha temporária.' }, 500);
      }
      return resposta([]);
    });
    renderCategorias();

    await screen.findByText('Nenhuma categoria por aqui');
    abrirNova();
    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Criar categoria'));
    await waitFor(() => expect(chaves).toHaveLength(1));
    await screen.findByText('Não foi possível concluir a ação agora. Tente novamente em alguns instantes.');

    // Retentativa sem fechar: mesma chave.
    fireEvent.press(screen.getByLabelText('Criar categoria'));
    await waitFor(() => expect(chaves).toHaveLength(2));
    expect(chaves[1]).toBe(chaves[0]);
    await waitFor(() => expect(screen.getByLabelText('Cancelar').props.accessibilityState)
      .toMatchObject({ disabled: false }));

    // Fechar e reabrir é uma nova sessão de formulário: mesma payload, chave nova (D42).
    fireEvent.press(screen.getByLabelText('Cancelar'));
    await waitFor(() => expect(screen.queryByLabelText('Nome da categoria')).toBeNull());
    abrirNova();
    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Criar categoria'));
    await waitFor(() => expect(chaves).toHaveLength(3));
    expect(chaves[2]).not.toBe(chaves[0]);
  });

  it('não dispara duas criações em dois toques no mesmo frame', async () => {
    let tentativas = 0;
    let liberarPost!: (valor: unknown) => void;
    comModulos(async (_url, options) => {
      if (options.method === 'POST') {
        tentativas += 1;
        return new Promise(resolve => { liberarPost = resolve; });
      }
      return resposta([]);
    });
    renderCategorias();

    await screen.findByText('Nenhuma categoria por aqui');
    abrirNova();
    digitarNome('Mercado');

    const botao = screen.getByLabelText('Criar categoria');
    act(() => {
      fireEvent.press(botao);
      fireEvent.press(botao);
    });
    await waitFor(() => expect(tentativas).toBe(1));

    await act(async () => { liberarPost(resposta(categoria({ nome: 'Mercado' }), 201)); });
    await screen.findByText('Categoria criada.');
  });

  it('401 encerra o formulário e delega ao fluxo de sessão existente', async () => {
    comModulos(async (_url, options) => {
      if (options.method === 'POST') return resposta({ code: 'NAO_AUTENTICADO' }, 401);
      return resposta([]);
    });
    renderCategorias();

    await screen.findByText('Nenhuma categoria por aqui');
    abrirNova();
    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Criar categoria'));

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByLabelText('Nome da categoria')).toBeNull();
  });
});

describe('CategoriasScreen — ações da lista', () => {
  it('não dispara duas ações em dois toques no mesmo frame', async () => {
    let acoes = 0;
    let liberar!: (valor: unknown) => void;
    comModulos(async (url) => {
      if (String(url).endsWith('/arquivar')) {
        acoes += 1;
        return new Promise(resolve => { liberar = resolve; });
      }
      return resposta([alimentacao]);
    });
    renderCategorias();

    await screen.findByText('Alimentação');
    const botao = screen.getByLabelText('Arquivar categoria Alimentação');
    act(() => {
      fireEvent.press(botao);
      fireEvent.press(botao);
    });
    await waitFor(() => expect(acoes).toBe(1));

    await act(async () => {
      liberar(resposta({ ...alimentacao, arquivada: true }));
    });
    await screen.findByText('Categoria arquivada.');
  });
});

describe('CategoriasScreen — edição concorrente', () => {
  it('envia a versao lida e só nome/cor/ícone no PUT', async () => {
    let corpoEnviado: Record<string, unknown> | null = null;
    let cabecalhosEnviados: Record<string, string> | null = null;
    comModulos(async (_url, options) => {
      if (options.method === 'PUT') {
        corpoEnviado = JSON.parse(String(options.body)) as Record<string, unknown>;
        cabecalhosEnviados = options.headers as Record<string, string>;
        return resposta({ ...alimentacao, nome: 'Mercado', versao: 1 });
      }
      return resposta([alimentacao]);
    });
    renderCategorias();

    await screen.findByText('Alimentação');
    fireEvent.press(screen.getByLabelText('Editar categoria Alimentação'));
    await screen.findByText('Editar categoria');
    expect(screen.getByText('Despesa · Categoria principal')).toBeTruthy();
    expect(screen.queryByLabelText('Natureza Despesa')).toBeNull();
    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await waitFor(() => expect(corpoEnviado).toBeTruthy());
    expect(corpoEnviado).toEqual({
      nome: 'Mercado', cor: '#DC2626', icone: 'utensils', versao: 0,
    });
    expect(corpoEnviado).not.toHaveProperty('natureza');
    expect(corpoEnviado).not.toHaveProperty('categoriaPaiId');
    expect(cabecalhosEnviados).not.toHaveProperty('Idempotency-Key');
    await screen.findByText('Categoria atualizada.');
  });

  it('mostra "Subcategoria de" ao editar filha e preserva o pai na explicação', async () => {
    comModulos(async () => resposta([alimentacao, mercado]));
    renderCategorias();

    await screen.findByText('Mercado');
    fireEvent.press(screen.getByLabelText('Editar subcategoria Mercado de Alimentação'));
    await screen.findByText('Editar categoria');
    expect(screen.getByText('Despesa · Subcategoria de Alimentação')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Cancelar'));
  });

  it('409 na edição recarrega a lista e encerra a edição', async () => {
    let listas = 0;
    comModulos(async (_url, options) => {
      if (options.method === 'PUT') {
        return resposta({
          code: 'CONFLITO_CONCORRENCIA',
          message: 'A categoria foi alterada por outra pessoa. Recarregue e tente novamente.',
        }, 409);
      }
      listas += 1;
      return resposta([alimentacao]);
    });
    renderCategorias();

    await screen.findByText('Alimentação');
    fireEvent.press(screen.getByLabelText('Editar categoria Alimentação'));
    await screen.findByText('Editar categoria');
    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await screen.findByText(
      'A categoria foi alterada por outra pessoa. Recarregue e tente novamente.');
    expect(screen.queryByLabelText('Nome da categoria')).toBeNull();
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(2));
  });

  it('404 na edição recarrega a lista e encerra a edição', async () => {
    comModulos(async (_url, options) => {
      if (options.method === 'PUT') {
        return resposta({ code: 'NAO_ENCONTRADO', message: 'Categoria não encontrada.' }, 404);
      }
      return resposta([alimentacao]);
    });
    renderCategorias();

    await screen.findByText('Alimentação');
    fireEvent.press(screen.getByLabelText('Editar categoria Alimentação'));
    await screen.findByText('Editar categoria');
    digitarNome('Mercado');
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await screen.findByText('Registro não encontrado. Atualize a lista.');
    expect(screen.queryByLabelText('Nome da categoria')).toBeNull();
  });
});

describe('CategoriasScreen — arquivar e excluir', () => {
  it('explica o 409 CATEGORIA_COM_SUBCATEGORIAS ao arquivar raiz com filha', async () => {
    let listas = 0;
    comModulos(async (url) => {
      if (String(url).endsWith('/arquivar')) {
        return resposta({
          code: 'CATEGORIA_COM_SUBCATEGORIAS',
          message: 'Exclua ou arquive as subcategorias antes.',
        }, 409);
      }
      listas += 1;
      return resposta([alimentacao, mercado]);
    });
    renderCategorias();

    await screen.findByText('Alimentação');
    fireEvent.press(screen.getByLabelText('Arquivar categoria Alimentação'));

    await screen.findByText('Exclua ou arquive as subcategorias antes.');
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(2));
  });

  it('explica o 409 CATEGORIA_ARQUIVADA ao desarquivar filha com a raiz arquivada', async () => {
    comModulos(async (url) => {
      if (String(url).endsWith('/desarquivar')) {
        return resposta({
          code: 'CATEGORIA_ARQUIVADA',
          message: 'A categoria principal está arquivada. Desarquive-a primeiro.',
        }, 409);
      }
      return resposta([outrosArquivado, aluguelArquivado]);
    });
    renderCategorias();

    await screen.findByText('Aluguel');
    fireEvent.press(screen.getByLabelText('Desarquivar subcategoria Aluguel de Outros'));

    await screen.findByText('A categoria principal está arquivada. Desarquive-a primeiro.');
  });

  it('arquiva, desarquiva e exclui somente após confirmação', async () => {
    let arquivada = false;
    let excluida = false;
    const cabecalhosAcoes: (Record<string, string> | undefined)[] = [];
    comModulos(async (url, options) => {
      if (String(url).endsWith('/arquivar')) {
        cabecalhosAcoes.push(options.headers as Record<string, string>);
        arquivada = true;
        return resposta({ ...alimentacao, arquivada: true });
      }
      if (String(url).endsWith('/desarquivar')) {
        cabecalhosAcoes.push(options.headers as Record<string, string>);
        arquivada = false;
        return resposta({ ...alimentacao, arquivada: false });
      }
      if (options.method === 'DELETE') {
        cabecalhosAcoes.push(options.headers as Record<string, string>);
        excluida = true;
        return { ok: true, status: 204 };
      }
      return resposta(excluida ? [] : [{ ...alimentacao, arquivada }]);
    });
    renderCategorias();

    await screen.findByText('Alimentação');
    fireEvent.press(screen.getByLabelText('Arquivar categoria Alimentação'));
    await screen.findByText('Categoria arquivada.');
    await screen.findByLabelText('Desarquivar categoria Alimentação');

    fireEvent.press(screen.getByLabelText('Desarquivar categoria Alimentação'));
    await screen.findByText('Categoria desarquivada.');
    await screen.findByLabelText('Editar categoria Alimentação');

    fireEvent.press(screen.getByLabelText('Excluir categoria Alimentação'));
    await screen.findByText('Excluir categoria?');
    expect(screen.getByText(
      '“Alimentação” será excluída definitivamente. Exclua as subcategorias antes — '
      + 'arquivá-las não libera a exclusão da principal. Para manter o histórico, arquive a categoria principal.',
    )).toBeTruthy();
    expect(excluida).toBe(false);
    fireEvent.press(screen.getByLabelText('Excluir categoria'));

    await screen.findByText('Categoria excluída.');
    await screen.findByText('Nenhuma categoria por aqui');
    expect(excluida).toBe(true);
    expect(cabecalhosAcoes).toHaveLength(3);
    for (const cabecalhos of cabecalhosAcoes) {
      expect(cabecalhos).not.toHaveProperty('Idempotency-Key');
    }
  });
});

describe('CategoriasScreen — rate limit', () => {
  it('mostra a mensagem do servidor e respeita o Retry-After no envio', async () => {
    jest.useFakeTimers();
    try {
      comModulos(async (_url, options) => {
        if (options.method === 'POST') {
          return resposta({
            code: 'MUITAS_REQUISICOES', message: 'Muitas requisições. Aguarde e tente novamente.',
          }, 429, { get: (nome: string) => (nome === 'Retry-After' ? '42' : null) });
        }
        return resposta([]);
      });
      renderCategorias();

      await screen.findByText('Nenhuma categoria por aqui');
      abrirNova();
      digitarNome('Mercado');
      fireEvent.press(screen.getByLabelText('Criar categoria'));

      await screen.findByText('Muitas requisições. Aguarde e tente novamente.');
      expect(screen.getByText('Aguarde 42 segundos antes de tentar novamente.')).toBeTruthy();
      expect(screen.getByLabelText('Criar categoria').props.accessibilityState)
        .toMatchObject({ disabled: true });

      act(() => { jest.advanceTimersByTime(42000); });
      await waitFor(() => expect(screen.getByLabelText('Criar categoria').props.accessibilityState)
        .toMatchObject({ disabled: false }));
    } finally {
      jest.useRealTimers();
    }
  });

  it('mostra o Retry-After também em erro de ação (arquivar)', async () => {
    jest.useFakeTimers();
    try {
      comModulos(async (url) => {
        if (String(url).endsWith('/arquivar')) {
          return resposta({
            code: 'MUITAS_REQUISICOES', message: 'Muitas requisições. Aguarde e tente novamente.',
          }, 429, { get: (nome: string) => (nome === 'Retry-After' ? '30' : null) });
        }
        return resposta([alimentacao]);
      });
      renderCategorias();

      await screen.findByText('Alimentação');
      fireEvent.press(screen.getByLabelText('Arquivar categoria Alimentação'));

      await screen.findByText('Muitas requisições. Aguarde e tente novamente.');
      expect(screen.getByText('Aguarde 30 segundos antes de tentar novamente.')).toBeTruthy();
      expect(screen.getByLabelText('Arquivar categoria Alimentação').props.accessibilityState)
        .toMatchObject({ disabled: true });

      act(() => { jest.advanceTimersByTime(30000); });
      await waitFor(() => expect(screen.getByLabelText('Arquivar categoria Alimentação')
        .props.accessibilityState).toMatchObject({ disabled: false }));
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('CategoriasScreen — persistência', () => {
  it('não grava categoria em AsyncStorage/SecureStore (carga, criação, exclusão e 401)', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    jest.mocked(SecureStore.setItemAsync).mockClear();
    try {
      comModulos(async (url, options) => {
        if (String(url).endsWith('/arquivar')) {
          return resposta({ code: 'NAO_AUTENTICADO', message: 'Sessão expirada.' }, 401);
        }
        if (options.method === 'POST') return resposta(alimentacao, 201);
        if (options.method === 'DELETE') return { ok: true, status: 204 };
        return resposta([alimentacao]);
      });
      renderCategorias();

      await screen.findByText('Alimentação');
      abrirNova();
      digitarNome('Mercado');
      fireEvent.press(screen.getByLabelText('Criar categoria'));
      await screen.findByText('Categoria criada.');

      await waitFor(() => expect(screen.getByLabelText('Excluir categoria Alimentação')
        .props.accessibilityState).toMatchObject({ disabled: false }));
      fireEvent.press(screen.getByLabelText('Excluir categoria Alimentação'));
      await screen.findByText('Excluir categoria?');
      fireEvent.press(screen.getByLabelText('Excluir categoria'));
      await screen.findByText('Categoria excluída.');

      await waitFor(() => expect(screen.getByLabelText('Arquivar categoria Alimentação')
        .props.accessibilityState).toMatchObject({ disabled: false }));
      fireEvent.press(screen.getByLabelText('Arquivar categoria Alimentação'));
      await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));

      expect(setItem).not.toHaveBeenCalled();
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    } finally {
      setItem.mockRestore();
    }
  });
});
