import { ApiError } from '../src/services/api';
import {
  arquivarCategoria, atualizarCategoria, criarCategoria, desarquivarCategoria, excluirCategoria,
  lerCategorias, listarCategorias,
} from '../src/services/financas';
import {
  CategoriaFinanceira, CategoriaFinanceiraCriacao,
} from '../src/types/financas';

const SERVER = 'https://api.example.org';
const TOKEN = 'secret-token';

const categoria: CategoriaFinanceira = {
  id: 34,
  nome: 'Mercado',
  natureza: 'DESPESA',
  categoriaPaiId: 12,
  cor: '#DC2626',
  icone: 'utensils',
  arquivada: false,
  arquivadoEm: null,
  versao: 3,
  criadoEm: '2026-11-29T15:04:05.123456Z',
  atualizadoEm: '2026-11-29T15:04:05.123456Z',
};

const raiz: CategoriaFinanceira = {
  ...categoria,
  id: 12,
  nome: 'Alimentação',
  categoriaPaiId: null,
  icone: 'home',
};

const dados: CategoriaFinanceiraCriacao = {
  nome: 'Mercado',
  natureza: 'DESPESA',
  categoriaPaiId: 12,
  cor: '#DC2626',
  icone: 'utensils',
};

const fetchMock = jest.fn();
beforeEach(() => {
  global.fetch = fetchMock;
  fetchMock.mockReset();
});

function resposta(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body };
}

describe('listarCategorias', () => {
  it('usa GET com incluirArquivadas e Bearer, sem usuarioId', async () => {
    fetchMock.mockResolvedValue(resposta([raiz, categoria]));
    await expect(listarCategorias(SERVER, TOKEN, true)).resolves.toEqual([raiz, categoria]);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/categorias?incluirArquivadas=true');
    expect(url).not.toContain('usuarioId');
    expect(options).toMatchObject({
      headers: expect.objectContaining({ Authorization: `Bearer ${TOKEN}` }),
    });
  });

  it('omite arquivadas por padrão (incluirArquivadas=false)', async () => {
    fetchMock.mockResolvedValue(resposta([]));
    await listarCategorias(SERVER, TOKEN);
    expect(fetchMock.mock.calls[0][0])
      .toBe('https://api.example.org/api/financas/categorias?incluirArquivadas=false');
  });

  it('recusa corpo fora do contrato em vez de montar uma árvore errada', async () => {
    fetchMock.mockResolvedValue(resposta({ categorias: [] }));
    await expect(listarCategorias(SERVER, TOKEN))
      .rejects.toThrow('Resposta inesperada do servidor.');
    expect(() => lerCategorias(null)).toThrow('Resposta inesperada do servidor.');
  });

  it('valida cada item lido da API (id, nome, natureza, pai, cor/ícone, versão e timestamps)', () => {
    expect(lerCategorias([raiz, categoria])).toEqual([raiz, categoria]);
    expect(lerCategorias([{ ...categoria, arquivada: true,
      arquivadoEm: '2026-12-01T10:00:00Z' }])).toHaveLength(1);
    const invalidos: unknown[] = [
      null,
      'categoria',
      [],
      { ...categoria, id: 0 },
      { ...categoria, id: -1 },
      { ...categoria, id: 1.5 },
      { ...categoria, id: '34' },
      { ...categoria, nome: 42 },
      { ...categoria, nome: '' },
      { ...categoria, nome: 'Mercado\u202E' },
      { ...categoria, nome: 'x'.repeat(61) },
      { ...categoria, natureza: 'RECEITAS' },
      { ...categoria, natureza: 'toString' },
      { ...categoria, categoriaPaiId: 0 },
      { ...categoria, categoriaPaiId: -1 },
      { ...categoria, categoriaPaiId: 1.5 },
      { ...categoria, categoriaPaiId: '12' },
      { ...categoria, categoriaPaiId: 34 },
      { ...categoria, categoriaPaiId: undefined },
      { ...categoria, cor: 123 },
      { ...categoria, cor: 'red' },
      { ...categoria, cor: '#12345' },
      { ...categoria, icone: 123 },
      { ...categoria, icone: 'Utensils' },
      { ...categoria, arquivada: 'false' },
      { ...categoria, versao: '3' },
      { ...categoria, arquivadoEm: '2026-12-01' },
      { ...categoria, criadoEm: 'ontem' },
      { ...categoria, atualizadoEm: 123 },
    ];
    for (const invalido of invalidos) {
      expect(() => lerCategorias([categoria, invalido])).toThrow('Resposta inesperada do servidor.');
    }
  });

  it('propaga 409 com o código do Problem Details e 429 com Retry-After', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({
        message: 'Já existe uma categoria com esse nome neste nível.',
        code: 'CATEGORIA_DUPLICADA',
      }),
    });
    const conflito = await listarCategorias(SERVER, TOKEN).catch(erro => erro) as ApiError;
    expect(conflito).toBeInstanceOf(ApiError);
    expect(conflito.status).toBe(409);
    expect(conflito.code).toBe('CATEGORIA_DUPLICADA');
    expect(conflito.message).toContain('Já existe');

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: { get: (nome: string) => (nome === 'Retry-After' ? '42' : null) },
      json: async () => ({
        message: 'Muitas requisições. Aguarde e tente novamente.',
        code: 'MUITAS_REQUISICOES',
      }),
    });
    const limite = await listarCategorias(SERVER, TOKEN).catch(erro => erro) as ApiError;
    expect(limite.retryAfterSegundos).toBe(42);
    expect(limite.code).toBe('MUITAS_REQUISICOES');
  });
});

