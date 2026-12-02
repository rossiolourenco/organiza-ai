import React from 'react';
import { Text, TextInput, View } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import LancamentoRapidoScreen from '../src/features/financas/LancamentoRapidoScreen';
import { Button } from '../src/components/ui';
import { AuthProvider, useAuth } from '../src/state/AuthProvider';
import { ModuloProvider } from '../src/state/ModuloProvider';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { sessionStorage } from '../src/services/sessionStorage';
import { dataHojeApi, formatarDataApi } from '../src/domain/financas/data';
import {
  categoriaPadraoLancamentoRapido, consumirSolicitacaoFormularioCompleto,
  contaPadraoLancamentoRapido, iniciarMemoriaLancamentoRapido, lembrarPadroesLancamentoRapido,
  limparMemoriaLancamentoRapido, solicitarFormularioCompleto,
} from '../src/domain/financas/lancamento-rapido';
import { revisaoDasFinancas } from '../src/domain/financas/revalidacao';
import { CategoriaFinanceira, ContaFinanceira, LancamentoFinanceiro } from '../src/types/financas';

const mockRouter = {
  push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true,
};
const mockEfeitosFoco: (() => void | (() => void))[] = [];

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/financas/novoLancamento',
  // A aba revalida contas/categorias no foco; o teste dispara o efeito manualmente.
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

beforeEach(async () => {
  await AsyncStorage.clear();
  global.fetch = fetchMock;
  fetchMock.mockReset();
  mockRouter.push.mockClear();
  mockRouter.replace.mockClear();
  mockRouter.back.mockClear();
  mockEfeitosFoco.length = 0;
  jest.mocked(sessionStorage.read).mockResolvedValue(usuario);
  jest.mocked(sessionStorage.write).mockResolvedValue(undefined);
  limparMemoriaLancamentoRapido();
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
    id: 34,
    nome: 'Restaurante',
    natureza: 'DESPESA',
    categoriaPaiId: 2,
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
    data: dataHojeApi(),
    pagoEm: null,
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

const corrente = conta({ id: 12, nome: 'Conta corrente' });
const carteira = conta({ id: 13, nome: 'Carteira' });
const contaAntiga = conta({ id: 14, nome: 'Conta antiga', arquivada: true,
  arquivadoEm: '2026-12-01T10:00:00Z' });

const alimentacao = categoria({ id: 2, nome: 'Alimentação', categoriaPaiId: null });
const restaurante = categoria({ id: 34, nome: 'Restaurante' });
const salario = categoria({ id: 36, nome: 'Salário', natureza: 'RECEITA', categoriaPaiId: null });
const mercadoAntigo = categoria({ id: 35, nome: 'Mercado antigo', arquivada: true,
  arquivadoEm: '2026-12-01T10:00:00Z' });

function comModulos(handler: (url: string, options: RequestInit) => Promise<unknown>) {
  fetchMock.mockImplementation((url: string, options: RequestInit) => {
    if (String(url).endsWith('/api/modulos')) {
      return Promise.resolve(resposta({ tarefas: true, financas: true }));
    }
    return handler(String(url), options);
  });
}

function leituras(opcoes: {
  contas?: ContaFinanceira[];
  categorias?: CategoriaFinanceira[];
} = {}) {
  const contas = opcoes.contas ?? [corrente, carteira];
  const categorias = opcoes.categorias ?? [alimentacao, restaurante, salario];
  return async (url: string) => {
    if (url.endsWith('/api/financas/contas?incluirArquivadas=false')) return resposta(contas);
    if (url.endsWith('/api/financas/categorias?incluirArquivadas=false')) return resposta(categorias);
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

function renderRapido() {
  return render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 0, left: 0, right: 0, bottom: 0 },
    }}>
      <ThemeProvider>
        <AuthProvider>
          <ModuloProvider>
            <LancamentoRapidoScreen />
          </ModuloProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

function renderSonda() {
  return render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 0, left: 0, right: 0, bottom: 0 },
    }}>
      <ThemeProvider>
        <AuthProvider>
          <SondaDeSessao />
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

/** Criação bem-sucedida já lembrada por um usuário de teste (sem passar pela UI). */
function lembrarPadroesDeTeste() {
  iniciarMemoriaLancamentoRapido(1);
  lembrarPadroesLancamentoRapido(12, 'DESPESA', 34);
}

