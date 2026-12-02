import { ApiError } from '../src/services/api';
import {
  atualizarAjuste, criarAjuste, excluirAjuste, lerLancamento,
} from '../src/services/financas';
import {
  AjusteSaldoAtualizacao, AjusteSaldoCriacao, LancamentoFinanceiro,
} from '../src/types/financas';

const SERVER = 'https://api.example.org';
const TOKEN = 'secret-token';

const ajuste: LancamentoFinanceiro = {
  id: 43,
  tipo: 'AJUSTE',
  descricao: 'Correção do saldo inicial',
  valorCentavos: 5000,
  moeda: 'BRL',
  data: '2026-12-05',
  pagoEm: '2026-12-05',
  contaId: 12,
  categoriaId: null,
  grupoTransferenciaId: null,
  direcaoTransferencia: null,
  direcaoAjuste: 'POSITIVO',
  observacao: null,
  versao: 0,
  criadoEm: '2026-11-30T12:00:00.123456Z',
  atualizadoEm: '2026-11-30T12:00:00.123456Z',
};

const dados: AjusteSaldoCriacao = {
  direcao: 'POSITIVO',
  descricao: 'Correção do saldo inicial',
  valorCentavos: 5000,
  data: '2026-12-05',
  pagoEm: '2026-12-05',
  contaId: 12,
  observacao: null,
};

const fetchMock = jest.fn();
beforeEach(() => {
  global.fetch = fetchMock;
  fetchMock.mockReset();
});

function resposta(
  body: unknown,
  status = 200,
  headers?: { get: (nome: string) => string | null },
) {
  return { ok: status < 400, status, headers, json: async () => body };
}

describe('criarAjuste', () => {
  it('envia POST em /financas/ajustes com Idempotency-Key e o corpo do contrato', async () => {
    fetchMock.mockResolvedValue(resposta(ajuste, 201));
    await expect(criarAjuste(SERVER, TOKEN, dados, 'chave-1')).resolves.toEqual(ajuste);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/ajustes');
    expect(options).toMatchObject({
      method: 'POST',
      headers: expect.objectContaining({
        Authorization: `Bearer ${TOKEN}`, 'Idempotency-Key': 'chave-1',
      }),
      body: JSON.stringify(dados),
    });
    const corpo = JSON.parse(options.body) as Record<string, unknown>;
    expect(corpo).toEqual(dados);
    for (const campo of ['moeda', 'categoriaId', 'tipo', 'versao', 'pago']) {
      expect(corpo).not.toHaveProperty(campo);
    }
  });

  it('não segue o Location do 201: a resposta é a única chamada', async () => {
    fetchMock.mockResolvedValue(resposta(ajuste, 201, {
      get: (nome: string) => (nome === 'Location' ? '/api/financas/ajustes/43' : null),
    }));
    await criarAjuste(SERVER, TOKEN, dados, 'chave-1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('recusa chave vazia e resposta fora do contrato antes de virar estado', async () => {
    expect(() => criarAjuste(SERVER, TOKEN, dados, '  '))
      .toThrow('Chave de idempotência ausente.');
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(resposta({ ...ajuste, direcaoAjuste: null }, 201));
    await expect(criarAjuste(SERVER, TOKEN, dados, 'chave-1'))
      .rejects.toThrow('Resposta inesperada do servidor.');

    fetchMock.mockResolvedValueOnce(resposta({ ...ajuste, categoriaId: 34 }, 201));
    await expect(criarAjuste(SERVER, TOKEN, dados, 'chave-1'))
      .rejects.toThrow('Resposta inesperada do servidor.');
  });

  it('propaga 409 CONTA_ARQUIVADA, 422 MOEDA/CHAVE e 429 com Retry-After', async () => {
    const casos: { status: number; code: string; retryAfter?: number }[] = [
      { status: 409, code: 'CONTA_ARQUIVADA' },
      { status: 422, code: 'MOEDA_INCOMPATIVEL' },
      { status: 422, code: 'CHAVE_IDEMPOTENCIA_REUTILIZADA' },
      { status: 429, code: 'MUITAS_REQUISICOES', retryAfter: 42 },
    ];
    for (const caso of casos) {
      fetchMock.mockResolvedValueOnce(resposta(
        { code: caso.code, message: 'Mensagem do servidor.' },
        caso.status,
        caso.retryAfter === undefined
          ? undefined
          : { get: (nome: string) => (nome === 'Retry-After' ? String(caso.retryAfter) : null) },
      ));
      const erro = await criarAjuste(SERVER, TOKEN, dados, 'chave-1')
        .catch(e => e) as ApiError;
      expect(erro.status).toBe(caso.status);
      expect(erro.code).toBe(caso.code);
      if (caso.retryAfter !== undefined) expect(erro.retryAfterSegundos).toBe(caso.retryAfter);
    }
  });
});

describe('atualizarAjuste', () => {
  it('envia PUT completo com a versao lida e sem Idempotency-Key', async () => {
    fetchMock.mockResolvedValue(resposta({ ...ajuste, versao: 1 }));
    const corpo: AjusteSaldoAtualizacao = { ...dados, versao: 0 };
    await expect(atualizarAjuste(SERVER, TOKEN, 43, corpo))
      .resolves.toEqual({ ...ajuste, versao: 1 });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/ajustes/43');
    expect(options.method).toBe('PUT');
    expect(options.headers).not.toHaveProperty('Idempotency-Key');
    expect(JSON.parse(options.body)).toEqual(corpo);
  });

  it('propaga 409 CONFLITO_CONCORRENCIA/CONTA_ARQUIVADA e 404', async () => {
    const casos: { status: number; code: string }[] = [
      { status: 409, code: 'CONFLITO_CONCORRENCIA' },
      { status: 409, code: 'CONTA_ARQUIVADA' },
      { status: 404, code: 'NAO_ENCONTRADO' },
    ];
    for (const caso of casos) {
      fetchMock.mockResolvedValueOnce(resposta(
        { code: caso.code, message: 'Mensagem do servidor.' }, caso.status));
      const erro = await atualizarAjuste(SERVER, TOKEN, 43, { ...dados, versao: 0 })
        .catch(e => e) as ApiError;
      expect(erro.status).toBe(caso.status);
      expect(erro.code).toBe(caso.code);
    }
  });
});

describe('excluirAjuste', () => {
  it('usa DELETE da rota própria e aceita 204, sem Idempotency-Key', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 204 });
    await expect(excluirAjuste(SERVER, TOKEN, 43)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.example.org/api/financas/ajustes/43');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'DELETE' });
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key');
  });

  it('propaga 409 CONFLITO_CONCORRENCIA e 404', async () => {
    for (const status of [409, 404]) {
      fetchMock.mockResolvedValueOnce(resposta(
        { code: status === 409 ? 'CONFLITO_CONCORRENCIA' : 'NAO_ENCONTRADO',
          message: 'Mensagem do servidor.' }, status));
      const erro = await excluirAjuste(SERVER, TOKEN, 43).catch(e => e) as ApiError;
      expect(erro.status).toBe(status);
    }
  });
});

