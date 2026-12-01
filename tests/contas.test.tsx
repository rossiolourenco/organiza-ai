import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ContasScreen from '../src/features/financas/ContasScreen';
import { AuthProvider } from '../src/state/AuthProvider';
import { ModuloProvider } from '../src/state/ModuloProvider';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { sessionStorage } from '../src/services/sessionStorage';
import { ContaFinanceira } from '../src/types/financas';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true,
  }),
  usePathname: () => '/financas/contas',
}));

jest.mock('../src/services/sessionStorage', () => ({
  sessionStorage: { read: jest.fn(async () => null), write: jest.fn(async () => undefined) },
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

function conta(campos: Partial<ContaFinanceira> = {}): ContaFinanceira {
  return {
    id: 1,
    nome: 'Conta corrente',
    tipo: 'CORRENTE',
    saldoInicialCentavos: 123456,
    dataSaldoInicial: '2026-11-01',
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

/** Responde `/api/modulos` como ligado e delega as chamadas de contas ao teste. */
function comModulos(handler: (url: string, options: RequestInit) => Promise<unknown>) {
  fetchMock.mockImplementation((url: string, options: RequestInit) => {
    if (String(url).endsWith('/api/modulos')) {
      return Promise.resolve(resposta({ tarefas: true, financas: true }));
    }
    return handler(String(url), options);
  });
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

function abrirNovaConta() {
  fireEvent.press(screen.getByLabelText('Nova'));
}

function digitarSaldo(digitos: string) {
  for (const digito of digitos) {
    const campo = screen.getByLabelText('Saldo inicial');
    fireEvent.changeText(campo, `${campo.props.value}${digito}`);
  }
}

function preencherConta(nome = 'Conta nova', saldo = '5000') {
  fireEvent.changeText(screen.getByLabelText('Nome da conta'), nome);
  digitarSaldo(saldo);
}

describe('ContasScreen — lista', () => {
  it('separa ativas e arquivadas e formata valor, data e tipo em pt-BR', async () => {
    comModulos(async () => resposta([
      conta(),
      conta({
        id: 2, nome: 'Conta antiga', tipo: 'POUPANCA', saldoInicialCentavos: -5000,
        dataSaldoInicial: '2025-12-31', arquivada: true, arquivadoEm: '2026-01-10T10:00:00Z',
      }),
    ]));
    renderContas();

    await screen.findByText('Conta corrente');
    expect(screen.getByText('Ativas')).toBeTruthy();
    expect(screen.getByText('Arquivadas')).toBeTruthy();
    expect(screen.getByText('R$ 1.234,56')).toBeTruthy();
    expect(screen.getByText('-R$ 50,00')).toBeTruthy();
    expect(screen.getByText('Conta corrente · 01/11/2026')).toBeTruthy();
    expect(screen.getByText('Poupança · 31/12/2025')).toBeTruthy();
    expect(screen.getByLabelText('Editar conta Conta corrente')).toBeTruthy();
    expect(screen.queryByLabelText('Editar conta Conta antiga')).toBeNull();
    expect(screen.getByLabelText('Arquivar conta Conta corrente')).toBeTruthy();
    expect(screen.getByLabelText('Desarquivar conta Conta antiga')).toBeTruthy();
  });

  it('mostra carregando enquanto a lista não chega', async () => {
    let liberar!: (valor: unknown) => void;
    const pendente = new Promise(resolve => { liberar = resolve; });
    comModulos(() => pendente);
    renderContas();

    await screen.findByText(/Carregando contas/);
    await act(async () => { liberar(resposta([conta()])); });
    await screen.findByText('Conta corrente');
    expect(screen.queryByText(/Carregando contas/)).toBeNull();
  });

  it('mostra o vazio com ação de criar', async () => {
    comModulos(async () => resposta([]));
    renderContas();

    await screen.findByText('Sua primeira conta começa aqui');
    fireEvent.press(screen.getByLabelText('Criar conta'));
    await screen.findByText('Nova conta');
    expect(screen.getByLabelText('Nome da conta')).toBeTruthy();
  });

  it('mostra erro de carga e recarrega ao tocar em Tentar novamente', async () => {
    let chamadas = 0;
    comModulos(async () => {
      chamadas += 1;
      if (chamadas === 1) throw new Error('network');
      return resposta([conta()]);
    });
    renderContas();

    await screen.findByText('Sem conexão com o servidor. Confira o endereço e a rede.');
    fireEvent.press(screen.getByLabelText('Tentar novamente'));
    await screen.findByText('Conta corrente');
    expect(chamadas).toBe(2);
  });
});

describe('ContasScreen — criação', () => {
  it('valida localmente antes de chamar a API', async () => {
    let posts = 0;
    comModulos(async (_url, options) => {
      if (options.method === 'POST') posts += 1;
      return resposta([]);
    });
    renderContas();

    await screen.findByText('Sua primeira conta começa aqui');
    abrirNovaConta();
    fireEvent.press(screen.getByLabelText('Criar conta'));

    await screen.findByText('Confira os campos destacados.');
    expect(screen.getByText('Informe o nome da conta.')).toBeTruthy();
    expect(screen.getByText('Informe o saldo inicial.')).toBeTruthy();
    expect(posts).toBe(0);
  });

  it('cria com sinal negativo, Idempotency-Key e bloqueia envio duplo', async () => {
    let tentativas = 0;
    const envio: { corpo?: Record<string, unknown>; cabecalhos?: Record<string, string> } = {};
    let liberarPost!: (valor: unknown) => void;

    comModulos(async (url, options) => {
      if (options.method === 'POST') {
        tentativas += 1;
        envio.corpo = JSON.parse(String(options.body)) as Record<string, unknown>;
        envio.cabecalhos = options.headers as Record<string, string>;
        return new Promise(resolve => { liberarPost = resolve; });
      }
      return resposta([]);
    });
    renderContas();

    await screen.findByText('Sua primeira conta começa aqui');
    abrirNovaConta();
    preencherConta('Conta negativa', '5000');
    fireEvent.press(screen.getByLabelText('Saldo inicial negativo'));
    expect(screen.getByText('Saldo informado: -R$ 50,00')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Criar conta'));
    await waitFor(() => expect(tentativas).toBe(1));

    expect(envio.corpo).toMatchObject({
      nome: 'Conta negativa',
      tipo: 'CORRENTE',
      saldoInicialCentavos: -5000,
      cor: null,
      icone: null,
    });
    expect(envio.corpo?.dataSaldoInicial).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(envio.corpo).not.toHaveProperty('moeda');
    expect(envio.cabecalhos?.['Idempotency-Key']).toMatch(/.+/);

    const botao = screen.getByLabelText('Criar conta');
    expect(botao.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    fireEvent.press(botao);
    expect(tentativas).toBe(1);

    await act(async () => { liberarPost(resposta(conta({ saldoInicialCentavos: -5000 }), 201)); });
    await screen.findByText('Conta criada.');
    expect(screen.queryByLabelText('Nome da conta')).toBeNull();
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
    renderContas();

    await screen.findByText('Sua primeira conta começa aqui');
    abrirNovaConta();
    preencherConta('Conta nova', '5000');

    fireEvent.press(screen.getByLabelText('Criar conta'));
    await waitFor(() => expect(chaves).toHaveLength(1));
    await screen.findByText('Não foi possível concluir a ação agora. Tente novamente em alguns instantes.');

    fireEvent.press(screen.getByLabelText('Criar conta'));
    await waitFor(() => expect(chaves).toHaveLength(2));
    expect(chaves[1]).toBe(chaves[0]);

    fireEvent.changeText(screen.getByLabelText('Nome da conta'), 'Conta renomeada');
    fireEvent.press(screen.getByLabelText('Criar conta'));
    await waitFor(() => expect(chaves).toHaveLength(3));
    expect(chaves[2]).not.toBe(chaves[0]);
  });

  it('renova a chave quando o servidor responde chave de idempotência reutilizada', async () => {
    const chaves: string[] = [];
    comModulos(async (_url, options) => {
      if (options.method === 'POST') {
        chaves.push((options.headers as Record<string, string>)['Idempotency-Key']);
        return resposta({ code: 'CHAVE_IDEMPOTENCIA_REUTILIZADA' }, 422);
      }
      return resposta([]);
    });
    renderContas();

    await screen.findByText('Sua primeira conta começa aqui');
    abrirNovaConta();
    preencherConta();
    fireEvent.press(screen.getByLabelText('Criar conta'));
    await waitFor(() => expect(chaves).toHaveLength(1));
    await screen.findByText('Esta ação já foi enviada com outros dados. Recarregue a página e tente novamente.');

    fireEvent.press(screen.getByLabelText('Criar conta'));
    await waitFor(() => expect(chaves).toHaveLength(2));
    expect(chaves[1]).not.toBe(chaves[0]);
  });

  it('mostra errors[] por campo e preserva o formulário no POST inválido', async () => {
    comModulos(async (_url, options) => {
      if (options.method === 'POST') {
        return resposta({
          code: 'DADOS_INVALIDOS',
          message: 'Confira os campos.',
          errors: [
            { campo: 'nome', mensagem: 'Nome inválido no servidor.' },
            { campo: 'saldoInicialCentavos', mensagem: 'Saldo inválido no servidor.' },
          ],
        }, 400);
      }
      return resposta([]);
    });
    renderContas();

    await screen.findByText('Sua primeira conta começa aqui');
    abrirNovaConta();
    preencherConta();
    fireEvent.press(screen.getByLabelText('Criar conta'));

    await screen.findByText('Confira os dados informados e tente novamente.');
    expect(screen.getByText('Nome inválido no servidor.')).toBeTruthy();
    expect(screen.getByText('Saldo inválido no servidor.')).toBeTruthy();
    expect(screen.getByLabelText('Nome da conta')).toBeTruthy();

    // Erros do servidor somem quando o usuário edita o formulário (mesma regra do web).
    fireEvent.changeText(screen.getByLabelText('Nome da conta'), 'Nome corrigido');
    expect(screen.queryByText('Nome inválido no servidor.')).toBeNull();
    expect(screen.queryByText('Saldo inválido no servidor.')).toBeNull();
  });

  it('renova a Idempotency-Key depois de um envio bem-sucedido', async () => {
    const chaves: string[] = [];
    comModulos(async (url, options) => {
      if (options.method === 'POST') {
        chaves.push((options.headers as Record<string, string>)['Idempotency-Key']);
        return resposta(conta(), 201);
      }
      return resposta([]);
    });
    renderContas();

    await screen.findByText('Sua primeira conta começa aqui');
    abrirNovaConta();
    preencherConta('Primeira', '5000');
    fireEvent.press(screen.getByLabelText('Criar conta'));
    await waitFor(() => expect(chaves).toHaveLength(1));
    await screen.findByText('Conta criada.');
    await screen.findByText('Sua primeira conta começa aqui');

    abrirNovaConta();
    preencherConta('Primeira', '5000');
    fireEvent.press(screen.getByLabelText('Criar conta'));
    await waitFor(() => expect(chaves).toHaveLength(2));
    expect(chaves[1]).not.toBe(chaves[0]);
  });

  it('401 encerra o formulário e delega ao fluxo de sessão existente', async () => {
    comModulos(async (_url, options) => {
      if (options.method === 'POST') return resposta({ code: 'NAO_AUTENTICADO' }, 401);
      return resposta([]);
    });
    renderContas();

    await screen.findByText('Sua primeira conta começa aqui');
    abrirNovaConta();
    preencherConta();
    fireEvent.press(screen.getByLabelText('Criar conta'));

    await waitFor(() => expect(sessionStorage.write).toHaveBeenCalledWith(null));
    expect(screen.queryByLabelText('Nome da conta')).toBeNull();
  });
});

describe('ContasScreen — edição concorrente', () => {
  it('envia a versao lida e, em 409, recarrega e encerra a edição', async () => {
    let corpoEnviado: Record<string, unknown> | null = null;
    let versaoEnviada: number | null = null;
    let listas = 0;
    comModulos(async (_url, options) => {
      if (options.method === 'PUT') {
        corpoEnviado = JSON.parse(String(options.body)) as Record<string, unknown>;
        versaoEnviada = corpoEnviado.versao as number;
        return resposta({
          code: 'CONFLITO_CONCORRENCIA',
          message: 'A conta foi alterada por outra sessão. Recarregue e tente novamente.',
        }, 409);
      }
      listas += 1;
      return resposta([conta()]);
    });
    renderContas();

    await screen.findByText('Conta corrente');
    fireEvent.press(screen.getByLabelText('Editar conta Conta corrente'));
    await screen.findByText('Editar conta');
    fireEvent.changeText(screen.getByLabelText('Nome da conta'), 'Conta nova');
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await screen.findByText('A conta foi alterada por outra sessão. Recarregue e tente novamente.');
    expect(versaoEnviada).toBe(3);
    // Cor/ícone atuais são preservados na substituição completa (não são apagados em silêncio).
    expect(corpoEnviado).toMatchObject({
      nome: 'Conta nova', tipo: 'CORRENTE', cor: '#2F6FED', icone: 'bank', versao: 3,
    });
    expect(corpoEnviado).not.toHaveProperty('moeda');
    expect(screen.queryByLabelText('Nome da conta')).toBeNull();
    await waitFor(() => expect(listas).toBeGreaterThanOrEqual(2));
  });

  it('404 na edição recarrega a lista e encerra a edição', async () => {
    comModulos(async (_url, options) => {
      if (options.method === 'PUT') {
        return resposta({ code: 'NAO_ENCONTRADO', message: 'Conta não encontrada.' }, 404);
      }
      return resposta([conta()]);
    });
    renderContas();

    await screen.findByText('Conta corrente');
    fireEvent.press(screen.getByLabelText('Editar conta Conta corrente'));
    await screen.findByText('Editar conta');
    fireEvent.changeText(screen.getByLabelText('Nome da conta'), 'Conta nova');
    fireEvent.press(screen.getByLabelText('Salvar alterações'));

    await screen.findByText('Registro não encontrado. Atualize a lista.');
    expect(screen.queryByLabelText('Nome da conta')).toBeNull();
  });
});

describe('ContasScreen — rate limit', () => {
  it('mostra a mensagem do servidor e respeita o Retry-After sem contagem inventada', async () => {
    jest.useFakeTimers();
    try {
      comModulos(async (_url, options) => {
        if (options.method === 'POST') {
          return resposta({ code: 'MUITAS_REQUISICOES', message: 'Muitas requisições. Aguarde e tente novamente.' },
            429, { get: (nome: string) => (nome === 'Retry-After' ? '42' : null) });
        }
        return resposta([]);
      });
      renderContas();

      await screen.findByText('Sua primeira conta começa aqui');
      abrirNovaConta();
      preencherConta();
      fireEvent.press(screen.getByLabelText('Criar conta'));

      await screen.findByText('Muitas requisições. Aguarde e tente novamente.');
      expect(screen.getByText('Aguarde 42 segundos antes de tentar novamente.')).toBeTruthy();
      expect(screen.getByLabelText('Criar conta').props.accessibilityState).toMatchObject({ disabled: true });

      act(() => { jest.advanceTimersByTime(42000); });
      await waitFor(() => expect(screen.getByLabelText('Criar conta').props.accessibilityState)
        .toMatchObject({ disabled: false }));
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('ContasScreen — arquivar e excluir', () => {
  it('arquiva, desarquiva e exclui somente após confirmação', async () => {
    let arquivada = false;
    let excluida = false;
    comModulos(async (url, options) => {
      if (url.endsWith('/arquivar')) {
        arquivada = true;
        return resposta(conta({ arquivada: true }));
      }
      if (url.endsWith('/desarquivar')) {
        arquivada = false;
        return resposta(conta({ arquivada: false }));
      }
      if (options.method === 'DELETE') {
        excluida = true;
        return { ok: true, status: 204 };
      }
      return resposta(excluida ? [] : [conta({ arquivada })]);
    });
    renderContas();

    await screen.findByText('Conta corrente');
    fireEvent.press(screen.getByLabelText('Arquivar conta Conta corrente'));
    await screen.findByText('Conta arquivada.');
    await screen.findByLabelText('Desarquivar conta Conta corrente');

    fireEvent.press(screen.getByLabelText('Desarquivar conta Conta corrente'));
    await screen.findByText('Conta desarquivada.');
    await screen.findByLabelText('Editar conta Conta corrente');

    fireEvent.press(screen.getByLabelText('Excluir conta Conta corrente'));
    await screen.findByText('Excluir conta?');
    expect(excluida).toBe(false);
    fireEvent.press(screen.getByLabelText('Excluir conta'));

    await screen.findByText('Conta excluída.');
    await screen.findByText('Sua primeira conta começa aqui');
    expect(excluida).toBe(true);
  });
});