/** Sonda mínima do `AuthProvider` para provar que logout/expiração limpam a memória do rápido. */
function SondaDeSessao() {
  const { session, expire, clear } = useAuth();
  return <View>
    <Text>{session ? 'com sessão' : 'sem sessão'}</Text>
    <Button title="Expirar sessão" onPress={() => expire('test-token')} />
    <Button title="Limpar sessão" onPress={() => { void clear(); }} />
  </View>;
}

describe('LancamentoRapidoScreen — padrões e memória', () => {
  it('abre em despesa, hoje, pendente, foco na descrição e ordem dos campos', async () => {
    comModulos(leituras());
    renderRapido();

    await screen.findByText('Novo lançamento');
    expect(screen.getByLabelText('Tipo Despesa').props.accessibilityState)
      .toMatchObject({ selected: true });
    expect(screen.getByLabelText('Tipo Receita').props.accessibilityState)
      .toMatchObject({ selected: false });

    const entradas = screen.UNSAFE_getAllByType(TextInput);
    expect(entradas.map(item => item.props.accessibilityLabel))
      .toEqual(['Descrição', 'Valor do lançamento', 'Data do lançamento']);
    expect(entradas[0].props.autoFocus).toBe(true);
    expect(entradas[1].props.value).toBe('');
    expect(entradas[2].props.value).toBe(formatarDataApi(dataHojeApi()));
    expect(screen.getByLabelText('Já foi pago').props.accessibilityState)
      .toMatchObject({ checked: false });
    expect(screen.queryByText(/^Pago em /)).toBeNull();

    // Sem memória e com duas contas ativas, nada é escolhido; nada de transferência/ajuste no rápido.
    expect(screen.getByLabelText('Conta Conta corrente').props.accessibilityState)
      .toMatchObject({ selected: false });
    expect(screen.getByLabelText('Categoria Alimentação › Restaurante').props.accessibilityState)
      .toMatchObject({ selected: false });
    expect(screen.queryByText('Transferência')).toBeNull();
    expect(screen.queryByText('Ajuste de saldo')).toBeNull();
  });

  it('reaproveita a conta e a categoria lembradas e troca a natureza reaplicando a da nova', async () => {
    lembrarPadroesDeTeste();
    comModulos(leituras());
    renderRapido();

    await screen.findByText('Novo lançamento');
    expect(screen.getByLabelText('Conta Conta corrente').props.accessibilityState)
      .toMatchObject({ selected: true });
    expect(screen.getByLabelText('Categoria Alimentação › Restaurante').props.accessibilityState)
      .toMatchObject({ selected: true });

    // Receita: a categoria de despesa some e a de receita lembrada (nenhuma, ainda) fica vazia.
    fireEvent.press(screen.getByLabelText('Tipo Receita'));
    expect(screen.queryByLabelText('Categoria Alimentação › Restaurante')).toBeNull();
    expect(screen.getByLabelText('Categoria Salário').props.accessibilityState)
      .toMatchObject({ selected: false });

    // Voltar para despesa reaplica a categoria lembrada (D269).
    fireEvent.press(screen.getByLabelText('Tipo Despesa'));
    expect(screen.getByLabelText('Categoria Alimentação › Restaurante').props.accessibilityState)
      .toMatchObject({ selected: true });
  });

  it('usa a única conta ativa como fallback e nunca oferece conta/categoria arquivada', async () => {
    iniciarMemoriaLancamentoRapido(1);
    // Padrões lembrados que ficaram arquivados são descartados (não viram seleção nem "única conta ativa").
    lembrarPadroesLancamentoRapido(14, 'DESPESA', 35);
    comModulos(leituras({
      contas: [corrente, contaAntiga],
      categorias: [alimentacao, restaurante, mercadoAntigo],
    }));
    renderRapido();

    await screen.findByText('Novo lançamento');
    expect(screen.getByLabelText('Conta Conta corrente').props.accessibilityState)
      .toMatchObject({ selected: true });
    expect(screen.queryByLabelText('Conta Conta antiga')).toBeNull();
    // A categoria arquivada existe na fixture, mas não é oferecida nem reaplicada da memória.
    expect(screen.queryByLabelText('Categoria Mercado antigo')).toBeNull();
    expect(screen.getByLabelText('Categoria Alimentação › Restaurante').props.accessibilityState)
      .toMatchObject({ selected: false });
  });

  it('recarrega contas/categorias no foco sem apagar o rascunho nem a seleção válida', async () => {
    iniciarMemoriaLancamentoRapido(1);
    lembrarPadroesLancamentoRapido(12, 'DESPESA', 34);
    let contasAtuais: ContaFinanceira[] = [];
    let categoriasAtuais: CategoriaFinanceira[] = [];
    comModulos(async (url) => {
      if (url.endsWith('/api/financas/contas?incluirArquivadas=false')) return resposta(contasAtuais);
      if (url.endsWith('/api/financas/categorias?incluirArquivadas=false')) {
        return resposta(categoriasAtuais);
      }
      return resposta([]);
    });
    renderRapido();

    await screen.findByText('Novo lançamento');
    expect(screen.getByText(/Nenhuma conta ativa/)).toBeTruthy();
    digitarDescricao('Almoço');
    digitarValor('42,90');

    // "Outra tela" (Planejar) criou a conta/categoria; ao voltar o foco, a aba revalida as listas.
    contasAtuais = [corrente, carteira];
    categoriasAtuais = [alimentacao, restaurante];
    const efeito = mockEfeitosFoco[mockEfeitosFoco.length - 1];
    act(() => { efeito(); });
    await act(async () => { efeito(); });
    await screen.findByLabelText('Conta Conta corrente');

    // O rascunho continua e a memória (12/34), agora válida, é selecionada.
    expect(screen.getByLabelText('Descrição').props.value).toBe('Almoço');
    expect(screen.getByLabelText('Valor do lançamento').props.value).toBe('R$ 42,90');
    expect(screen.getByLabelText('Conta Conta corrente').props.accessibilityState)
      .toMatchObject({ selected: true });
    expect(screen.getByLabelText('Categoria Alimentação › Restaurante').props.accessibilityState)
      .toMatchObject({ selected: true });
  });

  it('não envia nada e destaca os campos quando a descrição/valor/categoria faltam', async () => {
    let posts = 0;
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') posts += 1;
      return resposta([]);
    }, { contas: [corrente, carteira], categorias: [alimentacao, restaurante] });
    renderRapido();

    await screen.findByText('Novo lançamento');
    fireEvent.press(screen.getByLabelText('Salvar lançamento'));
    await screen.findByText('Confira os campos destacados.');
    expect(screen.getByText('Informe a descrição do lançamento.')).toBeTruthy();
    expect(screen.getByText('Informe o valor.')).toBeTruthy();
    expect(screen.getByText('Escolha a categoria do lançamento.')).toBeTruthy();
    expect(posts).toBe(0);
  });
});

