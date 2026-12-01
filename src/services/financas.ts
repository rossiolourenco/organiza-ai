import { request } from './api';
import { dataApiValida } from '../domain/financas/data';
import { tipoContaValido } from '../domain/financas/contas';
import {
  categoriaPaiIdValido, corCategoriaValida, iconeCategoriaValido, naturezaCategoriaValida,
} from '../domain/financas/categorias';
import { moedaValida } from '../domain/financas/dinheiro';
import {
  CategoriaFinanceira,
  CategoriaFinanceiraAtualizacao,
  CategoriaFinanceiraCriacao,
  ContaFinanceira,
  ContaFinanceiraAtualizacao,
  ContaFinanceiraCriacao,
} from '../types/financas';

export interface ModulosResposta {
  tarefas: boolean;
  financas: boolean;
}

/**
 * Lê o corpo de `GET /api/modulos` e devolve apenas os módulos anunciados.
 * Falha fechada (RC-02): corpo ausente, não-objeto ou com `financas` não booleano
 * vale `false`. Chaves futuras são ignoradas.
 */
export function lerModulos(body: unknown): ModulosResposta {
  const objeto = body && typeof body === 'object' && !Array.isArray(body)
    ? body as Record<string, unknown> : {};
  return { tarefas: objeto.tarefas === true, financas: objeto.financas === true };
}

/**
 * `GET /api/modulos` autenticado (Bearer, sem `usuarioId` — contrato §8 da spec F0-T04).
 * Erros (rede, 5xx, 401, timeout) propagam para o chamador, que trata como falha fechada.
 * Timeout de 5 s (RNF da spec), via `request`.
 */
export function modulos(server: string, token: string): Promise<ModulosResposta> {
  return request<unknown>(server, '/modulos', {}, token, 5000).then(lerModulos);
}

const CONTAS = '/financas/contas';

/**
 * Caminho de um recurso financeiro por id.
 *
 * O `id` vem da resposta da API e é interpolado nas URLs de escrita; um valor fora do contrato
 * (não inteiro, zero, negativo ou acima do inteiro seguro) é recusado **antes** de qualquer `fetch`
 * (defesa em profundidade — a lista já valida cada item). A mensagem é genérica e nunca exibida crua.
 */
function caminhoFinanceiro(base: string, id: number): string {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Identificador inválido.');
  return `${base}/${id}`;
}

function caminhoConta(id: number): string {
  return caminhoFinanceiro(CONTAS, id);
}

/** `criadoEm`/`atualizadoEm`/`arquivadoEm` chegam como timestamp ISO (ex.: `2026-11-29T15:04:05.123456Z`). */
const DATA_HORA_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function dataHoraIsoValida(valor: unknown): valor is string {
  return typeof valor === 'string' && DATA_HORA_ISO.test(valor);
}

/**
 * Confere o item de conta antes de a resposta virar lista na tela.
 *
 * O `id` é interpolado nas URLs de escrita e o `tipo` indexa rótulos; um campo com tipo errado poderia
 * montar uma URL estranha ou quebrar a linha. Só o que a tela lê é validado: `id` seguro e positivo,
 * `tipo` do contrato, `nome` string, centavos inteiros seguros, data de calendário, `moeda` ISO 4217 de
 * 2 casas (mesma regra de `moedaValida`), `cor`/`icone`, `arquivada`, `versao` e os timestamps ISO
 * (`arquivadoEm` nulo quando ativa). O servidor continua sendo a autoridade do conteúdo.
 */
function contaValida(item: unknown): item is ContaFinanceira {
  if (typeof item !== 'object' || item === null) return false;
  const conta = item as Partial<ContaFinanceira>;
  return typeof conta.id === 'number' && Number.isSafeInteger(conta.id) && conta.id > 0
    && typeof conta.nome === 'string'
    && tipoContaValido(conta.tipo)
    && typeof conta.saldoInicialCentavos === 'number'
    && Number.isSafeInteger(conta.saldoInicialCentavos)
    && dataApiValida(conta.dataSaldoInicial)
    && moedaValida(conta.moeda)
    && (conta.cor === null || typeof conta.cor === 'string')
    && (conta.icone === null || typeof conta.icone === 'string')
    && typeof conta.arquivada === 'boolean'
    && (conta.arquivadoEm === null || dataHoraIsoValida(conta.arquivadoEm))
    && dataHoraIsoValida(conta.criadoEm)
    && dataHoraIsoValida(conta.atualizadoEm)
    && typeof conta.versao === 'number' && Number.isSafeInteger(conta.versao);
}

