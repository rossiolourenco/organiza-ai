import { ApiError } from '../src/services/api';
import {
  acoesEmLote, consultarLancamentos, historicoLancamento, lerAcaoLote, lerConsulta,
  lerHistorico,
} from '../src/services/financas';
import { FILTROS_VAZIOS } from '../src/domain/financas/consulta-lancamentos';
import {
  AcaoLoteLancamento, FiltrosLancamentos, LancamentoFinanceiro, StatusLancamento, TipoLancamento,
} from '../src/types/financas';

const SERVER = 'https://api.example.org';
const BASE = 'https://api.example.org/api/financas/lancamentos';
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

const paginaVazia = { itens: [], proximoCursor: null, temMais: false };

const fetchMock = jest.fn();
beforeEach(() => {
  global.fetch = fetchMock;
  fetchMock.mockReset();
});

function resposta(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body };
}

function urlDaChamada(): string {
  return String(fetchMock.mock.calls[0][0]);
}

describe('consultarLancamentos — query do contrato', () => {
  it('envia só os filtros presentes, limite explícito e o cursor como veio', async () => {
    fetchMock.mockResolvedValue(resposta(paginaVazia));
    const filtros: FiltrosLancamentos = {
      de: '2026-11-01',
      ate: '2026-11-30',
      contaId: 12,
      categoriaId: 34,
      status: 'PENDENTE',
      tipo: 'DESPESA',
      texto: '  Mercado  ',
    };
    await consultarLancamentos(SERVER, TOKEN, filtros, {
      limite: 100, cursor: 'MjAyNi0xMS0yOTo3MQ',
    });

    expect(urlDaChamada()).toBe(`${BASE}/consulta?limite=100&de=2026-11-01&ate=2026-11-30`
      + '&contaId=12&categoriaId=34&status=PENDENTE&tipo=DESPESA&texto=Mercado'
      + '&cursor=MjAyNi0xMS0yOTo3MQ');
    expect(urlDaChamada()).not.toContain('usuarioId');
    expect(urlDaChamada()).not.toContain('espacoId');
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key');
    expect(fetchMock.mock.calls[0][1].method).toBeUndefined();
  });

  it('omite filtros nulos/vazios e codifica texto e cursor', async () => {
    fetchMock.mockResolvedValue(resposta(paginaVazia));
    await consultarLancamentos(SERVER, TOKEN, { ...FILTROS_VAZIOS, texto: '   ' });
    expect(urlDaChamada()).toBe(`${BASE}/consulta?limite=50`);

    fetchMock.mockClear();
    await consultarLancamentos(SERVER, TOKEN, {
      ...FILTROS_VAZIOS, texto: 'Almoço & Cia%_',
    }, { limite: 1 });
    expect(urlDaChamada()).toBe(
      `${BASE}/consulta?limite=1&texto=Almo%C3%A7o%20%26%20Cia%25_`);
  });

  it('recusa filtros/limite/cursor fora do contrato antes de chamar a API', () => {
    const invalidos: { filtros: FiltrosLancamentos; opcoes?: { limite?: number; cursor?: string | null } }[] = [
      { filtros: { ...FILTROS_VAZIOS, de: '31/12/2026' } },
      { filtros: { ...FILTROS_VAZIOS, ate: '2026-02-30' } },
      { filtros: { ...FILTROS_VAZIOS, de: '2026-12-01', ate: '2026-11-01' } },
      { filtros: { ...FILTROS_VAZIOS, contaId: 0 } },
      { filtros: { ...FILTROS_VAZIOS, categoriaId: -1 } },
      { filtros: { ...FILTROS_VAZIOS, status: 'X' as StatusLancamento } },
      { filtros: { ...FILTROS_VAZIOS, tipo: 'PAGAMENTO_FATURA' as TipoLancamento } },
      { filtros: { ...FILTROS_VAZIOS, texto: 'a'.repeat(101) } },
      { filtros: FILTROS_VAZIOS, opcoes: { limite: 0 } },
      { filtros: FILTROS_VAZIOS, opcoes: { limite: 101 } },
      { filtros: FILTROS_VAZIOS, opcoes: { limite: 1.5 } },
      { filtros: FILTROS_VAZIOS, opcoes: { cursor: '   ' } },
    ];
    for (const caso of invalidos) {
      expect(() => consultarLancamentos(SERVER, TOKEN, caso.filtros, caso.opcoes)).toThrow();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('lerConsulta — envelope e itens', () => {
  it('aceita a página do contrato e exige cursor coerente com temMais', () => {
    expect(lerConsulta({ itens: [lancamento], proximoCursor: null, temMais: false })).toEqual({
      itens: [lancamento], proximoCursor: null, temMais: false,
    });
    expect(lerConsulta({ itens: [], proximoCursor: 'abc', temMais: true }).proximoCursor).toBe('abc');

    const invalidos: unknown[] = [
      null,
      [],
      { itens: [], temMais: false },
      { itens: null, proximoCursor: null, temMais: false },
      { itens: [], proximoCursor: 'abc', temMais: false },
      { itens: [], proximoCursor: null, temMais: true },
      { itens: [], proximoCursor: 42, temMais: false },
      { itens: [{ ...lancamento, id: 0 }], proximoCursor: null, temMais: false },
    ];
    for (const invalido of invalidos) {
      expect(() => lerConsulta(invalido)).toThrow('Resposta inesperada do servidor.');
    }
  });

  it('aceita AJUSTE na consulta (F1-T07) e exige direcaoAjuste no item', () => {
    const ajuste = {
      ...lancamento, tipo: 'AJUSTE', categoriaId: null, direcaoAjuste: 'NEGATIVO',
    };
    expect(lerConsulta({ itens: [ajuste], proximoCursor: null, temMais: false }).itens)
      .toHaveLength(1);
    expect(() => lerConsulta({
      itens: [{ ...ajuste, direcaoAjuste: null }], proximoCursor: null, temMais: false,
    })).toThrow('Resposta inesperada do servidor.');
  });
});

describe('historicoLancamento — trilha sem IP/UA', () => {
  const evento = {
    id: 902,
    ocorridoEm: '2026-11-30T12:00:00.123456Z',
    autorUsuarioId: 7,
    operacao: 'ALTERAR',
    antes: {
      id: 71, tipo: 'DESPESA', descricao: 'Almoço', valorCentavos: 4290, moeda: 'BRL',
      data: '2026-11-29', pagoEm: '2026-11-29', contaId: 12, categoriaId: 34,
      observacao: 'Restaurante', versao: 0,
      ip: '203.0.113.9', userAgent: 'curl/8', espacoId: 3,
    },
    depois: null,
    ip: '203.0.113.9',
    userAgent: 'curl/8',
    espacoId: 3,
  };

  it('usa GET no histórico com limite/cursor, Bearer e sem Idempotency-Key', async () => {
    fetchMock.mockResolvedValue(resposta({ itens: [evento], proximoCursor: null, temMais: false }));
    await expect(historicoLancamento(SERVER, TOKEN, 71)).resolves.toEqual({
      itens: [{
        id: 902,
        ocorridoEm: '2026-11-30T12:00:00.123456Z',
        autorUsuarioId: 7,
        operacao: 'ALTERAR',
        antes: {
          id: 71, tipo: 'DESPESA', descricao: 'Almoço', valorCentavos: 4290, moeda: 'BRL',
          data: '2026-11-29', pagoEm: '2026-11-29', contaId: 12, categoriaId: 34,
          observacao: 'Restaurante', versao: 0,
        },
        depois: null,
      }],
      proximoCursor: null,
      temMais: false,
    });
    expect(urlDaChamada()).toBe(`${BASE}/71/historico?limite=50`);
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key');
  });

  it('devolve o cursor do histórico como veio e recusa limite/cursor inválidos', async () => {
    fetchMock.mockResolvedValue(resposta({
      itens: [evento], proximoCursor: '901', temMais: true,
    }));
    await historicoLancamento(SERVER, TOKEN, 71, { limite: 2, cursor: '902' });
    expect(urlDaChamada()).toBe(`${BASE}/71/historico?limite=2&cursor=902`);

    expect(() => historicoLancamento(SERVER, TOKEN, 0)).toThrow('Identificador inválido.');
    expect(() => historicoLancamento(SERVER, TOKEN, 71, { limite: 0 })).toThrow('Limite inválido.');
    expect(() => historicoLancamento(SERVER, TOKEN, 71, { cursor: ' ' })).toThrow('Cursor inválido.');
  });

  it('valida ids, instante, operação e snapshots; ignora campos técnicos', () => {
    const invalidos = [
      { ...evento, id: 0 },
      { ...evento, ocorridoEm: '2026-11-30' },
      { ...evento, autorUsuarioId: -1 },
      { ...evento, operacao: '  ' },
      { ...evento, antes: [] },
      { ...evento, depois: 'x' },
    ];
    for (const invalido of invalidos) {
      expect(() => lerHistorico({ itens: [invalido], proximoCursor: null, temMais: false }))
        .toThrow('Resposta inesperada do servidor.');
    }
    expect(() => lerHistorico(null)).toThrow('Resposta inesperada do servidor.');
  });

  it('propaga 401 e 404 da leitura', async () => {
    fetchMock.mockResolvedValueOnce(resposta({ code: 'NAO_AUTENTICADO' }, 401));
    const expirada = await historicoLancamento(SERVER, TOKEN, 71).catch(erro => erro) as ApiError;
    expect(expirada.status).toBe(401);

    fetchMock.mockResolvedValueOnce(resposta({ code: 'NAO_ENCONTRADO' }, 404));
    const inexistente = await historicoLancamento(SERVER, TOKEN, 71).catch(erro => erro) as ApiError;
    expect(inexistente.status).toBe(404);
  });
});

describe('acoesEmLote — atômico, versão por item e sem Idempotency-Key', () => {
  const itens = [{ id: 71, versao: 0 }, { id: 72, versao: 3 }];

  it('envia o corpo exato de MARCAR_PAGO e lê afetados', async () => {
    fetchMock.mockResolvedValue(resposta({ afetados: 2 }));
    await expect(acoesEmLote(SERVER, TOKEN, {
      acao: 'MARCAR_PAGO', pagoEm: '2026-11-30', itens,
    })).resolves.toEqual({ afetados: 2 });

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/acoes-em-lote`);
    expect(options.method).toBe('POST');
    expect(options.headers).not.toHaveProperty('Idempotency-Key');
    expect(JSON.parse(options.body)).toEqual({
      acao: 'MARCAR_PAGO', pagoEm: '2026-11-30', itens,
    });
  });

  it('omite pagoEm/categoriaId nas ações que não os usam', async () => {
    fetchMock.mockResolvedValue(resposta({ afetados: 1 }));
    await acoesEmLote(SERVER, TOKEN, {
      acao: 'MARCAR_PENDENTE', pagoEm: '2026-11-30', categoriaId: 34, itens,
    });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      acao: 'MARCAR_PENDENTE', itens,
    });

    await acoesEmLote(SERVER, TOKEN, { acao: 'MUDAR_CATEGORIA', categoriaId: 34, itens });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      acao: 'MUDAR_CATEGORIA', categoriaId: 34, itens,
    });

    await acoesEmLote(SERVER, TOKEN, { acao: 'EXCLUIR', itens });
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ acao: 'EXCLUIR', itens });
  });

  it('recusa ação, itens, versões e campos obrigatórios inválidos antes do fetch', () => {
    const acaoInvalida = 'ARQUIVAR' as AcaoLoteLancamento;
    const casos: unknown[] = [
      { acao: acaoInvalida, itens },
      { acao: 'EXCLUIR', itens: [] },
      { acao: 'EXCLUIR', itens: Array.from({ length: 101 }, (_, i) => ({ id: i + 1, versao: 0 })) },
      { acao: 'EXCLUIR', itens: [{ id: 71, versao: 0 }, { id: 71, versao: 1 }] },
      { acao: 'EXCLUIR', itens: [{ id: 0, versao: 0 }] },
      { acao: 'EXCLUIR', itens: [{ id: 71, versao: -1 }] },
      { acao: 'EXCLUIR', itens: [{ id: 71, versao: 1.5 }] },
      { acao: 'EXCLUIR', itens: [null] },
      { acao: 'MARCAR_PAGO', itens },
      { acao: 'MARCAR_PAGO', pagoEm: '2026-02-30', itens },
      { acao: 'MUDAR_CATEGORIA', itens },
      { acao: 'MUDAR_CATEGORIA', categoriaId: 0, itens },
    ];
    for (const caso of casos) {
      expect(() => acoesEmLote(SERVER, TOKEN, caso as never)).toThrow();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('valida a resposta e propaga 409/422/429', () => {
    expect(lerAcaoLote({ afetados: 0 })).toEqual({ afetados: 0 });
    for (const invalido of [null, {}, { afetados: -1 }, { afetados: '2' }, { afetados: 1.5 }]) {
      expect(() => lerAcaoLote(invalido)).toThrow('Resposta inesperada do servidor.');
    }
  });

  it('propaga 409 CONFLITO_CONCORRENCIA, 422 de transferência e 429 com Retry-After', async () => {
    const casos: { status: number; code: string; retryAfter?: string }[] = [
      { status: 409, code: 'CONFLITO_CONCORRENCIA' },
      { status: 404, code: 'NAO_ENCONTRADO' },
      { status: 422, code: 'TRANSFERENCIA_EM_PAR' },
      { status: 429, code: 'MUITAS_REQUISICOES', retryAfter: '7' },
    ];
    for (const caso of casos) {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: caso.status,
        headers: { get: (nome: string) => (nome === 'Retry-After' ? caso.retryAfter ?? null : null) },
        json: async () => ({ code: caso.code, message: 'Mensagem do servidor.' }),
      });
      const erro = await acoesEmLote(SERVER, TOKEN, {
        acao: 'MARCAR_PENDENTE', itens,
      }).catch(e => e) as ApiError;
      expect(erro.status).toBe(caso.status);
      if (caso.retryAfter) expect(erro.retryAfterSegundos).toBe(7);
    }
  });
});