describe('LancamentoRapidoScreen — escrita', () => {
  it('salva com Idempotency-Key e corpo exato, trava duplo envio e bloqueia os campos', async () => {
    const envio: { corpo?: Record<string, unknown>; cabecalhos?: Record<string, string>; posts: number } =
      { posts: 0 };
    let liberarPost!: (valor: unknown) => void;
    lembrarPadroesDeTeste();
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        envio.posts += 1;
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        envio.cabecalhos = options.headers as Record<string, string>;
        return new Promise(resolve => { liberarPost = resolve; });
      }
      return resposta([]);
    });
    renderRapido();

    await screen.findByText('Novo lançamento');
    digitarDescricao('Almoço');
    digitarValor('42,90');
    fireEvent.press(screen.getByLabelText('Salvar lançamento'));
    fireEvent.press(screen.getByLabelText('Salvar lançamento'));
    await waitFor(() => expect(envio.corpo).toBeTruthy());

    expect(envio.posts).toBe(1);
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
    expect(envio.corpo).not.toHaveProperty('versao');
    expect(envio.cabecalhos?.['Idempotency-Key']).toMatch(/.+/);
    expect(envio.corpo).not.toHaveProperty('pago');

    await waitFor(() => expect(screen.getByLabelText('Descrição').props.editable).toBe(false));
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
    expect(screen.getByLabelText('Salvar lançamento').props.accessibilityState)
      .toMatchObject({ disabled: true, busy: true });

    await act(async () => { liberarPost(resposta(lancamento(), 201)); });
    await screen.findByText('Lançamento criado.');
  });

  it('salva como pago com pagoEm de hoje quando "Já foi pago" é ligado', async () => {
    const envio: { corpo?: Record<string, unknown> } = {};
    lembrarPadroesDeTeste();
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        return resposta(lancamento({ pagoEm: dataHojeApi() }), 201);
      }
      return resposta([]);
    });
    renderRapido();

    await screen.findByText('Novo lançamento');
    digitarDescricao('Almoço');
    digitarValor('42,90');
    fireEvent.press(screen.getByLabelText('Já foi pago'));
    expect(screen.getByText(`Pago em ${formatarDataApi(dataHojeApi())}`)).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Salvar lançamento'));
    await waitFor(() => expect(envio.corpo).toBeTruthy());
    expect(envio.corpo?.pagoEm).toBe(dataHojeApi());
    await screen.findByText('Lançamento criado.');
  });

  it('reusa a chave na retentativa do mesmo payload e renova depois do sucesso', async () => {
    const chaves: (string | undefined)[] = [];
    let falhar = true;
    lembrarPadroesDeTeste();
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        chaves.push((options.headers as Record<string, string>)['Idempotency-Key']);
        if (falhar) {
          falhar = false;
          return resposta({ message: 'Falha temporária.' }, 500);
        }
        return resposta(lancamento(), 201);
      }
      return resposta([]);
    });
    renderRapido();

    await screen.findByText('Novo lançamento');
    digitarDescricao('Almoço');
    digitarValor('42,90');
    fireEvent.press(screen.getByLabelText('Salvar lançamento'));
    await screen.findByText(
      'Não foi possível concluir a ação agora. Tente novamente em alguns instantes.');

    fireEvent.press(screen.getByLabelText('Salvar lançamento'));
    await screen.findByText('Lançamento criado.');
    expect(chaves).toHaveLength(2);
    expect(chaves[1]).toBe(chaves[0]);

    // Mesmo payload depois do sucesso: a chave anterior não pode reaparecer (evita 201 "fantasma").
    digitarDescricao('Almoço');
    digitarValor('42,90');
    fireEvent.press(screen.getByLabelText('Salvar lançamento'));
    await waitFor(() => expect(chaves).toHaveLength(3));
    expect(chaves[2]).not.toBe(chaves[0]);
  });

  it('mostra errors[] do 422 por campo e preserva o formulário', async () => {
    lembrarPadroesDeTeste();
    comEscrita(async (_url, options) => (options.method === 'POST'
      ? resposta({
        code: 'DADOS_INVALIDOS', message: 'Confira os dados.',
        errors: [{ campo: 'descricao', mensagem: 'A descrição já está em uso.' }],
      }, 422)
      : resposta([])));
    renderRapido();

    await screen.findByText('Novo lançamento');
    digitarDescricao('Almoço');
    digitarValor('42,90');
    fireEvent.press(screen.getByLabelText('Salvar lançamento'));

    await screen.findByText('A descrição já está em uso.');
    expect(screen.getByText('Confira os dados informados e tente novamente.')).toBeTruthy();
    expect(screen.getByLabelText('Descrição').props.value).toBe('Almoço');
  });

  it('renova a chave no 422 CHAVE_IDEMPOTENCIA_REUTILIZADA e mantém o formulário', async () => {
    const chaves: (string | undefined)[] = [];
    let falhar = true;
    lembrarPadroesDeTeste();
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') {
        chaves.push((options.headers as Record<string, string>)['Idempotency-Key']);
        if (falhar) {
          falhar = false;
          return resposta({
            code: 'CHAVE_IDEMPOTENCIA_REUTILIZADA', message: 'Conteúdo diferente.',
          }, 422);
        }
        return resposta(lancamento(), 201);
      }
      return resposta([]);
    });
    renderRapido();

    await screen.findByText('Novo lançamento');
    digitarDescricao('Almoço');
    digitarValor('42,90');
    fireEvent.press(screen.getByLabelText('Salvar lançamento'));

    await screen.findByText(
      'Esta ação já foi enviada com outros dados. Recarregue a lista e tente novamente.');
    expect(screen.getByLabelText('Descrição').props.value).toBe('Almoço');

    fireEvent.press(screen.getByLabelText('Salvar lançamento'));
    await screen.findByText('Lançamento criado.');
    expect(chaves).toHaveLength(2);
    expect(chaves[1]).not.toBe(chaves[0]);
  });

  it('exibe 409, 404 e 413 pela Problem Details sem apagar o que foi digitado', async () => {
    let falha = { status: 409, mensagem: 'A conta foi arquivada por outra pessoa.' };
    lembrarPadroesDeTeste();
    comEscrita(async (_url, options) => (options.method === 'POST'
      ? resposta({ message: falha.mensagem }, falha.status)
      : resposta([])));
    renderRapido();

    await screen.findByText('Novo lançamento');
    digitarDescricao('Almoço');
    digitarValor('42,90');

    fireEvent.press(screen.getByLabelText('Salvar lançamento'));
    await screen.findByText('A conta foi arquivada por outra pessoa.');

    falha = { status: 404, mensagem: 'Categoria não encontrada.' };
    fireEvent.press(screen.getByLabelText('Salvar lançamento'));
    await screen.findByText('Registro não encontrado. Atualize a lista.');

    falha = { status: 413, mensagem: 'O envio é grande demais.' };
    fireEvent.press(screen.getByLabelText('Salvar lançamento'));
    await screen.findByText('O envio é grande demais.');

    expect(screen.getByLabelText('Descrição').props.value).toBe('Almoço');
    expect(screen.getByLabelText('Valor do lançamento').props.value).toBe('R$ 42,90');
  });

  it('respeita o Retry-After do 429 e bloqueia um novo envio enquanto durar', async () => {
    lembrarPadroesDeTeste();
    comEscrita(async (_url, options) => (options.method === 'POST'
      ? resposta({ message: 'Muitas tentativas. Tente mais tarde.' }, 429, {
        get: (nome: string) => (nome === 'Retry-After' ? '2' : null),
      })
      : resposta([])));
    renderRapido();

    await screen.findByText('Novo lançamento');
    digitarDescricao('Almoço');
    digitarValor('42,90');
    fireEvent.press(screen.getByLabelText('Salvar lançamento'));

    await screen.findByText('Muitas tentativas. Tente mais tarde.');
    expect(screen.getByText('Aguarde 2 segundos antes de tentar novamente.')).toBeTruthy();
    expect(screen.getByLabelText('Salvar lançamento').props.accessibilityState)
      .toMatchObject({ disabled: true });
  });

  it('401 na carga encerra a sessão e não mostra o formulário', async () => {
    comModulos(async () => resposta({ code: 'NAO_AUTENTICADO' }, 401));
    renderRapido();

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByText('Novo lançamento')).toBeNull();
  });

  it('401 na escrita limpa formulário, chave e conta/categoria lembradas', async () => {
    lembrarPadroesDeTeste();
    comEscrita(async (_url, options) => (options.method === 'POST'
      ? resposta({ code: 'NAO_AUTENTICADO' }, 401)
      : resposta([])));
    const primeira = renderRapido();

    await screen.findByText('Novo lançamento');
    digitarDescricao('Almoço');
    digitarValor('42,90');
    fireEvent.press(screen.getByLabelText('Salvar lançamento'));
    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    primeira.unmount();

    // Com a memória limpa e duas contas ativas, nada é reaplicado na próxima abertura.
    renderRapido();
    await screen.findByText('Novo lançamento');
    expect(screen.getByLabelText('Conta Conta corrente').props.accessibilityState)
      .toMatchObject({ selected: false });
    expect(screen.getByLabelText('Categoria Alimentação › Restaurante').props.accessibilityState)
      .toMatchObject({ selected: false });
  });

  it('não grava nada em AsyncStorage/SecureStore (carga, criação e 401)', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    jest.mocked(SecureStore.setItemAsync).mockClear();
    try {
      lembrarPadroesDeTeste();
      let falhar401 = false;
      comEscrita(async (_url, options) => {
        if (options.method === 'POST') {
          if (falhar401) return resposta({ code: 'NAO_AUTENTICADO' }, 401);
          return resposta(lancamento(), 201);
        }
        return resposta([]);
      });
      renderRapido();

      await screen.findByText('Novo lançamento');
      digitarDescricao('Almoço');
      digitarValor('42,90');
      fireEvent.press(screen.getByLabelText('Salvar lançamento'));
      await screen.findByText('Lançamento criado.');

      falhar401 = true;
      digitarDescricao('Jantar');
      digitarValor('10,00');
      fireEvent.press(screen.getByLabelText('Salvar lançamento'));
      await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));

      expect(setItem).not.toHaveBeenCalled();
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    } finally {
      setItem.mockRestore();
    }
  });
});

