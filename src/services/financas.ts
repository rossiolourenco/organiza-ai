import { request } from './api';
import { dataApiValida } from '../domain/financas/data';
import { tipoContaValido } from '../domain/financas/contas';
import {
  categoriaPaiIdValido, corCategoriaValida, iconeCategoriaValido, naturezaCategoriaValida,
} from '../domain/financas/categorias';
import {
  pagoEmValido, tipoLancamentoFinanceiroValido, valorLancamentoValido,
} from '../domain/financas/lancamentos';
import { direcaoTransferenciaValida, uuidValido } from '../domain/financas/transferencias';
import { moedaValida } from '../domain/financas/dinheiro';
import {
  CategoriaFinanceira,
  CategoriaFinanceiraAtualizacao,
  CategoriaFinanceiraCriacao,
  ContaFinanceira,
  ContaFinanceiraAtualizacao,
  ContaFinanceiraCriacao,
  ContaSaldo,
  LancamentoFinanceiro,
  LancamentoFinanceiroAtualizacao,
  LancamentoFinanceiroCriacao,
  SaldosConsulta,
  SaldosDoEspaco,
  TransferenciaFinanceira,
  TransferenciaAtualizacao,
  TransferenciaCriacao,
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

const LANCAMENTOS = '/financas/lancamentos';

function caminhoLancamento(id: number): string {
  return caminhoFinanceiro(LANCAMENTOS, id);
}

/**
 * Confere o item de lançamento antes de a resposta virar lista/formulário.
 *
 * O `id` é interpolado nas URLs de escrita, `tipo` define o sinal de exibição e os ids de conta/
 * categoria resolvem os nomes na tela. Só o que a tela lê é validado: `id`/`contaId` inteiros seguros e
 * positivos, `tipo` do contrato (inclusive a perna `TRANSFERENCIA`), `descricao` string, `valorCentavos`
 * inteiro positivo dentro do teto, `moeda` ISO 4217 de 2 casas, `data` de calendário, `pagoEm` nulo ou
 * data de calendário (**sem** relação obrigatória com `data` — §8.2), `observacao` nula/string, `versao`
 * e os timestamps ISO. Na transferência a categoria é nula, a direção é `SAIDA`/`ENTRADA` e o grupo (se
 * presente) é UUID; fora dela os dois campos são nulos. O servidor continua sendo a autoridade do conteúdo.
 */
function lancamentoValido(item: unknown): item is LancamentoFinanceiro {
  if (typeof item !== 'object' || item === null) return false;
  const lancamento = item as Partial<LancamentoFinanceiro>;
  const transferencia = lancamento.tipo === 'TRANSFERENCIA';
  return typeof lancamento.id === 'number' && Number.isSafeInteger(lancamento.id) && lancamento.id > 0
    && tipoLancamentoFinanceiroValido(lancamento.tipo)
    && typeof lancamento.descricao === 'string'
    && valorLancamentoValido(lancamento.valorCentavos)
    && moedaValida(lancamento.moeda)
    && dataApiValida(lancamento.data)
    && pagoEmValido(lancamento.pagoEm)
    && typeof lancamento.contaId === 'number'
    && Number.isSafeInteger(lancamento.contaId) && lancamento.contaId > 0
    && (transferencia
      ? lancamento.categoriaId === null
        && (lancamento.grupoTransferenciaId === null
          || uuidValido(lancamento.grupoTransferenciaId))
        && direcaoTransferenciaValida(lancamento.direcaoTransferencia)
      : typeof lancamento.categoriaId === 'number'
        && Number.isSafeInteger(lancamento.categoriaId) && lancamento.categoriaId > 0
        && lancamento.grupoTransferenciaId === null
        && lancamento.direcaoTransferencia === null)
    && (lancamento.observacao === null || typeof lancamento.observacao === 'string')
    && typeof lancamento.versao === 'number' && Number.isSafeInteger(lancamento.versao)
    && dataHoraIsoValida(lancamento.criadoEm)
    && dataHoraIsoValida(lancamento.atualizadoEm);
}

/**
 * Lançamento de um tipo que esta versão do app ainda não renderiza (D35/D44).
 *
 * A API pode devolver `AJUSTE` criado no web com `categoriaId` nulo; a tela falha fechada com uma
 * mensagem explícita (sem dado) e oferece "Tentar novamente" até a F1-T07-mobile exibir o tipo. Não é um
 * item "inválido" genérico — o dado é válido, só não é suportado aqui. Transferência (F1-T04) já é
 * exibida como linha consolidada.
 */
export class LancamentoNaoSuportadoError extends Error {
  constructor() {
    super('Tipo de lançamento ainda não exibido por esta versão do app.');
    this.name = 'LancamentoNaoSuportadoError';
  }
}

/** Tipos de lançamento de tarefas posteriores (F1-T07), fora do contrato desta tela. */
const TIPOS_NAO_SUPORTADOS: readonly string[] = ['AJUSTE'];

function tipoNaoSuportado(item: unknown): boolean {
  if (typeof item !== 'object' || item === null) return false;
  const tipo = (item as { tipo?: unknown }).tipo;
  return typeof tipo === 'string' && TIPOS_NAO_SUPORTADOS.includes(tipo);
}

/**
 * Lê o corpo de `GET /api/financas/lancamentos` e recusa a lista inteira se algum item estiver fora
 * do contrato (mensagem genérica + "Tentar novamente" na tela, em vez de esconder o lançamento ou
 * quebrar a renderização). Um `AJUSTE` (tipo posterior) tem erro próprio para a tela explicar a
 * condição (D35/D44); a perna de transferência é aceita e consolidada na lista (F1-T04).
 */
export function lerLancamentos(body: unknown): LancamentoFinanceiro[] {
  if (!Array.isArray(body)) throw new Error('Resposta inesperada do servidor.');
  if (body.some(tipoNaoSuportado)) throw new LancamentoNaoSuportadoError();
  const lancamentos = body.filter(lancamentoValido);
  if (lancamentos.length !== body.length) throw new Error('Resposta inesperada do servidor.');
  return lancamentos;
}

/**
 * `GET /api/financas/lancamentos` — rota de compatibilidade: devolve o array na ordem do servidor
 * (`data desc`, `id desc`), sem query. Filtros/paginação são da F1-T06 (`/lancamentos/consulta`).
 *
 * Nenhum id de espaço/usuário vai no request: o servidor o deriva da sessão (RC-04).
 */
export function listarLancamentos(server: string, token: string): Promise<LancamentoFinanceiro[]> {
  return request<unknown>(server, LANCAMENTOS, {}, token).then(lerLancamentos);
}

/**
 * `POST /api/financas/lancamentos` com `Idempotency-Key` (RN-100). Repetir a mesma chave com o mesmo
 * payload devolve o mesmo 201/corpo/`Location` sem criar de novo; por isso a tela reusa a chave na
 * retentativa. `moeda` não vai no corpo: a API usa a da conta (RN-005).
 */
export function criarLancamento(
  server: string,
  token: string,
  dados: LancamentoFinanceiroCriacao,
  idempotencyKey: string,
): Promise<LancamentoFinanceiro> {
  if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) {
    throw new Error('Chave de idempotência ausente.');
  }
  return request<LancamentoFinanceiro>(server, LANCAMENTOS, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(dados),
  }, token);
}

