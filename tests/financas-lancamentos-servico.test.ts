import { ApiError } from '../src/services/api';
import {
  atualizarLancamento, consultarLancamentos, criarLancamento, excluirLancamento,
  lerConsulta, lerLancamentos,
} from '../src/services/financas';
import {
  LancamentoFinanceiro, LancamentoFinanceiroCriacao,
} from '../src/types/financas';

const SERVER = 'https://api.example.org';
const TOKEN = 'secret-token';

const lancamento: LancamentoFinanceiro = {
  id: 71,
  tipo: 'DESPESA',
  descricao: 'Almoço',
  valorCentavos: 4290,
  moeda: 'BRL',
  data: '2026-11-29',
  pagoEm: '2026-11-29',
  contaId: 12,
  categoriaId: 34,
  grupoTransferenciaId: null,
  direcaoTransferencia: null,
  direcaoAjuste: null,
  observacao: 'Restaurante',
  versao: 0,
  criadoEm: '2026-11-29T15:04:05.123456Z',
  atualizadoEm: '2026-11-29T15:04:05.123456Z',
};

const dados: LancamentoFinanceiroCriacao = {
  tipo: 'DESPESA',
  descricao: 'Almoço',
  valorCentavos: 4290,
  data: '2026-11-29',
  pagoEm: '2026-11-29',
  contaId: 12,
  categoriaId: 34,
  observacao: 'Restaurante',
};

const fetchMock = jest.fn();
beforeEach(() => {
  global.fetch = fetchMock;
  fetchMock.mockReset();
});

function resposta(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body };
}