describe('LancamentoRapidoScreen — pós-salvamento e navegação', () => {
  it('mostra "Ver lançamentos", limpa o formulário mantendo conta/categoria e refoca a descrição', async () => {
    lembrarPadroesDeTeste();
    comEscrita(async (_url, options) => (options.method === 'POST'
      ? resposta(lancamento(), 201)
      : resposta([])));
    const revisaoAntes = revisaoDasFinancas();
    renderRapido();

    await screen.findByText('Novo lançamento');
    digitarDescricao('Almoço');
    digitarValor('42,90');
    const campoAntes = screen.getByLabelText('Descrição');
    fireEvent.press(screen.getByLabelText('Salvar lançamento'));

    await screen.findByText('Lançamento criado.');
    // O post salva marcou a revisão que lista/resumo usam no foco (sem chamada manual no teste).
    expect(revisaoDasFinancas()).toBe(revisaoAntes + 1);
    expect(screen.getByLabelText('Ver lançamentos')).toBeTruthy();
    expect(screen.getByLabelText('Descrição').props.value).toBe('');
    expect(screen.getByLabelText('Valor do lançamento').props.value).toBe('');
    expect(screen.getByLabelText('Data do lançamento').props.value)
      .toBe(formatarDataApi(dataHojeApi()));
    expect(screen.getByLabelText('Tipo Despesa').props.accessibilityState)
      .toMatchObject({ selected: true });
    expect(screen.getByLabelText('Já foi pago').props.accessibilityState)
      .toMatchObject({ checked: false });
    expect(screen.getByLabelText('Conta Conta corrente').props.accessibilityState)
      .toMatchObject({ selected: true });
    expect(screen.getByLabelText('Categoria Alimentação › Restaurante').props.accessibilityState)
      .toMatchObject({ selected: true });

    // O refoco acontece no render seguinte ao envio: o campo é remontado com `autoFocus`, já editável.
    const campoDepois = screen.getByLabelText('Descrição');
    expect(campoDepois).not.toBe(campoAntes);
    expect(campoDepois.props.autoFocus).toBe(true);
    expect(campoDepois.props.editable).toBe(true);

    fireEvent.press(screen.getByLabelText('Ver lançamentos'));
    expect(mockRouter.push).toHaveBeenCalledWith('/financas/lancamentos');
  });

  it('"Usar formulário completo" abre a aba Lançamentos sem parâmetros e sem POST', async () => {
    let posts = 0;
    comEscrita(async (_url, options) => {
      if (options.method === 'POST') posts += 1;
      return resposta([]);
    });
    renderRapido();

    await screen.findByText('Novo lançamento');
    digitarDescricao('Almoço');
    fireEvent.press(screen.getByLabelText('Usar formulário completo'));

    expect(mockRouter.push).toHaveBeenCalledWith('/financas/lancamentos');
    expect(mockRouter.push.mock.calls[0]).toHaveLength(1);
    expect(posts).toBe(0);
    // Só a intenção de UI foi registrada (e uma vez); nada do rascunho saiu da tela.
    expect(consumirSolicitacaoFormularioCompleto(1)).toBe(true);
    expect(consumirSolicitacaoFormularioCompleto(1)).toBe(false);
  });
});

