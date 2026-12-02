import { ApiError } from '../src/services/api';
import {
  arquivar, atualizarConta, criarConta, desarquivar, excluirConta, lerContas, listarContas,
} from '../src/services/financas';
import { ContaFinanceira, ContaFinanceiraCriacao } from '../src/types/financas';

const SERVER = 'https://api.example.org';
const TOKEN = 'secret-token';

const conta: ContaFinanceira = {
  id: 42,
  nome: 'Conta corrente',
  tipo: 'CORRENTE',
  saldoInicialCentavos: -5000,
  dataSaldoInicial: '2026-11-01',
  moeda: 'BRL',
  cor: '#2F6FED',
  icone: 'bank',
  arquivada: false,
  arquivadoEm: null,
  versao: 3,
  criadoEm: '2026-11-29T15:04:05.123456Z',
  atualizadoEm: '2026-11-29T15:04:05.123456Z',
};

const dados: ContaFinanceiraCriacao = {
  nome: 'Conta corrente',
  tipo: 'CORRENTE',
  saldoInicialCentavos: -5000,
  dataSaldoInicial: '2026-11-01',
  cor: '#2F6FED',
  icone: 'bank',
};

const fetchMock = jest.fn();
beforeEach(() => {
  global.fetch = fetchMock;
  fetchMock.mockReset();
});

function resposta(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body };
}

describe('listarContas', () => {
  it('usa GET com incluirArquivadas e Bearer, sem usuarioId', async () => {
    fetchMock.mockResolvedValue(resposta([conta]));
    await expect(listarContas(SERVER, TOKEN, true)).resolves.toEqual([conta]);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/contas?incluirArquivadas=true');
    expect(url).not.toContain('usuarioId');
    expect(options).toMatchObject({
      headers: expect.objectContaining({ Authorization: `Bearer ${TOKEN}` }),
    });
  });

  it('omite arquivadas por padrão (incluirArquivadas=false)', async () => {
    fetchMock.mockResolvedValue(resposta([]));
    await listarContas(SERVER, TOKEN);
    expect(fetchMock.mock.calls[0][0])
      .toBe('https://api.example.org/api/financas/contas?incluirArquivadas=false');
  });

  it('recusa corpo fora do contrato em vez de deixar a tela quebrar', async () => {
    fetchMock.mockResolvedValue(resposta({ contas: [] }));
    await expect(listarContas(SERVER, TOKEN)).rejects.toThrow('Resposta inesperada do servidor.');
    expect(() => lerContas(null)).toThrow('Resposta inesperada do servidor.');
  });

  it('valida cada item lido da API (id, tipo, nome, centavos e data)', () => {
    expect(lerContas([conta])).toEqual([conta]);
    expect(lerContas([{ ...conta, arquivada: true, arquivadoEm: '2026-01-10T10:00:00Z' }]))
      .toHaveLength(1);
    const invalidos: unknown[] = [
      null,
      'conta',
      [],
      { ...conta, id: 0 },
      { ...conta, id: -1 },
      { ...conta, id: 1.5 },
      { ...conta, id: '42' },
      { ...conta, tipo: 'BANCO' },
      { ...conta, tipo: 'toString' },
      { ...conta, nome: 42 },
      { ...conta, nome: '' },
      { ...conta, nome: 'Conta\u202Ecorrente' },
      { ...conta, nome: 'x'.repeat(81) },
      { ...conta, saldoInicialCentavos: 12.5 },
      { ...conta, saldoInicialCentavos: '1234' },
      { ...conta, saldoInicialCentavos: Number.MAX_SAFE_INTEGER + 1 },
      { ...conta, dataSaldoInicial: '2026-02-30' },
      { ...conta, dataSaldoInicial: '01/11/2026' },
      { ...conta, moeda: null },
      { ...conta, moeda: 'brl' },
      { ...conta, moeda: 'BRLX' },
      { ...conta, moeda: '' },
      { ...conta, cor: 123 },
      { ...conta, icone: 123 },
      { ...conta, arquivada: 'false' },
      { ...conta, versao: '3' },
      { ...conta, arquivadoEm: '2026-01-10' },
      { ...conta, criadoEm: 'ontem' },
      { ...conta, atualizadoEm: 123 },
    ];
    for (const invalido of invalidos) {
      expect(() => lerContas([conta, invalido])).toThrow('Resposta inesperada do servidor.');
    }
  });

  it('propaga 409 com o código do Problem Details e 429 com Retry-After', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({
        message: 'A conta foi alterada por outra sessão. Recarregue e tente novamente.',
        code: 'CONFLITO_CONCORRENCIA',
      }),
    });
    const conflito = await listarContas(SERVER, TOKEN).catch(erro => erro) as ApiError;
    expect(conflito).toBeInstanceOf(ApiError);
    expect(conflito.status).toBe(409);
    expect(conflito.code).toBe('CONFLITO_CONCORRENCIA');
    expect(conflito.message).toContain('Recarregue');

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: { get: (nome: string) => (nome === 'Retry-After' ? '42' : null) },
      json: async () => ({
        message: 'Muitas requisições. Aguarde e tente novamente.',
        code: 'MUITAS_REQUISICOES',
      }),
    });
    const limite = await listarContas(SERVER, TOKEN).catch(erro => erro) as ApiError;
    expect(limite.retryAfterSegundos).toBe(42);
    expect(limite.code).toBe('MUITAS_REQUISICOES');
    expect(limite.message).toBe('Muitas requisições. Aguarde e tente novamente.');
  });

  it('ignora Retry-After inválido e fora da faixa', async () => {
    for (const valor of ['0', '-1', '3.5', 'abc', '99999']) {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: { get: () => valor },
        json: async () => ({ message: 'Muitas requisições.' }),
      });
      const erro = await listarContas(SERVER, TOKEN).catch(e => e) as ApiError;
      expect(erro.retryAfterSegundos).toBeNull();
    }
  });
});