describe('consultarLancamentos', () => {
  it('usa GET na consulta paginada, com Bearer e sem usuarioId/espacoId', async () => {
    fetchMock.mockResolvedValue(resposta({ itens: [lancamento], proximoCursor: null, temMais: false }));
    await expect(consultarLancamentos(SERVER, TOKEN)).resolves.toEqual({
      itens: [lancamento], proximoCursor: null, temMais: false,
    });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/lancamentos/consulta?limite=50');
    expect(url).not.toContain('usuarioId');
    expect(url).not.toContain('espacoId');
    expect(options).toMatchObject({
      headers: expect.objectContaining({ Authorization: `Bearer ${TOKEN}` }),
    });
    expect(options.headers).not.toHaveProperty('Idempotency-Key');
  });

  it('recusa corpo fora do contrato em vez de renderizar um lançamento errado', async () => {
    fetchMock.mockResolvedValue(resposta({ lancamentos: [] }));
    await expect(consultarLancamentos(SERVER, TOKEN))
      .rejects.toThrow('Resposta inesperada do servidor.');
    expect(() => lerConsulta(null)).toThrow('Resposta inesperada do servidor.');
  });

  it('valida cada item (id, tipo, textos, centavos, moeda, datas, ids, versão e timestamps)', () => {
    expect(lerLancamentos([lancamento])).toEqual([lancamento]);
    expect(lerLancamentos([{ ...lancamento, pagoEm: null }])).toHaveLength(1);
    expect(lerLancamentos([{ ...lancamento, observacao: null }])).toHaveLength(1);
    const invalidos: unknown[] = [
      null,
      'lancamento',
      [],
      { ...lancamento, id: 0 },
      { ...lancamento, id: -1 },
      { ...lancamento, id: 1.5 },
      { ...lancamento, id: '71' },
      { ...lancamento, tipo: 'receita' },
      { ...lancamento, descricao: 42 },
      { ...lancamento, valorCentavos: 0 },
      { ...lancamento, valorCentavos: -4290 },
      { ...lancamento, valorCentavos: 42.9 },
      { ...lancamento, valorCentavos: '4290' },
      { ...lancamento, valorCentavos: 10_000_000_000_001 },
      { ...lancamento, moeda: 'brl' },
      { ...lancamento, moeda: 'JPY' },
      { ...lancamento, data: '2026-02-30' },
      { ...lancamento, data: '29/11/2026' },
      { ...lancamento, pagoEm: '2026-11-29T15:04:05Z' },
      { ...lancamento, pagoEm: undefined },
      { ...lancamento, contaId: 0 },
      { ...lancamento, contaId: '12' },
      { ...lancamento, categoriaId: -1 },
      { ...lancamento, categoriaId: 1.5 },
      { ...lancamento, observacao: 42 },
      { ...lancamento, versao: '0' },
      { ...lancamento, criadoEm: 'ontem' },
      { ...lancamento, atualizadoEm: 123 },
    ];
    for (const invalido of invalidos) {
      expect(() => lerLancamentos([lancamento, invalido]))
        .toThrow('Resposta inesperada do servidor.');
    }
  });

  it('aceita AJUSTE na leitura (F1-T07) e a perna de transferência (F1-T04)', () => {
    const perna = {
      ...lancamento,
      tipo: 'TRANSFERENCIA',
      categoriaId: null,
      grupoTransferenciaId: '7b0d1e2a-4c3f-4a55-9b7e-2f8c1d0a6e44',
      direcaoTransferencia: 'SAIDA',
    };
    const ajuste = {
      ...lancamento,
      id: 99,
      tipo: 'AJUSTE',
      categoriaId: null,
      direcaoAjuste: 'POSITIVO',
    };
    expect(lerLancamentos([lancamento, perna, ajuste])).toHaveLength(3);
    expect(() => lerLancamentos([{ ...ajuste, direcaoAjuste: null }]))
      .toThrow('Resposta inesperada do servidor.');
    expect(() => lerLancamentos([{ ...ajuste, direcaoAjuste: 'ENTRADA' }]))
      .toThrow('Resposta inesperada do servidor.');
    expect(() => lerLancamentos([{ ...ajuste, categoriaId: 34 }]))
      .toThrow('Resposta inesperada do servidor.');
    expect(() => lerLancamentos([{ ...lancamento, tipo: 'RECEITA_ESTORNADA' }]))
      .toThrow('Resposta inesperada do servidor.');
  });

  it('propaga 401 e 429 com Retry-After', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 401,
      json: async () => ({ code: 'NAO_AUTENTICADO', message: 'Sessão expirada.' }),
    });
    const expirada = await consultarLancamentos(SERVER, TOKEN).catch(erro => erro) as ApiError;
    expect(expirada.status).toBe(401);

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: { get: (nome: string) => (nome === 'Retry-After' ? '42' : null) },
      json: async () => ({
        message: 'Muitas requisições. Aguarde e tente novamente.',
        code: 'MUITAS_REQUISICOES',
      }),
    });
    const limite = await consultarLancamentos(SERVER, TOKEN).catch(erro => erro) as ApiError;
    expect(limite.retryAfterSegundos).toBe(42);
    expect(limite.code).toBe('MUITAS_REQUISICOES');
  });
});