describe('validação do corpo do ajuste antes do fetch', () => {
  it('recusa criação fora do contrato sem chamar a API', () => {
    const invalidos: unknown[] = [
      { ...dados, direcao: 'ENTRADA' },
      { ...dados, valorCentavos: 0 },
      { ...dados, valorCentavos: -5000 },
      { ...dados, valorCentavos: 50.5 },
      { ...dados, valorCentavos: '5000' },
      { ...dados, valorCentavos: 10_000_000_000_001 },
      { ...dados, data: '2026-02-30' },
      { ...dados, data: '05/12/2026' },
      { ...dados, contaId: 0 },
      { ...dados, contaId: 1.5 },
      { ...dados, contaId: '12' },
      { ...dados, pagoEm: '2026-12-05T00:00:00Z' },
      { ...dados, descricao: '' },
      { ...dados, descricao: '   ' },
      { ...dados, descricao: 'a'.repeat(201) },
      { ...dados, descricao: '<script>' },
      { ...dados, observacao: 'a'.repeat(2001) },
      { ...dados, observacao: '<b>' },
      { ...dados, observacao: 'a\u0000b' },
      null,
    ];
    for (const invalido of invalidos) {
      expect(() => criarAjuste(
        SERVER, TOKEN, invalido as AjusteSaldoCriacao, 'chave-1',
      )).toThrow('Dados do ajuste inválidos.');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('recusa versão/data/conta inválidas no PUT sem chamar a API', () => {
    const invalidos: unknown[] = [
      { ...dados, versao: -1 },
      { ...dados, versao: 1.5 },
      { ...dados, versao: '0' },
      { ...dados, versao: Number.MAX_SAFE_INTEGER + 1 },
      { ...dados, versao: undefined },
      { ...dados, versao: 0, data: '2026-02-30' },
    ];
    for (const invalido of invalidos) {
      expect(() => atualizarAjuste(
        SERVER, TOKEN, 43, invalido as AjusteSaldoAtualizacao,
      )).toThrow('Dados do ajuste inválidos.');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('envia só os campos do contrato, mesmo com campos a mais no objeto', async () => {
    fetchMock.mockResolvedValue(resposta(ajuste, 201));
    const comExtras = {
      ...dados, moeda: 'USD', categoriaId: 34, tipo: 'AJUSTE', espacoId: 9, usuarioId: 7,
    } as unknown as AjusteSaldoCriacao;
    await criarAjuste(SERVER, TOKEN, comExtras, 'chave-1');
    const corpo = JSON.parse(fetchMock.mock.calls[0][1].body) as Record<string, unknown>;
    expect(corpo).toEqual(dados);
    for (const campo of ['moeda', 'categoriaId', 'tipo', 'espacoId', 'usuarioId']) {
      expect(corpo).not.toHaveProperty(campo);
    }
  });
});

describe('guarda de id das escritas de ajuste', () => {
  it('recusa id fora do contrato antes de chamar a API', () => {
    const corpo: AjusteSaldoAtualizacao = { ...dados, versao: 0 };
    for (const id of [0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => atualizarAjuste(SERVER, TOKEN, id, corpo))
        .toThrow('Identificador inválido.');
      expect(() => excluirAjuste(SERVER, TOKEN, id)).toThrow('Identificador inválido.');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('lerLancamento', () => {
  it('aceita o ajuste do contrato e recusa combinações fora dele', () => {
    expect(lerLancamento(ajuste)).toEqual(ajuste);
    const invalidos: unknown[] = [
      null,
      [],
      { ...ajuste, id: 0 },
      { ...ajuste, tipo: 'AJUSTE', direcaoAjuste: undefined },
      { ...ajuste, tipo: 'AJUSTE', direcaoAjuste: 'ENTRADA' },
      { ...ajuste, categoriaId: 34 },
      { ...ajuste, grupoTransferenciaId: '7b0d1e2a-4c3f-4a55-9b7e-2f8c1d0a6e44' },
      { ...ajuste, direcaoTransferencia: 'SAIDA' },
      { ...ajuste, valorCentavos: 0 },
    ];
    for (const invalido of invalidos) {
      expect(() => lerLancamento(invalido)).toThrow('Resposta inesperada do servidor.');
    }
  });
});