/** `PUT /api/financas/lancamentos/{id}` — substituição completa; a `versao` vencida responde 409 (RN-103). */
export function atualizarLancamento(
  server: string,
  token: string,
  id: number,
  dados: LancamentoFinanceiroAtualizacao,
): Promise<LancamentoFinanceiro> {
  return request<LancamentoFinanceiro>(server, caminhoLancamento(id), {
    method: 'PUT',
    body: JSON.stringify(dados),
  }, token);
}

/** `DELETE /api/financas/lancamentos/{id}` — 204; inexistente/outro espaço responde 404 (RC-07). */
export function excluirLancamento(server: string, token: string, id: number): Promise<void> {
  return request<void>(server, caminhoLancamento(id), { method: 'DELETE' }, token);
}

const TRANSFERENCIAS = '/financas/transferencias';

/**
 * Caminho da transferência pela **unidade** (`grupoId`, UUID gerado pelo servidor).
 *
 * O valor vem da lista (`grupoTransferenciaId`) e é interpolado na URL de escrita; um valor fora do
 * contrato é recusado **antes** de qualquer `fetch` (a API responde 404 a UUID inválido, mas o app não
 * deve montar uma URL arbitrária). A mensagem é genérica e nunca exibida crua.
 */
function caminhoTransferencia(grupoId: string): string {
  if (!uuidValido(grupoId)) throw new Error('Identificador inválido.');
  return `${TRANSFERENCIAS}/${grupoId}`;
}

