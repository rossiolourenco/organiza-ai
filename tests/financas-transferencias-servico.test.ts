import { ApiError } from '../src/services/api';
import {
  atualizarTransferencia, consultarLancamentos, criarTransferencia, excluirTransferencia,
  lerLancamentos, lerTransferencia,
} from '../src/services/financas';
import { TransferenciaCriacao, TransferenciaFinanceira } from '../src/types/financas';

const SERVER = 'https://api.example.org';
const TOKEN = 'secret-token';
const GRUPO = '7b0d1e2a-4c3f-4a55-9b7e-2f8c1d0a6e44';

const transferencia: TransferenciaFinanceira = {
  grupoId: GRUPO,
  contaOrigemId: 12,
  contaDestinoId: 15,
  valorCentavos: 50000,
  moeda: 'BRL',
  data: '2026-12-05',
  pagoEm: '2026-12-05',
  descricao: 'Transferência',
  versao: 0,
};

const dados: TransferenciaCriacao = {
  contaOrigemId: 12,
  contaDestinoId: 15,
  valorCentavos: 50000,
  data: '2026-12-05',
  pagoEm: '2026-12-05',
  descricao: 'Transferência',
};

const fetchMock = jest.fn();
beforeEach(() => {
  global.fetch = fetchMock;
  fetchMock.mockReset();
});

function resposta(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body };
}

describe('criarTransferencia', () => {
  it('envia POST com Idempotency-Key e o corpo do contrato (sem moeda/observação/versão)', async () => {
    fetchMock.mockResolvedValue(resposta(transferencia, 201));
    await expect(criarTransferencia(SERVER, TOKEN, dados, 'chave-1'))
      .resolves.toEqual(transferencia);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/transferencias');
    expect(url).not.toContain('usuarioId');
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
    expect(corpo).not.toHaveProperty('observacao');
    expect(corpo).not.toHaveProperty('versao');
    expect(corpo).not.toHaveProperty('categoriaId');
  });

  it('cria pendente com pagoEm nulo', async () => {
    fetchMock.mockResolvedValue(resposta({ ...transferencia, pagoEm: null }, 201));
    await criarTransferencia(SERVER, TOKEN, { ...dados, pagoEm: null }, 'chave-1');
    const corpo = JSON.parse(fetchMock.mock.calls[0][1].body) as Record<string, unknown>;
    expect(corpo.pagoEm).toBeNull();
  });

  it('recusa chave vazia antes de chamar a API', () => {
    expect(() => criarTransferencia(SERVER, TOKEN, dados, '  '))
      .toThrow('Chave de idempotência ausente.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('propaga 422 de mesma conta/moedas, 409 de conta arquivada, 404, 413 e 429', async () => {
    const casos: { status: number; code: string; message: string; retryAfter?: string }[] = [
      {
        status: 422, code: 'TRANSFERENCIA_MESMA_CONTA',
        message: 'A conta de destino precisa ser diferente da de origem.',
      },
      {
        status: 422, code: 'MOEDAS_DIFERENTES',
        message: 'As contas precisam ter a mesma moeda.',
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
      {
        status: 429, code: 'MUITAS_REQUISICOES',
        message: 'Muitas requisições. Aguarde e tente novamente.', retryAfter: '42',
      },
    ];
    for (const caso of casos) {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: caso.status,
        headers: caso.retryAfter
          ? { get: (nome: string) => (nome === 'Retry-After' ? caso.retryAfter ?? null : null) }
          : undefined,
        json: async () => ({ code: caso.code, message: caso.message }),
      });
      const erro = await criarTransferencia(SERVER, TOKEN, dados, 'chave-1')
        .catch(e => e) as ApiError;
      expect(erro.status).toBe(caso.status);
      expect(erro.code).toBe(caso.code);
      expect(erro.message).toBe(caso.status === 404
        ? 'Registro não encontrado. Atualize a lista.' : caso.message);
      if (caso.status === 429) expect(erro.retryAfterSegundos).toBe(42);
    }
  });

  it('mantém os errors[] por campo do 422 no contaDestinoId', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 422,
      json: async () => ({
        code: 'TRANSFERENCIA_MESMA_CONTA',
        message: 'A conta de destino precisa ser diferente da de origem.',
        errors: [{
          campo: 'contaDestinoId',
          mensagem: 'A conta de destino precisa ser diferente da de origem.',
        }],
      }),
    });
    const erro = await criarTransferencia(SERVER, TOKEN, dados, 'chave-1')
      .catch(e => e) as ApiError;
    expect(erro.campos?.contaDestinoId)
      .toBe('A conta de destino precisa ser diferente da de origem.');
  });
});