/**
 * Lê o corpo de `GET /api/financas/contas` e recusa a lista inteira se algum item estiver fora do
 * contrato (mensagem genérica + "Tentar novamente" na tela, em vez de esconder a conta ou quebrar a
 * renderização).
 */
export function lerContas(body: unknown): ContaFinanceira[] {
  if (!Array.isArray(body)) throw new Error('Resposta inesperada do servidor.');
  const contas = body.filter(contaValida);
  if (contas.length !== body.length) throw new Error('Resposta inesperada do servidor.');
  return contas;
}

/**
 * `GET /api/financas/contas` — ativas por padrão; `incluirArquivadas=true` inclui as arquivadas (RF-03).
 *
 * Nenhum id de espaço/usuário vai no request: o servidor o deriva da sessão (RC-02).
 */
export function listarContas(
  server: string,
  token: string,
  incluirArquivadas = false,
): Promise<ContaFinanceira[]> {
  return request<unknown>(
    server,
    `${CONTAS}?incluirArquivadas=${incluirArquivadas ? 'true' : 'false'}`,
    {},
    token,
  ).then(lerContas);
}

/**
 * `POST /api/financas/contas` com `Idempotency-Key` (RN-100). Repetir a mesma chave com o mesmo payload
 * devolve o mesmo 201/corpo/`Location` sem criar de novo; por isso a tela reusa a chave na retentativa.
 */
export function criarConta(
  server: string,
  token: string,
  dados: ContaFinanceiraCriacao,
  idempotencyKey: string,
): Promise<ContaFinanceira> {
  if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) {
    throw new Error('Chave de idempotência ausente.');
  }
  return request<ContaFinanceira>(server, CONTAS, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(dados),
  }, token);
}

/** `PUT /api/financas/contas/{id}` — substituição completa; a `versao` vencida responde 409 (RN-103). */
export function atualizarConta(
  server: string,
  token: string,
  id: number,
  dados: ContaFinanceiraAtualizacao,
): Promise<ContaFinanceira> {
  return request<ContaFinanceira>(server, caminhoConta(id), {
    method: 'PUT',
    body: JSON.stringify(dados),
  }, token);
}

/** `POST /api/financas/contas/{id}/arquivar` — idempotente, sem corpo (RF-08). */
export function arquivar(server: string, token: string, id: number): Promise<ContaFinanceira> {
  return request<ContaFinanceira>(server, `${caminhoConta(id)}/arquivar`, { method: 'POST' }, token);
}

/** `POST /api/financas/contas/{id}/desarquivar` — a conta volta a ser editável (RF-08). */
export function desarquivar(server: string, token: string, id: number): Promise<ContaFinanceira> {
  return request<ContaFinanceira>(
    server, `${caminhoConta(id)}/desarquivar`, { method: 'POST' }, token);
}

/** `DELETE /api/financas/contas/{id}` — 204; inexistente/outro espaço responde 404 (RF-07). */
export function excluirConta(server: string, token: string, id: number): Promise<void> {
  return request<void>(server, caminhoConta(id), { method: 'DELETE' }, token);
}

const CATEGORIAS = '/financas/categorias';

function caminhoCategoria(id: number): string {
  return caminhoFinanceiro(CATEGORIAS, id);
}

/**
 * Confere o item de categoria antes de a resposta virar árvore na tela.
 *
 * O `id` é interpolado nas URLs de escrita e o `categoriaPaiId` define o nível exibido; um campo com
 * tipo errado poderia montar uma URL estranha, esconder a categoria (pai inexistente) ou quebrar a
 * renderização. Só o que a tela lê é validado: `id` seguro e positivo, `nome` string, `natureza` do
 * contrato, `categoriaPaiId` nulo ou inteiro seguro e diferente do próprio id (o `CHECK` da V010),
 * `cor`/`icone` no formato do contrato, `arquivada`, `versao` e os timestamps ISO. O servidor
 * continua sendo a autoridade do conteúdo.
 */
