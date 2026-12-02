import { ApiError } from '../src/services/api';
import {
  lerResumo, MAX_DESPESAS_POR_CATEGORIA, MAX_PROXIMAS_CONTAS, resumo,
} from '../src/services/financas';
import { ResumoFinanceiro } from '../src/types/financas';

const SERVER = 'https://api.example.org';
const TOKEN = 'secret-token';

/** Corpo do exemplo do §8 da spec, com listas preenchidas. */
const respostaValida: ResumoFinanceiro = {
  hoje: '2026-11-29',
  mesInicio: '2026-11-01',
  mesFim: '2026-11-30',
  moeda: 'BRL',
  saldoTotalCentavos: 120000,
  saldoArquivadasCentavos: 21000,
  saldoPrevistoFimMesCentavos: 115000,
  receitasMesCentavos: 30000,
  despesasMesCentavos: 15000,
  resultadoMesCentavos: 99999,
  despesasPorCategoria: [
    { categoriaId: 7, nome: 'Moradia', cor: '#AABBCC', centavos: 10000 },
    { categoriaId: 9, nome: 'Alimentação', cor: null, centavos: 5000 },
  ],
  proximasContas: [
    {
      id: 91,
      tipo: 'DESPESA',
      descricao: 'Aluguel',
      valorCentavos: 5000,
      moeda: 'BRL',
      data: '2026-11-30',
      contaId: 12,
      contaNome: 'Corrente',
      categoriaId: 8,
      categoriaNome: 'Aluguel',
    },
  ],
};

const fetchMock = jest.fn();
beforeEach(() => {
  global.fetch = fetchMock;
  fetchMock.mockReset();
});

function resposta(body: unknown, status = 200, headers?: { get: (nome: string) => string | null }) {
  return { ok: status < 400, status, headers, json: async () => body };
}

