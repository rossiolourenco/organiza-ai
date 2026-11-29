import { Api, ApiError, normalizeServer, request } from '../src/services/api';

const fetchMock = jest.fn();
beforeEach(() => { global.fetch = fetchMock; fetchMock.mockReset(); });
test('aceita IP legado e preserva HTTPS/porta explícita', () => {
  expect(normalizeServer('192.168.1.50')).toBe('http://192.168.1.50:8080');
  expect(normalizeServer('https://api.example.org/')).toBe('https://api.example.org');
  expect(normalizeServer('localhost:8088')).toBe('http://localhost:8088');
  expect(() => normalizeServer('https://user:pass@example.org')).toThrow();
  expect(() => normalizeServer('https://example.org/api')).toThrow();
});
test('envia credencial, preserva usuarioId e expira sessão em 401', async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
  const expired = jest.fn();
  const api = new Api({ id: 1, nome: 'Teste', email: 'test@demo.invalid', server: 'https://api.example.org', token: 'secret' }, expired);
  await expect(api.tasks()).rejects.toBeInstanceOf(ApiError);
  expect(expired).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith('https://api.example.org/api/tarefas?usuarioId=1',
    expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer secret' }) }));
});
test('erros de rede, 403 e servidor não viram sucesso', async () => {
  fetchMock.mockRejectedValueOnce(new Error('network'));
  await expect(request('https://api.example.org', '/tarefas')).rejects.toThrow('Sem conexão');
  fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({}) });
  await expect(request('https://api.example.org', '/tarefas')).rejects.toThrow('não tem acesso');
  fetchMock.mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ message: 'Prazo inválido' }) });
  await expect(request('https://api.example.org', '/tarefas')).rejects.toThrow('Prazo inválido');
});
test('DELETE 204 não tenta interpretar JSON', async () => {
  fetchMock.mockResolvedValue({ ok: true, status: 204 });
  await expect(request('https://api.example.org', '/tarefas/1', { method: 'DELETE' })).resolves.toBeUndefined();
});
test('lixeira e hábitos usam endpoints reais com método correto', async () => {
  fetchMock.mockImplementation(async () => ({ ok: true, status: 200, json: async () => [] }));
  const api = new Api({ id: 7, nome: 'Teste', email: 'test@demo.invalid', server: 'https://api.example.org', token: 'secret' }, jest.fn());
  await api.trash();
  expect(fetchMock).toHaveBeenLastCalledWith('https://api.example.org/api/tarefas/lixeira?usuarioId=7',
    expect.objectContaining({ method: 'GET' }));
  await api.restoreTask(3);
  expect(fetchMock).toHaveBeenLastCalledWith('https://api.example.org/api/tarefas/3/restaurar?usuarioId=7',
    expect.objectContaining({ method: 'POST' }));
  await api.purgeTask(3);
  expect(fetchMock).toHaveBeenLastCalledWith('https://api.example.org/api/tarefas/3/definitivo?usuarioId=7',
    expect.objectContaining({ method: 'DELETE' }));
  await api.setHabitRecord(5, '2026-11-18', true);
  expect(fetchMock).toHaveBeenLastCalledWith('https://api.example.org/api/habitos/5/registros?usuarioId=7',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ data: '2026-11-18' }) }));
  await api.setHabitRecord(5, '2026-11-18', false);
  expect(fetchMock).toHaveBeenLastCalledWith(
    'https://api.example.org/api/habitos/5/registros?data=2026-11-18&usuarioId=7',
    expect.objectContaining({ method: 'DELETE' }));
});
test('Problem Details: 4xx preenche code/campos sanitizados; 5xx não preenche', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: false, status: 400,
    json: async () => ({
      message: 'Confira os campos.',
      code: 'DADOS_INVALIDOS',
      errors: [
        { campo: 'valorCentavos', mensagem: 'Informe um valor maior que zero.' },
        { campo: '__proto__', mensagem: 'poluído' },
      ],
    }),
  });
  const erro400 = await request('https://api.example.org', '/tarefas').catch(e => e) as ApiError;
  expect(erro400).toBeInstanceOf(ApiError);
  expect(erro400.status).toBe(400);
  expect(erro400.code).toBe('DADOS_INVALIDOS');
  expect(erro400.campos?.['valorCentavos']).toBe('Informe um valor maior que zero.');
  expect(erro400.campos?.['__proto__']).toBeUndefined();
  expect(Object.getPrototypeOf(erro400.campos)).toBeNull();

  fetchMock.mockResolvedValueOnce({
    ok: false, status: 500,
    json: async () => ({ code: 'ERRO_INTERNO', errors: [{ campo: 'x', mensagem: 'stack trace' }] }),
  });
  const erro500 = await request('https://api.example.org', '/tarefas').catch(e => e) as ApiError;
  expect(erro500.code).toBeUndefined();
  expect(erro500.campos).toBeUndefined();
});
test('Problem Details: 400 sem errors[] deixa campos indefinido e mantém message', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: false, status: 400,
    json: async () => ({ message: 'Prazo inválido' }),
  });
  const erro = await request('https://api.example.org', '/tarefas').catch(e => e) as ApiError;
  expect(erro.message).toBe('Prazo inválido');
  expect(erro.code).toBeUndefined();
  expect(erro.campos).toBeUndefined();
});
test('5xx não expõe message/detail/errors do servidor (texto genérico)', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: false, status: 500,
    json: async () => ({
      message: 'NullPointerException em LancamentoService',
      detail: 'SQLState 23505 na tabela lancamentos',
      code: 'ERRO_INTERNO',
      errors: [{ campo: 'segredo', mensagem: 'stack trace' }],
    }),
  });
  const erro = await request('https://api.example.org', '/tarefas').catch(e => e) as ApiError;
  expect(erro.message).toBe('Não foi possível realizar a operação (HTTP 500).');
  expect(erro.message).not.toContain('NullPointer');
  expect(erro.message).not.toContain('SQL');
  expect(erro.code).toBeUndefined();
  expect(erro.campos).toBeUndefined();
});
test('4xx sanitiza e limita message (bidi/controles e 300 caracteres)', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: false, status: 400,
    json: async () => ({ message: '\u202EConfira\u0007  o\n valor\u202C' }),
  });
  const bidi = await request('https://api.example.org', '/tarefas').catch(e => e) as ApiError;
  expect(bidi.message).toBe('Confira o valor');

  fetchMock.mockResolvedValueOnce({
    ok: false, status: 400,
    json: async () => ({ message: 'a'.repeat(400) }),
  });
  const longa = await request('https://api.example.org', '/tarefas').catch(e => e) as ApiError;
  expect(longa.message.length).toBe(300);
});
test('4xx com message vazio cai no fallback genérico', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: false, status: 400,
    json: async () => ({ message: '   ' }),
  });
  const erro = await request('https://api.example.org', '/tarefas').catch(e => e) as ApiError;
  expect(erro.message).toBe('Não foi possível realizar a operação (HTTP 400).');
});