describe('atualizarTransferencia', () => {
  it('envia PUT pela unidade (grupoId) com a versao das duas pernas e sem Idempotency-Key', async () => {
    fetchMock.mockResolvedValue(resposta({ ...transferencia, versao: 1 }));
    await expect(atualizarTransferencia(SERVER, TOKEN, GRUPO, { ...dados, versao: 0 }))
      .resolves.toEqual({ ...transferencia, versao: 1 });

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://api.example.org/api/financas/transferencias/${GRUPO}`);
    expect(options.method).toBe('PUT');
    expect(options.headers).not.toHaveProperty('Idempotency-Key');
    expect(JSON.parse(options.body)).toEqual({ ...dados, versao: 0 });
  });

  it('propaga 409 CONFLITO_CONCORRENCIA/CONTA_ARQUIVADA e 404', async () => {
    for (const caso of [
      { status: 409, code: 'CONFLITO_CONCORRENCIA' },
      { status: 409, code: 'CONTA_ARQUIVADA' },
      { status: 404, code: 'NAO_ENCONTRADO' },
    ]) {
      fetchMock.mockResolvedValueOnce({
        ok: false, status: caso.status,
        json: async () => ({ code: caso.code, message: 'Mensagem do servidor.' }),
      });
      const erro = await atualizarTransferencia(SERVER, TOKEN, GRUPO, { ...dados, versao: 0 })
        .catch(e => e) as ApiError;
      expect(erro.status).toBe(caso.status);
      expect(erro.code).toBe(caso.code);
    }
  });
});

describe('excluirTransferencia', () => {
  it('usa DELETE pela unidade e aceita 204, sem Idempotency-Key', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 204 });
    await expect(excluirTransferencia(SERVER, TOKEN, GRUPO)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][0])
      .toBe(`https://api.example.org/api/financas/transferencias/${GRUPO}`);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'DELETE' });
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key');
  });

  it('propaga 409 e 404 na exclusão', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 409,
      json: async () => ({ code: 'CONFLITO_CONCORRENCIA', message: 'Conflito.' }),
    });
    expect((await excluirTransferencia(SERVER, TOKEN, GRUPO)
      .catch(e => e) as ApiError).status).toBe(409);

    fetchMock.mockResolvedValueOnce({
      ok: false, status: 404,
      json: async () => ({ code: 'NAO_ENCONTRADO', message: 'Não encontrada.' }),
    });
    expect((await excluirTransferencia(SERVER, TOKEN, GRUPO)
      .catch(e => e) as ApiError).status).toBe(404);
  });
});