describe('resumo (GET /api/financas/resumo)', () => {
  it('usa GET sem query/corpo, com Bearer e sem Idempotency-Key', async () => {
    fetchMock.mockResolvedValue(resposta(respostaValida));

    await expect(resumo(SERVER, TOKEN)).resolves.toEqual(respostaValida);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/resumo');
    expect(url).not.toContain('?');
    expect(url).not.toContain('usuarioId');
    expect(url).not.toContain('espacoId');
    expect(options).toMatchObject({
      headers: expect.objectContaining({ Authorization: `Bearer ${TOKEN}` }),
    });
    expect(options.headers).not.toHaveProperty('Idempotency-Key');
    expect(options.body).toBeUndefined();
    expect(options.method).toBeUndefined();
  });

  it('lê os valores do corpo sem somar, subtrair ou recalcular (ADR-0003)', async () => {
    // Totais de propósito incoerentes entre si: o servidor é a autoridade.
    const incoerente: ResumoFinanceiro = {
      ...respostaValida,
      saldoTotalCentavos: 777777,
      saldoArquivadasCentavos: -500,
      saldoPrevistoFimMesCentavos: 123,
      receitasMesCentavos: 0,
      despesasMesCentavos: 0,
      resultadoMesCentavos: -2500,
    };
    fetchMock.mockResolvedValue(resposta(incoerente));

    const lido = await resumo(SERVER, TOKEN);

    expect(lido.saldoTotalCentavos).toBe(777777);
    expect(lido.saldoArquivadasCentavos).toBe(-500);
    expect(lido.saldoPrevistoFimMesCentavos).toBe(123);
    expect(lido.resultadoMesCentavos).toBe(-2500);
    expect(lido.despesasPorCategoria[0].centavos).toBe(10000);
  });

  it('aceita negativos onde o contrato permite (saldo, previsto e resultado)', () => {
    const negativo: ResumoFinanceiro = {
      ...respostaValida,
      saldoTotalCentavos: -1,
      saldoArquivadasCentavos: -2,
      saldoPrevistoFimMesCentavos: -3,
      resultadoMesCentavos: -4,
    };
    expect(lerResumo(negativo)).toEqual(negativo);
  });

  it('normaliza ids/nomes/cor opcionais para null (null explicito ou chave ausente)', () => {
    const semOpcionais = {
      ...respostaValida,
      despesasPorCategoria: [{ categoriaId: 7, nome: 'Moradia', centavos: 10000 }],
      proximasContas: [{
        id: 91, tipo: 'RECEITA', descricao: 'Freela', valorCentavos: 5000, moeda: 'BRL',
        data: '2026-11-30', contaId: null, contaNome: null,
      }],
    };
    const lido = lerResumo(semOpcionais);
    expect(lido.despesasPorCategoria[0]).toEqual({
      categoriaId: 7, nome: 'Moradia', cor: null, centavos: 10000,
    });
    expect(lido.proximasContas[0]).toEqual({
      id: 91, tipo: 'RECEITA', descricao: 'Freela', valorCentavos: 5000, moeda: 'BRL',
      data: '2026-11-30', contaId: null, contaNome: null, categoriaId: null, categoriaNome: null,
    });
  });

  it('respeita os tetos do contrato: 10 proximas e 1.000 categorias', () => {
    const proximas = Array.from({ length: MAX_PROXIMAS_CONTAS },
      (_, indice) => ({ ...respostaValida.proximasContas[0], id: indice + 1 }));
    const categorias = Array.from({ length: MAX_DESPESAS_POR_CATEGORIA },
      (_, indice) => ({ ...respostaValida.despesasPorCategoria[0], categoriaId: indice + 1 }));
    expect(lerResumo({ ...respostaValida, proximasContas: proximas, despesasPorCategoria: categorias })
      .proximasContas).toHaveLength(MAX_PROXIMAS_CONTAS);

    expect(() => lerResumo({
      ...respostaValida,
      proximasContas: [...proximas, { ...respostaValida.proximasContas[0], id: 99 }],
    })).toThrow('Resposta inesperada do servidor.');
    expect(() => lerResumo({
      ...respostaValida,
      despesasPorCategoria: [...categorias,
        { ...respostaValida.despesasPorCategoria[0], categoriaId: 1001 }],
    })).toThrow('Resposta inesperada do servidor.');
  });

  it('recusa a resposta inteira quando o envelope sai do contrato', () => {
    const invalidos: unknown[] = [
      null,
      'resumo',
      [],
      { ...respostaValida, hoje: null },
      { ...respostaValida, hoje: '29/11/2026' },
      { ...respostaValida, hoje: '2026-02-30' },
      { ...respostaValida, mesInicio: '2026-13-01' },
      { ...respostaValida, mesFim: undefined },
      { ...respostaValida, moeda: null },
      { ...respostaValida, moeda: 'brl' },
      { ...respostaValida, moeda: 'JPY' },
      { ...respostaValida, saldoTotalCentavos: '120000' },
      { ...respostaValida, saldoTotalCentavos: 12.5 },
      { ...respostaValida, saldoTotalCentavos: Number.MAX_SAFE_INTEGER + 1 },
      { ...respostaValida, saldoArquivadasCentavos: null },
      { ...respostaValida, saldoPrevistoFimMesCentavos: undefined },
      { ...respostaValida, receitasMesCentavos: -1 },
      { ...respostaValida, despesasMesCentavos: -1 },
      { ...respostaValida, despesasMesCentavos: 15.5 },
      { ...respostaValida, resultadoMesCentavos: '0' },
      { ...respostaValida, resultadoMesCentavos: Number.MAX_SAFE_INTEGER + 1 },
      { ...respostaValida, despesasPorCategoria: null },
      { ...respostaValida, despesasPorCategoria: 'Moradia' },
      { ...respostaValida, proximasContas: null },
      { ...respostaValida, proximasContas: {} },
    ];
    for (const invalido of invalidos) {
      expect(() => lerResumo(invalido)).toThrow('Resposta inesperada do servidor.');
    }
  });

  it('recusa a resposta inteira quando um item de despesasPorCategoria sai do contrato', () => {
    const item = respostaValida.despesasPorCategoria[0];
    const invalidos: unknown[] = [
      { ...respostaValida, despesasPorCategoria: [null] },
      { ...respostaValida, despesasPorCategoria: [{ ...item, categoriaId: 0 }] },
      { ...respostaValida, despesasPorCategoria: [{ ...item, categoriaId: 1.5 }] },
      { ...respostaValida, despesasPorCategoria: [{ ...item, categoriaId: '7' }] },
      { ...respostaValida, despesasPorCategoria: [{ ...item, nome: 42 }] },
      { ...respostaValida, despesasPorCategoria: [{ ...item, cor: 'red' }] },
      { ...respostaValida, despesasPorCategoria: [{ ...item, cor: 12 }] },
      { ...respostaValida, despesasPorCategoria: [{ ...item, cor: '#AABBCCDD' }] },
      { ...respostaValida, despesasPorCategoria: [{ ...item, centavos: -1 }] },
      { ...respostaValida, despesasPorCategoria: [{ ...item, centavos: 12.5 }] },
      { ...respostaValida, despesasPorCategoria: [{ ...item, centavos: Number.MAX_SAFE_INTEGER + 1 }] },
    ];
    for (const invalido of invalidos) {
      expect(() => lerResumo(invalido)).toThrow('Resposta inesperada do servidor.');
    }
  });

  it('recusa a resposta inteira quando uma proxima conta sai do contrato', () => {
    const item = respostaValida.proximasContas[0];
    const comItem = (campos: Record<string, unknown>) =>
      ({ ...respostaValida, proximasContas: [{ ...item, ...campos }] });
    const invalidos: unknown[] = [
      { ...respostaValida, proximasContas: [null] },
      { ...respostaValida, proximasContas: ['Aluguel'] },
      comItem({ id: 0 }),
      comItem({ id: 1.5 }),
      comItem({ id: '91' }),
      comItem({ tipo: 'TRANSFERENCIA' }),
      comItem({ tipo: 'AJUSTE' }),
      comItem({ tipo: null }),
      comItem({ descricao: 42 }),
      comItem({ valorCentavos: 0 }),
      comItem({ valorCentavos: -5000 }),
      comItem({ valorCentavos: 12.5 }),
      comItem({ valorCentavos: 10_000_000_000_001 }),
      comItem({ moeda: 'JPY' }),
      comItem({ moeda: null }),
      comItem({ data: '30/11/2026' }),
      comItem({ data: '2026-02-30' }),
      comItem({ contaId: 0 }),
      comItem({ contaId: '12' }),
      comItem({ contaNome: 42 }),
      comItem({ categoriaId: -1 }),
      comItem({ categoriaNome: 42 }),
    ];
    for (const invalido of invalidos) {
      expect(() => lerResumo(invalido)).toThrow('Resposta inesperada do servidor.');
    }
  });

  it('recusa texto do servidor sem o endurecimento da borda (controles/bidi/limite) — D110', () => {
    const despesa = respostaValida.despesasPorCategoria[0];
    const proxima = respostaValida.proximasContas[0];
    const invalidos: unknown[] = [
      { ...respostaValida, despesasPorCategoria: [{ ...despesa, nome: 'Moradia\u202E' }] },
      { ...respostaValida, despesasPorCategoria: [{ ...despesa, nome: 'M'.repeat(81) }] },
      { ...respostaValida, despesasPorCategoria: [{ ...despesa, nome: '<b>Moradia</b>' }] },
      { ...respostaValida, proximasContas: [{ ...proxima, descricao: 'Aluguel\u202E' }] },
      { ...respostaValida, proximasContas: [{ ...proxima, descricao: 'A'.repeat(201) }] },
      { ...respostaValida, proximasContas: [{ ...proxima, contaNome: 'Corrente\u0007' }] },
      { ...respostaValida, proximasContas: [{ ...proxima, contaNome: 'C'.repeat(81) }] },
      { ...respostaValida, proximasContas: [{ ...proxima, categoriaNome: 'Aluguel<b>' }] },
      { ...respostaValida, proximasContas: [{ ...proxima, categoriaNome: 'A'.repeat(81) }] },
    ];
    for (const invalido of invalidos) {
      expect(() => lerResumo(invalido)).toThrow('Resposta inesperada do servidor.');
    }
    // Os limites do contrato seguem aceitos (80/200).
    expect(lerResumo({
      ...respostaValida,
      despesasPorCategoria: [{ ...despesa, nome: 'M'.repeat(80) }],
      proximasContas: [{ ...proxima, descricao: 'A'.repeat(200) }],
    }).proximasContas[0].descricao).toHaveLength(200);
  });

  it('recusa moeda do item diferente da do envelope (D111)', () => {
    const item = respostaValida.proximasContas[0];
    expect(() => lerResumo({
      ...respostaValida,
      moeda: 'BRL',
      proximasContas: [{ ...item, moeda: 'USD' }],
    })).toThrow('Resposta inesperada do servidor.');
    // O mesmo item com a moeda do envelope continua aceito, sem conversão/reescrita.
    expect(lerResumo(respostaValida).proximasContas[0].moeda).toBe('BRL');
  });

  it('propaga 401 e corpo fora do contrato como erro (Problem Details sanitizado)', async () => {
    fetchMock.mockResolvedValueOnce(resposta({ code: 'NAO_AUTENTICADO' }, 401));
    const semSessao = await resumo(SERVER, TOKEN).catch(erro => erro) as ApiError;
    expect(semSessao).toBeInstanceOf(ApiError);
    expect(semSessao.status).toBe(401);

    fetchMock.mockResolvedValueOnce(resposta({ code: 'ERRO_INTERNO' }, 500));
    const interno = await resumo(SERVER, TOKEN).catch(erro => erro) as ApiError;
    expect(interno).toBeInstanceOf(ApiError);
    expect(interno.status).toBe(500);

    fetchMock.mockResolvedValue(resposta({ ...respostaValida, hoje: '29/11/2026' }));
    await expect(resumo(SERVER, TOKEN)).rejects.toThrow('Resposta inesperada do servidor.');
  });
});
