import { ApiError } from '../src/services/api';
import { lerSaldos, saldos } from '../src/services/financas';
import { SaldosDoEspaco } from '../src/types/financas';

const SERVER = 'https://api.example.org';
const TOKEN = 'secret-token';

const respostaValida: SaldosDoEspaco = {
  hoje: '2026-11-29',
  data: '2026-12-31',
  moeda: 'BRL',
  contas: [
    {
      contaId: 12,
      nome: 'Corrente',
      tipo: 'CORRENTE',
      moeda: 'BRL',
      arquivada: false,
      saldoInicialCentavos: 100000,
      dataSaldoInicial: '2026-01-01',
      saldoRealizadoCentavos: 124900,
      saldoPrevistoCentavos: 104900,
    },
  ],
  totalRealizadoCentavos: 124900,
  totalPrevistoCentavos: 104900,
};

const fetchMock = jest.fn();
beforeEach(() => {
  global.fetch = fetchMock;
  fetchMock.mockReset();
});

function resposta(body: unknown, status = 200, headers?: { get: (nome: string) => string | null }) {
  return { ok: status < 400, status, headers, json: async () => body };
}

describe('saldos (GET /api/financas/saldos)', () => {
  it('primeira carga omite data e envia só incluirArquivadas, com Bearer e sem Idempotency-Key', async () => {
    fetchMock.mockResolvedValue(resposta(respostaValida));

    await expect(saldos(SERVER, TOKEN)).resolves.toEqual(respostaValida);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/saldos?incluirArquivadas=false');
    expect(url).not.toContain('data=');
    expect(url).not.toContain('usuarioId');
    expect(options).toMatchObject({
      headers: expect.objectContaining({ Authorization: `Bearer ${TOKEN}` }),
    });
    expect(options.headers).not.toHaveProperty('Idempotency-Key');
    expect(options.body).toBeUndefined();
  });

  it('aplica data de calendário e incluirArquivadas na query', async () => {
    fetchMock.mockResolvedValue(resposta(respostaValida));

    await saldos(SERVER, TOKEN, { data: '2026-12-31', incluirArquivadas: true });

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.example.org/api/financas/saldos?incluirArquivadas=true&data=2026-12-31');
  });

  it('data vazia/nula volta a usar o "hoje" do servidor', async () => {
    fetchMock.mockResolvedValue(resposta(respostaValida));

    await saldos(SERVER, TOKEN, { data: '', incluirArquivadas: false });
    await saldos(SERVER, TOKEN, { data: null });

    expect(fetchMock.mock.calls[0][0])
      .toBe('https://api.example.org/api/financas/saldos?incluirArquivadas=false');
    expect(fetchMock.mock.calls[1][0])
      .toBe('https://api.example.org/api/financas/saldos?incluirArquivadas=false');
  });

  it('recusa data fora do contrato antes de chamar a API', async () => {
    await expect(saldos(SERVER, TOKEN, { data: '31/12/2026' })).rejects.toThrow('Data inválida.');
    await expect(saldos(SERVER, TOKEN, { data: '2026-02-30' })).rejects.toThrow('Data inválida.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lê os totais do corpo, sem somar as contas no cliente', async () => {
    const incoerente: SaldosDoEspaco = {
      ...respostaValida,
      totalRealizadoCentavos: 999999,
      totalPrevistoCentavos: -1,
    };
    fetchMock.mockResolvedValue(resposta(incoerente));

    const lido = await saldos(SERVER, TOKEN, { data: '2026-12-31' });

    expect(lido.totalRealizadoCentavos).toBe(999999);
    expect(lido.totalPrevistoCentavos).toBe(-1);
    expect(lido.contas[0].saldoRealizadoCentavos).toBe(124900);
  });

  it('recusa a resposta inteira quando o envelope ou um item sai do contrato', () => {
    const conta = respostaValida.contas[0];
    const invalidos: unknown[] = [
      null,
      'saldos',
      [],
      { ...respostaValida, hoje: '29/11/2026' },
      { ...respostaValida, hoje: '2026-02-30' },
      { ...respostaValida, data: '2026-12-31T00:00:00Z' },
      { ...respostaValida, moeda: null },
      { ...respostaValida, moeda: 'brl' },
      { ...respostaValida, contas: null },
      { ...respostaValida, contas: [null] },
      { ...respostaValida, contas: [{ ...conta, contaId: 0 }] },
      { ...respostaValida, contas: [{ ...conta, contaId: 1.5 }] },
      { ...respostaValida, contas: [{ ...conta, contaId: '12' }] },
      { ...respostaValida, contas: [{ ...conta, nome: 42 }] },
      { ...respostaValida, contas: [{ ...conta, tipo: 'BANCO' }] },
      { ...respostaValida, contas: [{ ...conta, moeda: 'BRLX' }] },
      { ...respostaValida, contas: [{ ...conta, moeda: 'JPY' }] },
      { ...respostaValida, contas: [{ ...conta, arquivada: 'false' }] },
      { ...respostaValida, contas: [{ ...conta, saldoInicialCentavos: 12.5 }] },
      { ...respostaValida, contas: [{ ...conta, dataSaldoInicial: '2026-02-30' }] },
      { ...respostaValida, contas: [{ ...conta, saldoRealizadoCentavos: '124900' }] },
      { ...respostaValida, contas: [{ ...conta, saldoPrevistoCentavos: Number.MAX_SAFE_INTEGER + 1 }] },
      { ...respostaValida, totalRealizadoCentavos: 12.5 },
      { ...respostaValida, totalPrevistoCentavos: '0' },
      { ...respostaValida, totalRealizadoCentavos: Number.MAX_SAFE_INTEGER + 1 },
    ];
    for (const invalido of invalidos) {
      expect(() => lerSaldos(invalido)).toThrow('Resposta inesperada do servidor.');
    }
  });

  it('aceita saldo inicial/realizado/previsto negativos (RN-010)', () => {
    const negativo: SaldosDoEspaco = {
      ...respostaValida,
      contas: [{ ...respostaValida.contas[0], saldoInicialCentavos: -5000, saldoRealizadoCentavos: -500 }],
      totalRealizadoCentavos: -500,
      totalPrevistoCentavos: -500,
    };
    expect(lerSaldos(negativo)).toEqual(negativo);
  });

  it('propaga 400 VALOR_INVALIDO com errors[data] e 401 como ApiError', async () => {
    fetchMock.mockResolvedValueOnce(resposta({
      code: 'VALOR_INVALIDO',
      message: 'Data inválida. Use AAAA-MM-DD.',
      errors: [{ campo: 'data', mensagem: 'Data inválida. Use AAAA-MM-DD.' }],
    }, 400));
    const invalido = await saldos(SERVER, TOKEN, { data: '2026-12-31' }).catch(erro => erro) as ApiError;
    expect(invalido).toBeInstanceOf(ApiError);
    expect(invalido.status).toBe(400);
    expect(invalido.code).toBe('VALOR_INVALIDO');
    expect(invalido.campos).toEqual({ data: 'Data inválida. Use AAAA-MM-DD.' });

    fetchMock.mockResolvedValueOnce(resposta({ code: 'NAO_AUTENTICADO' }, 401));
    const semSessao = await saldos(SERVER, TOKEN).catch(erro => erro) as ApiError;
    expect(semSessao).toBeInstanceOf(ApiError);
    expect(semSessao.status).toBe(401);
  });

  it('corpo fora do contrato vira erro genérico (sem detalhe cru)', async () => {
    fetchMock.mockResolvedValue(resposta({ totalRealizadoCentavos: '0' }));
    await expect(saldos(SERVER, TOKEN)).rejects.toThrow('Resposta inesperada do servidor.');
  });
});