describe('criarCategoria', () => {
  it('envia POST com Idempotency-Key e o corpo do contrato', async () => {
    fetchMock.mockResolvedValue(resposta(categoria, 201));
    await expect(criarCategoria(SERVER, TOKEN, dados, 'chave-1')).resolves.toEqual(categoria);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/categorias');
    expect(options).toMatchObject({
      method: 'POST',
      headers: expect.objectContaining({
        Authorization: `Bearer ${TOKEN}`, 'Idempotency-Key': 'chave-1',
      }),
      body: JSON.stringify(dados),
    });
    expect(JSON.parse(options.body)).toEqual(dados);
  });

  it('cria raiz sem categoriaPaiId quando o campo é nulo', async () => {
    fetchMock.mockResolvedValue(resposta(raiz, 201));
    await criarCategoria(SERVER, TOKEN, { ...dados, categoriaPaiId: null }, 'chave-1');
    const corpo = JSON.parse(fetchMock.mock.calls[0][1].body) as Record<string, unknown>;
    expect(corpo.categoriaPaiId).toBeNull();
    expect(corpo.natureza).toBe('DESPESA');
  });

  it('recusa chave vazia antes de chamar a API', () => {
    expect(() => criarCategoria(SERVER, TOKEN, dados, '  '))
      .toThrow('Chave de idempotência ausente.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('propaga 422 CHAVE_IDEMPOTENCIA_REUTILIZADA e 409 CATEGORIA_DUPLICADA', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 422,
      json: async () => ({ code: 'CHAVE_IDEMPOTENCIA_REUTILIZADA', message: 'Conteúdo diferente.' }),
    });
    const chave = await criarCategoria(SERVER, TOKEN, dados, 'chave-1')
      .catch(e => e) as ApiError;
    expect(chave.status).toBe(422);
    expect(chave.code).toBe('CHAVE_IDEMPOTENCIA_REUTILIZADA');

    fetchMock.mockResolvedValueOnce({
      ok: false, status: 409,
      json: async () => ({ code: 'CATEGORIA_DUPLICADA', message: 'Já existe.' }),
    });
    const duplicada = await criarCategoria(SERVER, TOKEN, dados, 'chave-1')
      .catch(e => e) as ApiError;
    expect(duplicada.status).toBe(409);
    expect(duplicada.code).toBe('CATEGORIA_DUPLICADA');
  });
});