describe('LancamentoRapidoScreen — sessão', () => {
  it('logout/expiração limpam a memória e o pedido de formulário do rápido', async () => {
    iniciarMemoriaLancamentoRapido(1);
    lembrarPadroesLancamentoRapido(12, 'DESPESA', 34);
    solicitarFormularioCompleto(1);
    renderSonda();
    await screen.findByText('com sessão');

    fireEvent.press(screen.getByLabelText('Expirar sessão'));
    await screen.findByText('sem sessão');
    expect(contaPadraoLancamentoRapido([corrente, carteira])).toBeNull();
    expect(categoriaPadraoLancamentoRapido([alimentacao, restaurante], 'DESPESA')).toBeNull();
    expect(consumirSolicitacaoFormularioCompleto(1)).toBe(false);

    iniciarMemoriaLancamentoRapido(1);
    lembrarPadroesLancamentoRapido(13, 'RECEITA', 36);
    solicitarFormularioCompleto(1);
    fireEvent.press(screen.getByLabelText('Limpar sessão'));
    expect(contaPadraoLancamentoRapido([corrente, carteira])).toBeNull();
    expect(categoriaPadraoLancamentoRapido([salario], 'RECEITA')).toBeNull();
    expect(consumirSolicitacaoFormularioCompleto(1)).toBe(false);
  });
});