describe('criarConta', () => {
  it('envia POST com Idempotency-Key e o corpo do contrato (sem moeda)', async () => {
    fetchMock.mockResolvedValue(resposta(conta, 201));
    await expect(criarConta(SERVER, TOKEN, dados, 'chave-1')).resolves.toEqual(conta);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/contas');
    expect(options).toMatchObject({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: `Bearer ${TOKEN}`, 'Idempotency-Key': 'chave-1' }),
      body: JSON.stringify(dados),
    });
    expect(JSON.parse(options.body)).not.toHaveProperty('moeda');
    expect(JSON.parse(options.body).saldoInicialCentavos).toBe(-5000);
  });

  it('recusa chave vazia antes de chamar a API', () => {
    expect(() => criarConta(SERVER, TOKEN, dados, '  ')).toThrow('Chave de idempotência ausente.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('propaga 422 CHAVE_IDEMPOTENCIA_REUTILIZADA', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({ code: 'CHAVE_IDEMPOTENCIA_REUTILIZADA', message: 'Conteúdo diferente.' }),
    });
    const erro = await criarConta(SERVER, TOKEN, dados, 'chave-1').catch(e => e) as ApiError;
    expect(erro.status).toBe(422);
    expect(erro.code).toBe('CHAVE_IDEMPOTENCIA_REUTILIZADA');
  });
});

describe('atualizarConta', () => {
  it('envia PUT de substituição completa com a versao lida', async () => {
    fetchMock.mockResolvedValue(resposta({ ...conta, versao: 4 }));
    await atualizarConta(SERVER, TOKEN, 42, { ...dados, cor: null, icone: null, versao: 3 });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/contas/42');
    expect(options.method).toBe('PUT');
    expect(options.headers).not.toHaveProperty('Idempotency-Key');
    expect(JSON.parse(options.body)).toEqual({ ...dados, cor: null, icone: null, versao: 3 });
  });

  it('propaga 409 CONTA_ARQUIVADA e 404', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 409, json: async () => ({ code: 'CONTA_ARQUIVADA', message: 'Conta arquivada.' }),
    });
    const arquivada = await atualizarConta(SERVER, TOKEN, 42, { ...dados, versao: 3 }).catch(e => e) as ApiError;
    expect(arquivada.status).toBe(409);
    expect(arquivada.code).toBe('CONTA_ARQUIVADA');

    fetchMock.mockResolvedValueOnce({
      ok: false, status: 404, json: async () => ({ code: 'NAO_ENCONTRADO', message: 'Conta não encontrada.' }),
    });
    const inexistente = await atualizarConta(SERVER, TOKEN, 42, { ...dados, versao: 3 }).catch(e => e) as ApiError;
    expect(inexistente.status).toBe(404);
  });
});

describe('arquivar/desarquivar/excluir', () => {
  it('usa POST nos sub-recursos e não manda corpo', async () => {
    fetchMock.mockResolvedValue(resposta({ ...conta, arquivada: true }));
    await arquivar(SERVER, TOKEN, 42);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.example.org/api/financas/contas/42/arquivar');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST' });
    expect(fetchMock.mock.calls[0][1].body).toBeUndefined();
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key');

    await desarquivar(SERVER, TOKEN, 42);
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.example.org/api/financas/contas/42/desarquivar');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST' });
    expect(fetchMock.mock.calls[1][1].headers).not.toHaveProperty('Idempotency-Key');
  });

  it('exclui com DELETE e aceita 204', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 204 });
    await expect(excluirConta(SERVER, TOKEN, 42)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.example.org/api/financas/contas/42');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'DELETE' });
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key');
  });
});

describe('guarda de id das escritas de conta', () => {
  it('recusa id fora do contrato antes de chamar a API', () => {
    const dadosAtualizacao = { ...dados, versao: 3 };
    for (const id of [0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => atualizarConta(SERVER, TOKEN, id, dadosAtualizacao))
        .toThrow('Identificador inválido.');
      expect(() => arquivar(SERVER, TOKEN, id)).toThrow('Identificador inválido.');
      expect(() => desarquivar(SERVER, TOKEN, id)).toThrow('Identificador inválido.');
      expect(() => excluirConta(SERVER, TOKEN, id)).toThrow('Identificador inválido.');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