function categoriaValida(item: unknown): item is CategoriaFinanceira {
  if (typeof item !== 'object' || item === null) return false;
  const categoria = item as Partial<CategoriaFinanceira>;
  return typeof categoria.id === 'number' && Number.isSafeInteger(categoria.id) && categoria.id > 0
    && typeof categoria.nome === 'string'
    && naturezaCategoriaValida(categoria.natureza)
    && categoriaPaiIdValido(categoria.categoriaPaiId)
    && categoria.categoriaPaiId !== categoria.id
    && (categoria.cor === null
      || (typeof categoria.cor === 'string' && corCategoriaValida(categoria.cor)))
    && (categoria.icone === null
      || (typeof categoria.icone === 'string' && iconeCategoriaValido(categoria.icone)))
    && typeof categoria.arquivada === 'boolean'
    && (categoria.arquivadoEm === null || dataHoraIsoValida(categoria.arquivadoEm))
    && dataHoraIsoValida(categoria.criadoEm)
    && dataHoraIsoValida(categoria.atualizadoEm)
    && typeof categoria.versao === 'number' && Number.isSafeInteger(categoria.versao);
}

/**
 * Lê o corpo de `GET /api/financas/categorias` e recusa a lista inteira se algum item estiver fora
 * do contrato (mensagem genérica + "Tentar novamente" na tela, em vez de esconder a categoria ou
 * quebrar a árvore).
 */
export function lerCategorias(body: unknown): CategoriaFinanceira[] {
  if (!Array.isArray(body)) throw new Error('Resposta inesperada do servidor.');
  const categorias = body.filter(categoriaValida);
  if (categorias.length !== body.length) throw new Error('Resposta inesperada do servidor.');
  return categorias;
}

/**
 * `GET /api/financas/categorias` — ativas por padrão; `incluirArquivadas=true` inclui as arquivadas
 * (RF-03). A lista é plana e ordenada por natureza, raiz e nome; a tela monta os dois níveis.
 *
 * Nenhum id de espaço/usuário vai no request: o servidor o deriva da sessão (RC-02).
 */
export function listarCategorias(
  server: string,
  token: string,
  incluirArquivadas = false,
): Promise<CategoriaFinanceira[]> {
  return request<unknown>(
    server,
    `${CATEGORIAS}?incluirArquivadas=${incluirArquivadas ? 'true' : 'false'}`,
    {},
    token,
  ).then(lerCategorias);
}

/**
 * `POST /api/financas/categorias` com `Idempotency-Key` (RN-100). Repetir a mesma chave com o mesmo
 * payload devolve o mesmo 201/corpo/`Location` sem criar de novo; por isso a tela reusa a chave na
 * retentativa.
 */
export function criarCategoria(
  server: string,
  token: string,
  dados: CategoriaFinanceiraCriacao,
  idempotencyKey: string,
): Promise<CategoriaFinanceira> {
  if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) {
    throw new Error('Chave de idempotência ausente.');
  }
  return request<CategoriaFinanceira>(server, CATEGORIAS, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(dados),
  }, token);
}

/**
 * `PUT /api/financas/categorias/{id}` — substitui nome/cor/ícone com a `versao` lida (RC-04/RN-103).
 *
 * O tipo do corpo não tem `natureza`/`categoriaPaiId`: eles são imutáveis e enviá-los só abriria a
 * chance de 422/400 por divergência (D20).
 */
export function atualizarCategoria(
  server: string,
  token: string,
  id: number,
  dados: CategoriaFinanceiraAtualizacao,
): Promise<CategoriaFinanceira> {
  return request<CategoriaFinanceira>(server, caminhoCategoria(id), {
    method: 'PUT',
    body: JSON.stringify(dados),
  }, token);
}

/** `POST /api/financas/categorias/{id}/arquivar` — idempotente, sem corpo (RF-08/RC-04). */
export function arquivarCategoria(
  server: string,
  token: string,
  id: number,
): Promise<CategoriaFinanceira> {
  return request<CategoriaFinanceira>(
    server, `${caminhoCategoria(id)}/arquivar`, { method: 'POST' }, token);
}

/** `POST /api/financas/categorias/{id}/desarquivar` — a categoria volta a ser editável (RF-08). */
export function desarquivarCategoria(
  server: string,
  token: string,
  id: number,
): Promise<CategoriaFinanceira> {
  return request<CategoriaFinanceira>(
    server, `${caminhoCategoria(id)}/desarquivar`, { method: 'POST' }, token);
}

/** `DELETE /api/financas/categorias/{id}` — 204; inexistente/outro espaço responde 404 (RF-07). */
export function excluirCategoria(server: string, token: string, id: number): Promise<void> {
  return request<void>(server, caminhoCategoria(id), { method: 'DELETE' }, token);
}