describe('guarda de grupoId das escritas de transferência', () => {
  it('recusa grupoId fora do contrato antes de chamar a API', () => {
    const corpo = { ...dados, versao: 0 };
    for (const grupoId of ['', 'abc', '123', 'nao-e-uuid', `${GRUPO}/x`, `../${GRUPO}`]) {
      expect(() => atualizarTransferencia(SERVER, TOKEN, grupoId, corpo))
        .toThrow('Identificador inválido.');
      expect(() => excluirTransferencia(SERVER, TOKEN, grupoId))
        .toThrow('Identificador inválido.');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('validação da resposta da transferência', () => {
  it('aceita o corpo do contrato', () => {
    expect(lerTransferencia(transferencia)).toEqual(transferencia);
    expect(lerTransferencia({ ...transferencia, pagoEm: null })).toHaveProperty('pagoEm', null);
  });

  it('recusa corpo fora do contrato em vez de renderizar uma transferência errada', () => {
    const invalidos: unknown[] = [
      null,
      'transferencia',
      [],
      { ...transferencia, grupoId: 'nao-e-uuid' },
      { ...transferencia, contaOrigemId: 0 },
      { ...transferencia, contaOrigemId: '12' },
      { ...transferencia, contaDestinoId: 12 },
      { ...transferencia, contaDestinoId: 1.5 },
      { ...transferencia, valorCentavos: 0 },
      { ...transferencia, valorCentavos: -50000 },
      { ...transferencia, valorCentavos: 500.5 },
      { ...transferencia, valorCentavos: 10_000_000_000_001 },
      { ...transferencia, moeda: 'brl' },
      { ...transferencia, data: '2026-02-30' },
      { ...transferencia, pagoEm: '05/12/2026' },
      { ...transferencia, descricao: 42 },
      { ...transferencia, versao: '0' },
      { ...transferencia, versao: 1.5 },
    ];
    for (const invalido of invalidos) {
      expect(() => lerTransferencia(invalido)).toThrow('Resposta inesperada do servidor.');
    }
  });

  it('recusa a resposta inválida vinda do fetch (criação e edição)', async () => {
    fetchMock.mockResolvedValue(resposta({ ...transferencia, grupoId: 'x' }, 201));
    await expect(criarTransferencia(SERVER, TOKEN, dados, 'chave-1'))
      .rejects.toThrow('Resposta inesperada do servidor.');

    fetchMock.mockResolvedValue(resposta({ ...transferencia, valorCentavos: -1 }));
    await expect(atualizarTransferencia(SERVER, TOKEN, GRUPO, { ...dados, versao: 0 }))
      .rejects.toThrow('Resposta inesperada do servidor.');
  });
});

describe('lerLancamentos com pernas de transferência', () => {
  function perna(campos: Record<string, unknown> = {}) {
    return {
      id: 40,
      tipo: 'TRANSFERENCIA',
      descricao: 'Transferência',
      valorCentavos: 50000,
      moeda: 'BRL',
      data: '2026-12-05',
      pagoEm: '2026-12-05',
      contaId: 12,
      categoriaId: null,
      grupoTransferenciaId: GRUPO,
      direcaoTransferencia: 'SAIDA',
      direcaoAjuste: null,
      observacao: null,
      versao: 0,
      criadoEm: '2026-11-29T15:04:05.123456Z',
      atualizadoEm: '2026-11-29T15:04:05.123456Z',
      ...campos,
    };
  }

  it('aceita a perna completa e a perna sem grupo (parcial)', () => {
    expect(lerLancamentos([perna()])).toHaveLength(1);
    expect(lerLancamentos([perna({ grupoTransferenciaId: null, direcaoTransferencia: 'ENTRADA' })])).toHaveLength(1);
  });

  it('recusa a perna fora do contrato e aceita o ajuste completo (F1-T07)', () => {
    const invalidas = [
      perna({ categoriaId: 34 }),
      perna({ direcaoTransferencia: null }),
      perna({ direcaoTransferencia: 'LADO' }),
      perna({ grupoTransferenciaId: 'x' }),
      perna({ tipo: 'DESPESA', categoriaId: null }),
      perna({ tipo: 'DESPESA' }),
      perna({ tipo: 'TRANSFERENCIA', direcaoAjuste: 'POSITIVO' }),
    ];
    for (const invalida of invalidas) {
      expect(() => lerLancamentos([invalida])).toThrow('Resposta inesperada do servidor.');
    }
    expect(lerLancamentos([perna({
      tipo: 'AJUSTE', categoriaId: null, grupoTransferenciaId: null,
      direcaoTransferencia: null, direcaoAjuste: 'POSITIVO',
    })])).toHaveLength(1);
  });

  it('consultarLancamentos valida a página com as duas pernas', async () => {
    fetchMock.mockResolvedValue(resposta({
      itens: [
        perna({ id: 40, direcaoTransferencia: 'SAIDA' }),
        perna({ id: 41, contaId: 15, direcaoTransferencia: 'ENTRADA' }),
      ],
      proximoCursor: null,
      temMais: false,
    }));
    const pagina = await consultarLancamentos(SERVER, TOKEN);
    expect(pagina.itens.map(item => item.direcaoTransferencia)).toEqual(['SAIDA', 'ENTRADA']);
  });
});