/**
 * Confere o corpo de `POST`/`PUT /api/financas/transferencias` antes de a tela usá-lo.
 *
 * Valida só o que a tela lê: `grupoId` UUID, contas de origem/destino inteiras seguras e distintas,
 * centavos inteiros positivos até o teto, `moeda` ISO, `data`/`pagoEm` de calendário, `descricao`
 * string e `versao` inteira segura. O servidor continua sendo a autoridade do conteúdo.
 */
export function lerTransferencia(body: unknown): TransferenciaFinanceira {
  if (typeof body !== 'object' || body === null) {
    throw new Error('Resposta inesperada do servidor.');
  }
  const transferencia = body as Partial<TransferenciaFinanceira>;
  const conta = (valor: unknown): valor is number =>
    typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0;
  if (!uuidValido(transferencia.grupoId)
    || !conta(transferencia.contaOrigemId)
    || !conta(transferencia.contaDestinoId)
    || transferencia.contaOrigemId === transferencia.contaDestinoId
    || !valorLancamentoValido(transferencia.valorCentavos)
    || !moedaValida(transferencia.moeda)
    || !dataApiValida(transferencia.data)
    || !pagoEmValido(transferencia.pagoEm)
    || typeof transferencia.descricao !== 'string'
    || typeof transferencia.versao !== 'number'
    || !Number.isSafeInteger(transferencia.versao)) {
    throw new Error('Resposta inesperada do servidor.');
  }
  return body as TransferenciaFinanceira;
}

/**
 * `POST /api/financas/transferencias` com `Idempotency-Key` (RN-100). A API cria as duas pernas na
 * mesma transação e devolve a visão da unidade (sem `Location` — a lista é a leitura canônica).
 */
export function criarTransferencia(
  server: string,
  token: string,
  dados: TransferenciaCriacao,
  idempotencyKey: string,
): Promise<TransferenciaFinanceira> {
  if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) {
    throw new Error('Chave de idempotência ausente.');
  }
  return request<unknown>(server, TRANSFERENCIAS, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(dados),
  }, token).then(lerTransferencia);
}

/**
 * `PUT /api/financas/transferencias/{grupoId}` — substitui as duas pernas com a `versao` lida em ambas;
 * versão vencida responde 409 (RN-103).
 */
export function atualizarTransferencia(
  server: string,
  token: string,
  grupoId: string,
  dados: TransferenciaAtualizacao,
): Promise<TransferenciaFinanceira> {
  return request<unknown>(server, caminhoTransferencia(grupoId), {
    method: 'PUT',
    body: JSON.stringify(dados),
  }, token).then(lerTransferencia);
}

/** `DELETE /api/financas/transferencias/{grupoId}` — 204 remove as duas pernas; inexistente é 404. */
export function excluirTransferencia(
  server: string,
  token: string,
  grupoId: string,
): Promise<void> {
  return request<void>(server, caminhoTransferencia(grupoId), { method: 'DELETE' }, token);
}

const SALDOS = '/financas/saldos';

/** `true` para centavos inteiros no intervalo seguro de `number` (aceita negativo: saldo pode ser). */
function centavosSeguros(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor);
}

