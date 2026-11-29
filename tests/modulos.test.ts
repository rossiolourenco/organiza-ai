import { lerModulos, modulos } from '../src/services/financas';

describe('lerModulos (falha fechada)', () => {
  it('lê apenas booleanos e ignora chaves futuras', () => {
    expect(lerModulos({ tarefas: true, financas: true })).toEqual({ tarefas: true, financas: true });
    expect(lerModulos({ tarefas: true, financas: false })).toEqual({ tarefas: true, financas: false });
    expect(lerModulos({ tarefas: true, financas: true, futuro: 1 })).toEqual({ tarefas: true, financas: true });
  });

  it('corpo ausente, não-objeto ou financas não booleano vale false', () => {
    expect(lerModulos(null)).toEqual({ tarefas: false, financas: false });
    expect(lerModulos(undefined)).toEqual({ tarefas: false, financas: false });
    expect(lerModulos([])).toEqual({ tarefas: false, financas: false });
    expect(lerModulos('x')).toEqual({ tarefas: false, financas: false });
    expect(lerModulos({ tarefas: true })).toEqual({ tarefas: true, financas: false });
    expect(lerModulos({ tarefas: true, financas: 'true' })).toEqual({ tarefas: true, financas: false });
    expect(lerModulos({ tarefas: true, financas: 1 })).toEqual({ tarefas: true, financas: false });
  });
});

describe('modulos (GET /api/modulos)', () => {
  const fetchMock = jest.fn();
  beforeEach(() => { global.fetch = fetchMock; fetchMock.mockReset(); });

  it('chama com Bearer e sem usuarioId (contrato §8)', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ tarefas: true, financas: true }) });
    await expect(modulos('https://api.example.org', 'secret')).resolves.toEqual({ tarefas: true, financas: true });
    expect(fetchMock).toHaveBeenCalledWith('https://api.example.org/api/modulos',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer secret' }),
      }));
  });

  it('5xx e erro de rede propagam (falha fechada no chamador)', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    await expect(modulos('https://api.example.org', 'secret')).rejects.toThrow();
    fetchMock.mockRejectedValueOnce(new Error('network'));
    await expect(modulos('https://api.example.org', 'secret')).rejects.toThrow('Sem conexão');
  });

  it('timeout de 5 s encerra com falha (não pendura)', async () => {
    jest.useFakeTimers();
    try {
      const abortError = Object.assign(new Error('Aborted'), { name: 'AbortError' });
      fetchMock.mockImplementation((_url: string, opts: RequestInit) => new Promise((_resolve, reject) => {
        opts.signal?.addEventListener('abort', () => reject(abortError));
      }));
      const promise = modulos('https://api.example.org', 'secret');
      const assertion = expect(promise).rejects.toThrow('demorou para responder');
      jest.advanceTimersByTime(5000);
      await assertion;
    } finally {
      jest.useRealTimers();
    }
  });
});