describe('criarLancamento', () => {
  it('envia POST com Idempotency-Key e o corpo do contrato (sem moeda)', async () => {
    fetchMock.mockResolvedValue(resposta(lancamento, 201));
    await expect(criarLancamento(SERVER, TOKEN, dados, 'chave-1')).resolves.toEqual(lancamento);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/lancamentos');
    expect(options).toMatchObject({
      method: 'POST',
      headers: expect.objectContaining({
        Authorization: `Bearer ${TOKEN}`, 'Idempotency-Key': 'chave-1',
      }),
      body: JSON.stringify(dados),
    });
    const corpo = JSON.parse(options.body) as Record<string, unknown>;
    expect(corpo).toEqual(dados);
    expect(corpo).not.toHaveProperty('moeda');
    expect(corpo).not.toHaveProperty('pago');
  });

  it('descarta campos fora do contrato (moeda, pago, versao) antes do fetch', async () => {
    fetchMock.mockResolvedValue(resposta(lancamento, 201));
    const comExtras = { ...dados, moeda: 'USD', pago: true, versao: 9 } as LancamentoFinanceiroCriacao;
    await criarLancamento(SERVER, TOKEN, comExtras, 'chave-1');
    const corpo = JSON.parse(fetchMock.mock.calls[0][1].body) as Record<string, unknown>;
    expect(corpo).toEqual(dados);
    expect(corpo).not.toHaveProperty('moeda');
    expect(corpo).not.toHaveProperty('pago');
    expect(corpo).not.toHaveProperty('versao');
  });

  it('recusa dados fora do contrato antes de chamar a API', () => {
    const invalidos: unknown[] = [
      { ...dados, tipo: 'TRANSFERENCIA' },
      { ...dados, tipo: 'AJUSTE' },
      { ...dados, descricao: '' },
      { ...dados, descricao: 'Almoço\u202E' },
      { ...dados, descricao: 'x'.repeat(201) },
      { ...dados, valorCentavos: 0 },
      { ...dados, valorCentavos: -1 },
      { ...dados, valorCentavos: 42.9 },
      { ...dados, valorCentavos: 10_000_000_000_001 },
      { ...dados, data: '2026-02-30' },
      { ...dados, data: '29/11/2026' },
      { ...dados, pagoEm: '2026-11-29T15:04:05Z' },
      { ...dados, contaId: 0 },
      { ...dados, contaId: 1.5 },
      { ...dados, categoriaId: -1 },
      { ...dados, categoriaId: '34' },
      { ...dados, observacao: '<b>Almoço</b>' },
      { ...dados, observacao: 'x'.repeat(2001) },
    ];
    for (const invalido of invalidos) {
      expect(() => criarLancamento(
        SERVER, TOKEN, invalido as LancamentoFinanceiroCriacao, 'chave-1',
      )).toThrow('Dados do lançamento inválidos.');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('cria pendente com pagoEm nulo e observação nula', async () => {
    fetchMock.mockResolvedValue(resposta({ ...lancamento, pagoEm: null, observacao: null }, 201));
    await criarLancamento(SERVER, TOKEN, { ...dados, pagoEm: null, observacao: null }, 'chave-1');
    const corpo = JSON.parse(fetchMock.mock.calls[0][1].body) as Record<string, unknown>;
    expect(corpo.pagoEm).toBeNull();
    expect(corpo.observacao).toBeNull();
  });

  it('recusa chave vazia antes de chamar a API', () => {
    expect(() => criarLancamento(SERVER, TOKEN, dados, '  '))
      .toThrow('Chave de idempotência ausente.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('propaga 422 de chave/natureza, 409 de conta arquivada, 404 e 413', async () => {
    const casos: { status: number; code: string; message: string }[] = [
      { status: 422, code: 'CHAVE_IDEMPOTENCIA_REUTILIZADA', message: 'Conteúdo diferente.' },
      {
        status: 422, code: 'NATUREZA_INCOMPATIVEL',
        message: 'A categoria da despesa precisa ser de despesa.',
      },
      {
        status: 409, code: 'CONTA_ARQUIVADA',
        message: 'A conta está arquivada. Desarquive-a para usar.',
      },
      { status: 404, code: 'NAO_ENCONTRADO', message: 'Conta não encontrada.' },
      {
        status: 413, code: 'CORPO_MUITO_GRANDE',
        message: 'O corpo da requisição excede o limite de 64 KB.',
      },
    ];
    for (const caso of casos) {
      fetchMock.mockResolvedValueOnce({
        ok: false, status: caso.status,
        json: async () => ({ code: caso.code, message: caso.message }),
      });
      const erro = await criarLancamento(SERVER, TOKEN, dados, 'chave-1')
        .catch(e => e) as ApiError;
      expect(erro.status).toBe(caso.status);
      expect(erro.code).toBe(caso.code);
      // O transporte troca a mensagem de 404 por um texto fixo (SM3); os demais 4xx mantêm a do servidor.
      expect(erro.message).toBe(caso.status === 404
        ? 'Registro não encontrado. Atualize a lista.' : caso.message);
    }
  });
});

describe('atualizarLancamento', () => {
  it('envia PUT completo com a versao lida e sem Idempotency-Key', async () => {
    fetchMock.mockResolvedValue(resposta({ ...lancamento, versao: 1 }));
    await atualizarLancamento(SERVER, TOKEN, 71, { ...dados, versao: 0 });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/lancamentos/71');
    expect(options.method).toBe('PUT');
    expect(options.headers).not.toHaveProperty('Idempotency-Key');
    expect(JSON.parse(options.body)).toEqual({ ...dados, versao: 0 });
  });

  it('propaga 409 CONFLITO_CONCORRENCIA/CATEGORIA_ARQUIVADA e 404', async () => {
    const casos: { status: number; code: string }[] = [
      { status: 409, code: 'CONFLITO_CONCORRENCIA' },
      { status: 409, code: 'CATEGORIA_ARQUIVADA' },
      { status: 404, code: 'NAO_ENCONTRADO' },
    ];
    for (const caso of casos) {
      fetchMock.mockResolvedValueOnce({
        ok: false, status: caso.status,
        json: async () => ({ code: caso.code, message: 'Mensagem do servidor.' }),
      });
      const erro = await atualizarLancamento(SERVER, TOKEN, 71, { ...dados, versao: 0 })
        .catch(e => e) as ApiError;
      expect(erro.status).toBe(caso.status);
      expect(erro.code).toBe(caso.code);
    }
  });

  it('mantém os errors[] por campo do 422 NATUREZA_INCOMPATIVEL', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 422,
      json: async () => ({
        code: 'NATUREZA_INCOMPATIVEL',
        message: 'A categoria da despesa precisa ser de despesa.',
        errors: [{ campo: 'categoriaId', mensagem: 'A categoria da despesa precisa ser de despesa.' }],
      }),
    });
    const erro = await atualizarLancamento(SERVER, TOKEN, 71, { ...dados, versao: 0 })
      .catch(e => e) as ApiError;
    expect(erro.campos?.categoriaId).toBe('A categoria da despesa precisa ser de despesa.');
  });
});

describe('excluirLancamento', () => {
  it('usa DELETE e aceita 204, sem Idempotency-Key', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 204 });
    await expect(excluirLancamento(SERVER, TOKEN, 71)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][0])
      .toBe('https://api.example.org/api/financas/lancamentos/71');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'DELETE' });
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key');
  });

  it('propaga 409 CONFLITO_CONCORRENCIA e 404 na exclusão', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 409,
      json: async () => ({
        code: 'CONFLITO_CONCORRENCIA',
        message: 'O lançamento foi alterado por outra sessão. Recarregue e tente novamente.',
      }),
    });
    const conflito = await excluirLancamento(SERVER, TOKEN, 71).catch(e => e) as ApiError;
    expect(conflito.status).toBe(409);

    fetchMock.mockResolvedValueOnce({
      ok: false, status: 404,
      json: async () => ({ code: 'NAO_ENCONTRADO', message: 'Lançamento não encontrado.' }),
    });
    const inexistente = await excluirLancamento(SERVER, TOKEN, 71).catch(e => e) as ApiError;
    expect(inexistente.status).toBe(404);
  });
});

describe('guarda de id das escritas de lançamento', () => {
  it('recusa id fora do contrato antes de chamar a API', () => {
    const corpo = { ...dados, versao: 0 };
    for (const id of [0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => atualizarLancamento(SERVER, TOKEN, id, corpo))
        .toThrow('Identificador inválido.');
      expect(() => excluirLancamento(SERVER, TOKEN, id)).toThrow('Identificador inválido.');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