describe('atualizarCategoria', () => {
  it('envia PUT só com nome/cor/ícone e a versao lida', async () => {
    fetchMock.mockResolvedValue(resposta({ ...categoria, versao: 4 }));
    await atualizarCategoria(SERVER, TOKEN, 34,
      { nome: 'Supermercado', cor: null, icone: 'utensils', versao: 3 });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.org/api/financas/categorias/34');
    expect(options.method).toBe('PUT');
    expect(options.headers).not.toHaveProperty('Idempotency-Key');
    const corpo = JSON.parse(options.body) as Record<string, unknown>;
    expect(corpo).toEqual({ nome: 'Supermercado', cor: null, icone: 'utensils', versao: 3 });
    expect(corpo).not.toHaveProperty('natureza');
    expect(corpo).not.toHaveProperty('categoriaPaiId');
  });

  it('propaga 409 CATEGORIA_ARQUIVADA, 409 CONFLITO_CONCORRENCIA e 404', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 409,
      json: async () => ({ code: 'CATEGORIA_ARQUIVADA', message: 'Categoria arquivada.' }),
    });
    const arquivada = await atualizarCategoria(SERVER, TOKEN, 34,
      { nome: 'X', cor: null, icone: null, versao: 3 }).catch(e => e) as ApiError;
    expect(arquivada.code).toBe('CATEGORIA_ARQUIVADA');

    fetchMock.mockResolvedValueOnce({
      ok: false, status: 409,
      json: async () => ({ code: 'CONFLITO_CONCORRENCIA', message: 'Conflito.' }),
    });
    const conflito = await atualizarCategoria(SERVER, TOKEN, 34,
      { nome: 'X', cor: null, icone: null, versao: 3 }).catch(e => e) as ApiError;
    expect(conflito.code).toBe('CONFLITO_CONCORRENCIA');

    fetchMock.mockResolvedValueOnce({
      ok: false, status: 404,
      json: async () => ({ code: 'NAO_ENCONTRADO', message: 'Não encontrado.' }),
    });
    const inexistente = await atualizarCategoria(SERVER, TOKEN, 34,
      { nome: 'X', cor: null, icone: null, versao: 3 }).catch(e => e) as ApiError;
    expect(inexistente.status).toBe(404);
  });
});

describe('arquivar/desarquivar/excluir categoria', () => {
  it('usa POST nos sub-recursos e não manda corpo', async () => {
    fetchMock.mockResolvedValue(resposta({ ...categoria, arquivada: true }));
    await arquivarCategoria(SERVER, TOKEN, 34);
    expect(fetchMock.mock.calls[0][0])
      .toBe('https://api.example.org/api/financas/categorias/34/arquivar');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST' });
    expect(fetchMock.mock.calls[0][1].body).toBeUndefined();
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key');

    await desarquivarCategoria(SERVER, TOKEN, 34);
    expect(fetchMock.mock.calls[1][0])
      .toBe('https://api.example.org/api/financas/categorias/34/desarquivar');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST' });
    expect(fetchMock.mock.calls[1][1].headers).not.toHaveProperty('Idempotency-Key');
  });

  it('exclui com DELETE e aceita 204', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 204 });
    await expect(excluirCategoria(SERVER, TOKEN, 34)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.example.org/api/financas/categorias/34');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'DELETE' });
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key');
  });

  it('propaga 409 CATEGORIA_COM_SUBCATEGORIAS na exclusão', async () => {
    fetchMock.mockResolvedValue({
      ok: false, status: 409,
      json: async () => ({
        code: 'CATEGORIA_COM_SUBCATEGORIAS',
        message: 'Exclua ou arquive as subcategorias antes.',
      }),
    });
    const erro = await excluirCategoria(SERVER, TOKEN, 34).catch(e => e) as ApiError;
    expect(erro.status).toBe(409);
    expect(erro.code).toBe('CATEGORIA_COM_SUBCATEGORIAS');
  });
});

describe('guarda de id das escritas de categoria', () => {
  it('recusa id fora do contrato antes de chamar a API', () => {
    const dados = { nome: 'Mercado', cor: null, icone: null, versao: 0 };
    for (const id of [0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => atualizarCategoria(SERVER, TOKEN, id, dados))
        .toThrow('Identificador inválido.');
      expect(() => arquivarCategoria(SERVER, TOKEN, id)).toThrow('Identificador inválido.');
      expect(() => desarquivarCategoria(SERVER, TOKEN, id)).toThrow('Identificador inválido.');
      expect(() => excluirCategoria(SERVER, TOKEN, id)).toThrow('Identificador inválido.');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