/**
 * Confere o saldo de uma conta antes de a resposta virar valor na tela.
 *
 * O `contaId` é a chave do saldo na linha da lista e `tipo`/`moeda`/`dataSaldoInicial` acompanham o
 * contrato; um campo com tipo errado poderia esconder o saldo ou quebrar a formatação. Só o que a tela lê
 * é validado: `contaId` inteiro seguro e positivo, `nome` string, `tipo` do contrato, `moeda` ISO 4217 de
 * 2 casas, `arquivada` booleana, centavos inteiros seguros (inclusive negativos, como o saldo inicial) e
 * `dataSaldoInicial` de calendário. O servidor continua sendo a autoridade do conteúdo.
 */
function contaSaldoValida(item: unknown): item is ContaSaldo {
  if (typeof item !== 'object' || item === null) return false;
  const conta = item as Partial<ContaSaldo>;
  return typeof conta.contaId === 'number' && Number.isSafeInteger(conta.contaId) && conta.contaId > 0
    && typeof conta.nome === 'string'
    && tipoContaValido(conta.tipo)
    && moedaValida(conta.moeda)
    && typeof conta.arquivada === 'boolean'
    && centavosSeguros(conta.saldoInicialCentavos)
    && dataApiValida(conta.dataSaldoInicial)
    && centavosSeguros(conta.saldoRealizadoCentavos)
    && centavosSeguros(conta.saldoPrevistoCentavos);
}

/**
 * Lê o corpo de `GET /api/financas/saldos` (spec F1-T05 §8.2).
 *
 * Valida o envelope (`hoje`/`data` de calendário, `moeda` ISO de 2 casas, `contas` como lista de itens do
 * contrato e os dois totais como centavos inteiros seguros) e **recusa a resposta inteira** quando algo
 * está fora do contrato — a tela mostra o erro genérico com retry em vez de exibir um valor monetário
 * inventado. Os totais são lidos **do corpo**, nunca somados aqui (RN-015/D153).
 */
export function lerSaldos(body: unknown): SaldosDoEspaco {
  if (typeof body !== 'object' || body === null) {
    throw new Error('Resposta inesperada do servidor.');
  }
  const resposta = body as Partial<SaldosDoEspaco>;
  if (!dataApiValida(resposta.hoje)
    || !dataApiValida(resposta.data)
    || !moedaValida(resposta.moeda)
    || !Array.isArray(resposta.contas)
    || !resposta.contas.every(contaSaldoValida)
    || !centavosSeguros(resposta.totalRealizadoCentavos)
    || !centavosSeguros(resposta.totalPrevistoCentavos)) {
    throw new Error('Resposta inesperada do servidor.');
  }
  return body as SaldosDoEspaco;
}

/**
 * `GET /api/financas/saldos` — leitura pura dos saldos realizado/previsto por conta e dos totais do espaço.
 *
 * `data` só vai na URL quando existe e é data de calendário (`AAAA-MM-DD`); ausente/vazia deixa o servidor
 * decidir o "hoje" do fuso do espaço (RN-080) — o app nunca envia a data do aparelho como "hoje". Um valor
 * fora do formato é recusado **antes** do `fetch` (defesa em profundidade; a tela já valida pelo campo).
 * `incluirArquivadas` vai explícito (padrão `false`, RN-015). Não há `Idempotency-Key`, corpo nem
 * `versao`: a rota é somente leitura (RN-100..103 não se aplicam) e nenhum id de espaço/usuário vai no
 * request (o servidor o deriva da sessão).
 */
export async function saldos(
  server: string,
  token: string,
  consulta: SaldosConsulta = {},
): Promise<SaldosDoEspaco> {
  const parametros = [`incluirArquivadas=${consulta.incluirArquivadas === true ? 'true' : 'false'}`];
  const data = consulta.data ?? null;
  if (data !== null && data !== '') {
    if (!dataApiValida(data)) throw new Error('Data inválida.');
    parametros.push(`data=${data}`);
  }
  const corpo = await request<unknown>(server, `${SALDOS}?${parametros.join('&')}`, {}, token);
  return lerSaldos(corpo);
}
