import { request } from './api';
import { dataApiValida } from '../domain/financas/data';
import { nomeContaValido, nomeTextoValido, tipoContaValido } from '../domain/financas/contas';
import {
  categoriaPaiIdValido, corCategoriaValida, iconeCategoriaValido, naturezaCategoriaValida,
  nomeCategoriaValido,
} from '../domain/financas/categorias';
import {
  descricaoLancamentoValida, observacaoLancamentoValida, pagoEmValido,
  tipoLancamentoFinanceiroValido, tipoLancamentoValido, valorLancamentoValido,
} from '../domain/financas/lancamentos';
import { direcaoAjusteValida } from '../domain/financas/ajustes';
import { FILTROS_VAZIOS, normalizarTextoBusca } from '../domain/financas/consulta-lancamentos';
import { MAX_ITENS_LOTE } from '../domain/financas/lote-lancamentos';
import { direcaoTransferenciaValida, uuidValido } from '../domain/financas/transferencias';
import { moedaValida } from '../domain/financas/dinheiro';
import {
  AcaoLoteLancamento,
  AcaoLoteLancamentoRequisicao,
  AcaoLoteLancamentoResposta,
  AjusteSaldoAtualizacao,
  AjusteSaldoCriacao,
  CategoriaFinanceira,
  CategoriaFinanceiraAtualizacao,
  CategoriaFinanceiraCriacao,
  ConsultaLancamentosResposta,
  ContaFinanceira,
  ContaFinanceiraAtualizacao,
  ContaFinanceiraCriacao,
  ContaSaldo,
  DadosLancamentoHistorico,
  DespesaPorCategoria,
  EventoHistoricoLancamento,
  FiltrosLancamentos,
  HistoricoLancamentoResposta,
  LancamentoFinanceiro,
  LancamentoFinanceiroAtualizacao,
  LancamentoFinanceiroCriacao,
  ProximaConta,
  ResumoFinanceiro,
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
    && nomeContaValido(conta.nome)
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
    && nomeCategoriaValido(categoria.nome)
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
 * positivos, `tipo` do contrato (inclusive a perna `TRANSFERENCIA` e o `AJUSTE`), `descricao` string,
 * `valorCentavos` inteiro positivo dentro do teto, `moeda` ISO 4217 de 2 casas, `data` de calendário, `pagoEm`
 * nulo ou data de calendário (**sem** relação obrigatória com `data` — §8.2), `observacao` nula/string, `versao`
 * e os timestamps ISO. Na transferência a categoria é nula, a direção é `SAIDA`/`ENTRADA` e o grupo (se
 * presente) é UUID; no ajuste não há categoria, grupo nem direção de transferência e a direção do ajuste é
 * `POSITIVO`/`NEGATIVO` (obrigatória, como no `CHECK` da V013); nos tipos comuns os três campos são nulos. O
 * servidor continua sendo a autoridade do conteúdo.
 */
function lancamentoValido(item: unknown): item is LancamentoFinanceiro {
  if (typeof item !== 'object' || item === null) return false;
  const lancamento = item as Partial<LancamentoFinanceiro>;
  const transferencia = lancamento.tipo === 'TRANSFERENCIA';
  const ajuste = lancamento.tipo === 'AJUSTE';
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
        && lancamento.direcaoAjuste === null
      : ajuste
        ? lancamento.categoriaId === null
          && lancamento.grupoTransferenciaId === null
          && lancamento.direcaoTransferencia === null
          && direcaoAjusteValida(lancamento.direcaoAjuste)
        : typeof lancamento.categoriaId === 'number'
          && Number.isSafeInteger(lancamento.categoriaId) && lancamento.categoriaId > 0
          && lancamento.grupoTransferenciaId === null
          && lancamento.direcaoTransferencia === null
          && lancamento.direcaoAjuste === null)
    && (lancamento.observacao === null || typeof lancamento.observacao === 'string')
    && typeof lancamento.versao === 'number' && Number.isSafeInteger(lancamento.versao)
    && dataHoraIsoValida(lancamento.criadoEm)
    && dataHoraIsoValida(lancamento.atualizadoEm);
}

/**
 * Lê **um** lançamento da resposta de escrita (`POST /ajustes`, `PUT /ajustes/{id}`) com o mesmo rigor da
 * lista — a tela nunca recebe um ajuste sem `direcaoAjuste`/com categoria. Recusa corpo fora do contrato com a
 * mensagem genérica (o retry do formulário continua disponível).
 */
export function lerLancamento(body: unknown): LancamentoFinanceiro {
  if (!lancamentoValido(body)) throw new Error('Resposta inesperada do servidor.');
  return body;
}

/**
 * Lê os itens da lista de lançamentos (rota legada e consulta) e recusa a lista inteira se algum item estiver fora
 * do contrato (mensagem genérica + "Tentar novamente" na tela, em vez de esconder o lançamento ou quebrar a
 * renderização). `AJUSTE` é exibido desde a F1-T07-mobile (sem a falha fechada da F1-T03) e a perna de
 * transferência é aceita e consolidada (F1-T04).
 */
export function lerLancamentos(body: unknown): LancamentoFinanceiro[] {
  if (!Array.isArray(body)) throw new Error('Resposta inesperada do servidor.');
  const lancamentos = body.filter(lancamentoValido);
  if (lancamentos.length !== body.length) throw new Error('Resposta inesperada do servidor.');
  return lancamentos;
}

/** Limite padrão da consulta/histórico (contrato: padrão 50, teto 100 — spec F1-T06 §8.2/§8.3). */
export const LIMITE_CONSULTA_LANCAMENTOS = 50;

const LIMITE_MAXIMO_CONSULTA = 100;

const CONSULTA_LANCAMENTOS = `${LANCAMENTOS}/consulta`;
const ACOES_EM_LOTE = `${LANCAMENTOS}/acoes-em-lote`;

function limiteValido(limite: number): number {
  if (!Number.isInteger(limite) || limite < 1 || limite > LIMITE_MAXIMO_CONSULTA) {
    throw new Error('Limite inválido.');
  }
  return limite;
}

function idPositivo(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0;
}

/** Cursor opaco: qualquer string não vazia volta como veio (codificada só para a URL). */
function cursorValido(cursor: unknown): cursor is string {
  return typeof cursor === 'string' && cursor.trim() !== '';
}

/**
 * Lê o corpo de `GET /api/financas/lancamentos/consulta` (spec F1-T06 §8.2).
 *
 * Recusa a resposta inteira fora do contrato: `itens` pelo mesmo rigor do DTO da F1-T03, incluindo a perna
 * `TRANSFERENCIA` (F1-T04) e o `AJUSTE` (F1-T07), `temMais` booleano e `proximoCursor` nulo exatamente quando
 * `temMais=false` (com `temMais=true` o cursor é obrigatório, senão "Carregar mais" não teria como continuar).
 */
export function lerConsulta(body: unknown): ConsultaLancamentosResposta {
  if (typeof body !== 'object' || body === null) {
    throw new Error('Resposta inesperada do servidor.');
  }
  const resposta = body as Partial<ConsultaLancamentosResposta>;
  const cursor = resposta.proximoCursor;
  if (!Array.isArray(resposta.itens)
    || typeof resposta.temMais !== 'boolean'
    || !(cursor === null || typeof cursor === 'string')
    || (resposta.temMais && (typeof cursor !== 'string' || cursor === ''))
    || (!resposta.temMais && cursor !== null)) {
    throw new Error('Resposta inesperada do servidor.');
  }
  return {
    itens: lerLancamentos(resposta.itens),
    proximoCursor: cursor,
    temMais: resposta.temMais,
  };
}

/**
 * `GET /api/financas/lancamentos/consulta` — página do espaço em `data desc`/`id desc` (RF-032).
 *
 * A query leva **só** os filtros presentes (`de`/`ate` de calendário, `contaId`/`categoriaId` positivos,
 * `status`/`tipo` do contrato, `texto` NFC/`strip` até 100) e sempre `limite` (1..100, padrão 50). O `cursor` é o
 * `proximoCursor` da página anterior, devolvido como veio, válido para os **mesmos filtros** (D193). Nenhum id de
 * espaço/usuário vai no request e nenhum valor é calculado aqui.
 */
export function consultarLancamentos(
  server: string,
  token: string,
  filtros: FiltrosLancamentos = FILTROS_VAZIOS,
  opcoes: { limite?: number; cursor?: string | null } = {},
): Promise<ConsultaLancamentosResposta> {
  const limite = limiteValido(opcoes.limite ?? LIMITE_CONSULTA_LANCAMENTOS);
  const parametros = [`limite=${limite}`];

  if (filtros.de !== null) {
    if (!dataApiValida(filtros.de)) throw new Error('Data inválida.');
    parametros.push(`de=${filtros.de}`);
  }
  if (filtros.ate !== null) {
    if (!dataApiValida(filtros.ate)) throw new Error('Data inválida.');
    parametros.push(`ate=${filtros.ate}`);
  }
  if (filtros.de !== null && filtros.ate !== null && filtros.de > filtros.ate) {
    throw new Error('Período inválido.');
  }
  if (filtros.contaId !== null) {
    if (!idPositivo(filtros.contaId)) throw new Error('Conta inválida.');
    parametros.push(`contaId=${filtros.contaId}`);
  }
  if (filtros.categoriaId !== null) {
    if (!idPositivo(filtros.categoriaId)) throw new Error('Categoria inválida.');
    parametros.push(`categoriaId=${filtros.categoriaId}`);
  }
  if (filtros.status !== null) {
    if (filtros.status !== 'PAGO' && filtros.status !== 'PENDENTE') {
      throw new Error('Status inválido.');
    }
    parametros.push(`status=${filtros.status}`);
  }
  if (filtros.tipo !== null) {
    if (!tipoLancamentoFinanceiroValido(filtros.tipo)) throw new Error('Tipo inválido.');
    parametros.push(`tipo=${filtros.tipo}`);
  }
  if (filtros.texto !== null && filtros.texto.trim() !== '') {
    const texto = normalizarTextoBusca(filtros.texto);
    if (texto === null) throw new Error('Texto de busca inválido.');
    parametros.push(`texto=${encodeURIComponent(texto)}`);
  }
  const cursor = opcoes.cursor ?? null;
  if (cursor !== null) {
    if (!cursorValido(cursor)) throw new Error('Cursor inválido.');
    parametros.push(`cursor=${encodeURIComponent(cursor)}`);
  }

  return request<unknown>(server, `${CONSULTA_LANCAMENTOS}?${parametros.join('&')}`, {}, token)
    .then(lerConsulta);
}

/**
 * Confere um evento do histórico (spec F1-T06 §8.3).
 *
 * Só os campos que a tela lê são validados: `id`/`autorUsuarioId` seguros (autor pode ser nulo), `ocorridoEm`
 * instante ISO, `operacao` string e `antes`/`depois` objeto ou nulos. `ip`/`userAgent`/campos internos são
 * ignorados — a tela só formata os campos conhecidos e nunca os renderiza.
 */
function eventoHistoricoValido(evento: unknown): evento is EventoHistoricoLancamento {
  if (typeof evento !== 'object' || evento === null) return false;
  const item = evento as Partial<EventoHistoricoLancamento>;
  const snapshot = (valor: unknown): boolean =>
    valor === null || (typeof valor === 'object' && valor !== null && !Array.isArray(valor));
  return idPositivo(item.id)
    && dataHoraIsoValida(item.ocorridoEm)
    && (item.autorUsuarioId === null || idPositivo(item.autorUsuarioId))
    && typeof item.operacao === 'string' && item.operacao.trim() !== ''
    && snapshot(item.antes)
    && snapshot(item.depois);
}

/** Campos de lançamento conhecidos do histórico (os mesmos que a tela sabe formatar). */
const CAMPOS_HISTORICO: readonly string[] = [
  'id', 'tipo', 'direcaoTransferencia', 'direcaoAjuste', 'descricao', 'valorCentavos', 'moeda',
  'data', 'pagoEm', 'contaId', 'categoriaId', 'grupoTransferenciaId', 'observacao', 'versao',
];

/**
 * Reduz um snapshot da trilha aos campos conhecidos do lançamento.
 *
 * A rota nunca devolve `ip`/`userAgent`/`espacoId` por contrato; se uma versão antiga do servidor devolver, esses
 * valores **não** entram no modelo do app (defesa em profundidade — a tela também só renderiza campos conhecidos).
 */
function snapshotDoContrato(dados: DadosLancamentoHistorico | null): DadosLancamentoHistorico | null {
  if (dados === null) return null;
  const limpo: DadosLancamentoHistorico = {};
  for (const campo of CAMPOS_HISTORICO) {
    if (Object.prototype.hasOwnProperty.call(dados, campo)) limpo[campo] = dados[campo];
  }
  return limpo;
}

/** Lê o corpo de `GET /api/financas/lancamentos/{id}/historico` (envelope + eventos do contrato). */
export function lerHistorico(body: unknown): HistoricoLancamentoResposta {
  if (typeof body !== 'object' || body === null) {
    throw new Error('Resposta inesperada do servidor.');
  }
  const resposta = body as Partial<HistoricoLancamentoResposta>;
  const cursor = resposta.proximoCursor;
  if (!Array.isArray(resposta.itens)
    || typeof resposta.temMais !== 'boolean'
    || !(cursor === null || typeof cursor === 'string')
    || (resposta.temMais && (typeof cursor !== 'string' || cursor === ''))
    || (!resposta.temMais && cursor !== null)
    || !resposta.itens.every(eventoHistoricoValido)) {
    throw new Error('Resposta inesperada do servidor.');
  }
  return {
    itens: resposta.itens.map(evento => ({
      id: evento.id,
      ocorridoEm: evento.ocorridoEm,
      autorUsuarioId: evento.autorUsuarioId,
      operacao: evento.operacao,
      antes: snapshotDoContrato(evento.antes),
      depois: snapshotDoContrato(evento.depois),
    })),
    proximoCursor: cursor,
    temMais: resposta.temMais,
  };
}

/**
 * `GET /api/financas/lancamentos/{id}/historico` — trilha em `id desc`, com limite/cursor e **sem IP/UA**
 * (RF-033/RN-112). A leitura é append-only: não grava nada. O id é o do lançamento/perna carregado na lista e é
 * recusado antes do `fetch` se estiver fora do contrato.
 */
export function historicoLancamento(
  server: string,
  token: string,
  id: number,
  opcoes: { limite?: number; cursor?: string | null } = {},
): Promise<HistoricoLancamentoResposta> {
  const limite = limiteValido(opcoes.limite ?? LIMITE_CONSULTA_LANCAMENTOS);
  const parametros = [`limite=${limite}`];
  const cursor = opcoes.cursor ?? null;
  if (cursor !== null) {
    if (!cursorValido(cursor)) throw new Error('Cursor inválido.');
    parametros.push(`cursor=${encodeURIComponent(cursor)}`);
  }
  return request<unknown>(
    server,
    `${caminhoLancamento(id)}/historico?${parametros.join('&')}`,
    {},
    token,
  ).then(lerHistorico);
}

const ACOES_LOTE: readonly AcaoLoteLancamento[] = [
  'MARCAR_PAGO', 'MARCAR_PENDENTE', 'MUDAR_CATEGORIA', 'EXCLUIR',
];

/**
 * Confere e monta o corpo do lote antes do `fetch` (defesa em profundidade sobre a tela).
 *
 * Exige ação do contrato, 1..100 itens com `id` positivo e `versao` inteira segura, sem ids repetidos;
 * `pagoEm` (data civil) só em `MARCAR_PAGO` e `categoriaId` positivo só em `MUDAR_CATEGORIA`. Os demais campos
 * são omitidos do corpo, nunca enviados sobrando. Não há `Idempotency-Key`: a `versao` de cada item é a barreira
 * (RN-103/D189).
 */
function corpoDoLote(dados: AcaoLoteLancamentoRequisicao): AcaoLoteLancamentoRequisicao {
  if (!dados || typeof dados !== 'object' || !ACOES_LOTE.includes(dados.acao)) {
    throw new Error('Ação em lote inválida.');
  }
  if (!Array.isArray(dados.itens) || dados.itens.length < 1
    || dados.itens.length > MAX_ITENS_LOTE) {
    throw new Error('Seleção inválida.');
  }
  const vistos = new Set<number>();
  const itens = dados.itens.map(item => {
    if (typeof item !== 'object' || item === null
      || !idPositivo(item.id)
      || typeof item.versao !== 'number' || !Number.isSafeInteger(item.versao) || item.versao < 0
      || vistos.has(item.id)) {
      throw new Error('Item do lote inválido.');
    }
    vistos.add(item.id);
    return { id: item.id, versao: item.versao };
  });

  if (dados.acao === 'MARCAR_PAGO') {
    if (typeof dados.pagoEm !== 'string' || !dataApiValida(dados.pagoEm)) {
      throw new Error('Data de pagamento inválida.');
    }
    return { acao: dados.acao, pagoEm: dados.pagoEm, itens };
  }
  if (dados.acao === 'MUDAR_CATEGORIA') {
    if (!idPositivo(dados.categoriaId)) throw new Error('Categoria inválida.');
    return { acao: dados.acao, categoriaId: dados.categoriaId, itens };
  }
  return { acao: dados.acao, itens };
}

/** Lê a resposta do lote (`{afetados}` inteiro seguro e não negativo). */
export function lerAcaoLote(body: unknown): AcaoLoteLancamentoResposta {
  if (typeof body !== 'object' || body === null) {
    throw new Error('Resposta inesperada do servidor.');
  }
  const afetados = (body as Partial<AcaoLoteLancamentoResposta>).afetados;
  if (typeof afetados !== 'number' || !Number.isSafeInteger(afetados) || afetados < 0) {
    throw new Error('Resposta inesperada do servidor.');
  }
  return { afetados };
}

/**
 * `POST /api/financas/lancamentos/acoes-em-lote` — atômico (spec F1-T06 §8.4).
 *
 * O sucesso devolve só `{afetados}`; o cliente **recarrega a primeira página** para ver as versões novas. Um item
 * vencido/inexistente desfaz o lote inteiro (409/404 sem efeito) e a retentativa nunca reaplica as versões velhas.
 */
export function acoesEmLote(
  server: string,
  token: string,
  dados: AcaoLoteLancamentoRequisicao,
): Promise<AcaoLoteLancamentoResposta> {
  const corpo = corpoDoLote(dados);
  return request<unknown>(server, ACOES_EM_LOTE, {
    method: 'POST',
    body: JSON.stringify(corpo),
  }, token).then(lerAcaoLote);
}

/**
 * Confere e monta o corpo de criação/edição de um lançamento comum antes do `fetch` (defesa em profundidade sobre o
 * formulário, molde de `corpoDoAjuste`).
 *
 * Exige tipo `RECEITA`/`DESPESA`, descrição na regra de texto da borda, centavos positivos até o teto, data civil,
 * `pagoEm` nulo/data civil, conta e categoria positivas, observação nula ou na regra de texto e, no `PUT`
 * (`exigirVersao`), a `versao` inteira segura. Devolve **só** os campos do contrato — `moeda`, `pago`, `versao` no
 * POST e ids de espaço/usuário nunca chegam ao corpo, mesmo que o objeto recebido os tenha. A mensagem é genérica e
 * nunca exibida crua; o servidor continua sendo a autoridade do conteúdo.
 */
function corpoDoLancamento(
  dados: LancamentoFinanceiroCriacao | LancamentoFinanceiroAtualizacao,
  exigirVersao: boolean,
): LancamentoFinanceiroCriacao | LancamentoFinanceiroAtualizacao {
  if (!dados || typeof dados !== 'object'
    || !tipoLancamentoValido(dados.tipo)
    || !descricaoLancamentoValida(dados.descricao)
    || !valorLancamentoValido(dados.valorCentavos)
    || typeof dados.data !== 'string' || !dataApiValida(dados.data)
    || !pagoEmValido(dados.pagoEm)
    || !idPositivo(dados.contaId)
    || !idPositivo(dados.categoriaId)
    || !observacaoLancamentoValida(dados.observacao)) {
    throw new Error('Dados do lançamento inválidos.');
  }

  const corpo: LancamentoFinanceiroCriacao = {
    tipo: dados.tipo,
    descricao: dados.descricao.trim(),
    valorCentavos: dados.valorCentavos,
    data: dados.data,
    pagoEm: dados.pagoEm,
    contaId: dados.contaId,
    categoriaId: dados.categoriaId,
    observacao: dados.observacao === null || dados.observacao === undefined
      ? null : dados.observacao.trim() || null,
  };
  if (!exigirVersao) return corpo;

  const versao = (dados as LancamentoFinanceiroAtualizacao).versao;
  if (typeof versao !== 'number' || !Number.isSafeInteger(versao) || versao < 0) {
    throw new Error('Dados do lançamento inválidos.');
  }
  return { ...corpo, versao };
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
  const corpo = corpoDoLancamento(dados, false);
  return request<LancamentoFinanceiro>(server, LANCAMENTOS, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(corpo),
  }, token);
}

/** `PUT /api/financas/lancamentos/{id}` — substituição completa; a `versao` vencida responde 409 (RN-103). */
export function atualizarLancamento(
  server: string,
  token: string,
  id: number,
  dados: LancamentoFinanceiroAtualizacao,
): Promise<LancamentoFinanceiro> {
  const corpo = corpoDoLancamento(dados, true);
  return request<LancamentoFinanceiro>(server, caminhoLancamento(id), {
    method: 'PUT',
    body: JSON.stringify(corpo),
  }, token);
}

/** `DELETE /api/financas/lancamentos/{id}` — 204; inexistente/outro espaço responde 404 (RC-07). */
export function excluirLancamento(server: string, token: string, id: number): Promise<void> {
  return request<void>(server, caminhoLancamento(id), { method: 'DELETE' }, token);
}

const AJUSTES = '/financas/ajustes';

/**
 * Caminho do ajuste por **id** (rota própria `/ajustes/{id}`; a rota individual de lançamento recusa `AJUSTE`
 * com 422 `AJUSTE_EM_ROTA_PROPRIA` — D221). O id vem da lista e é recusado antes do `fetch` quando fora do
 * contrato; a mensagem é genérica e nunca exibida crua.
 */
function caminhoAjuste(id: number): string {
  return caminhoFinanceiro(AJUSTES, id);
}

/**
 * Confere e monta o corpo do ajuste antes do `fetch` (defesa em profundidade sobre o formulário).
 *
 * Exige direção do contrato (`POSITIVO`/`NEGATIVO`), magnitude positiva dentro do teto, data civil, conta
 * positiva, `pagoEm` nulo/data civil, `descricao`/`observacao` na mesma defesa de texto do lançamento e, no
 * `PUT` (`exigirVersao`), a `versao` inteira segura. Devolve **só** os campos do contrato — sem `moeda`,
 * categoria, tipo ou ids de espaço/usuário —, então um objeto com campo a mais nunca vira corpo de escrita. A
 * mensagem é genérica e nunca exibida crua; o servidor continua sendo a autoridade do conteúdo.
 */
function corpoDoAjuste(
  dados: AjusteSaldoCriacao | AjusteSaldoAtualizacao,
  exigirVersao: boolean,
): AjusteSaldoCriacao | AjusteSaldoAtualizacao {
  if (!dados || typeof dados !== 'object'
    || !direcaoAjusteValida(dados.direcao)
    || !valorLancamentoValido(dados.valorCentavos)
    || typeof dados.data !== 'string' || !dataApiValida(dados.data)
    || !idPositivo(dados.contaId)
    || !pagoEmValido(dados.pagoEm)
    || !descricaoLancamentoValida(dados.descricao)
    || !observacaoLancamentoValida(dados.observacao)) {
    throw new Error('Dados do ajuste inválidos.');
  }

  const corpo: AjusteSaldoCriacao = {
    direcao: dados.direcao,
    descricao: dados.descricao.trim(),
    valorCentavos: dados.valorCentavos,
    data: dados.data,
    pagoEm: dados.pagoEm,
    contaId: dados.contaId,
    observacao: dados.observacao === null || dados.observacao === undefined
      ? null : dados.observacao.trim() || null,
  };
  if (!exigirVersao) return corpo;

  const versao = (dados as AjusteSaldoAtualizacao).versao;
  if (typeof versao !== 'number' || !Number.isSafeInteger(versao) || versao < 0) {
    throw new Error('Dados do ajuste inválidos.');
  }
  return { ...corpo, versao };
}

/**
 * `POST /api/financas/ajustes` com `Idempotency-Key` (RN-100) — 201 devolve o `LancamentoFinanceiroResponse`
 * (`tipo=AJUSTE`, `direcaoAjuste`), sem categoria. A chave é reusada na retentativa do mesmo payload e o
 * `Location` do 201 **não** é seguido (o corpo é a leitura canônica). O corpo e a resposta são validados antes
 * de virar estado da tela (`corpoDoAjuste`/`lerLancamento`).
 */
export function criarAjuste(
  server: string,
  token: string,
  dados: AjusteSaldoCriacao,
  idempotencyKey: string,
): Promise<LancamentoFinanceiro> {
  if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) {
    throw new Error('Chave de idempotência ausente.');
  }
  const corpo = corpoDoAjuste(dados, false);
  return request<unknown>(server, AJUSTES, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(corpo),
  }, token).then(lerLancamento);
}

/**
 * `PUT /api/financas/ajustes/{id}` — substituição completa com a `versao` lida; versão vencida responde 409
 * `CONFLITO_CONCORRENCIA` (RN-103), como a transferência.
 */
export function atualizarAjuste(
  server: string,
  token: string,
  id: number,
  dados: AjusteSaldoAtualizacao,
): Promise<LancamentoFinanceiro> {
  const corpo = corpoDoAjuste(dados, true);
  return request<unknown>(server, caminhoAjuste(id), {
    method: 'PUT',
    body: JSON.stringify(corpo),
  }, token).then(lerLancamento);
}

/** `DELETE /api/financas/ajustes/{id}` — 204; inexistente/outro espaço responde 404 e a corrida, 409. */
export function excluirAjuste(server: string, token: string, id: number): Promise<void> {
  return request<void>(server, caminhoAjuste(id), { method: 'DELETE' }, token);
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

const RESUMO = '/financas/resumo';

/** Teto do contrato para `proximasContas` (RF-060.8): a lista nunca passa de 10 itens. */
export const MAX_PROXIMAS_CONTAS = 10;

/**
 * Teto defensivo de `despesasPorCategoria` (uma linha por categoria raiz; fora do §8, espelha o web/D262
 * e é mantido por volume — D112).
 */
export const MAX_DESPESAS_POR_CATEGORIA = 1000;

/** Limite de nome de categoria/conta vindo do servidor (mesma regra da borda: contas 80/categorias 80). */
const NOME_RESUMO_MAXIMO = 80;

/** `true` para centavos inteiros no intervalo seguro de `number` e **não negativos** (somas do mês). */
function centavosNaoNegativos(valor: unknown): valor is number {
  return centavosSeguros(valor) && valor >= 0;
}

/**
 * Confere uma despesa agrupada pela raiz (RN-060/RN-070).
 *
 * `categoriaId` é a chave da linha e é positivo; `centavos` é a soma da raiz + filhas no mês (nunca
 * negativa); `cor` é `#RRGGBB` ou nula — um valor fora disso é resposta fora do contrato, como nas
 * categorias (F1-T02) e nos saldos (F1-T05), para a tela não renderizar uma cor crua. O `nome` passa pela
 * mesma defesa de texto da borda (controles/invisíveis/bidi/`<`/`>`, até 80) — o servidor continua sendo
 * a autoridade do conteúdo (D110).
 */
function despesaPorCategoriaValida(item: unknown): item is DespesaPorCategoria {
  if (typeof item !== 'object' || item === null) return false;
  const despesa = item as Partial<DespesaPorCategoria>;
  return idPositivo(despesa.categoriaId)
    && nomeTextoValido(despesa.nome, NOME_RESUMO_MAXIMO)
    && (despesa.cor === null || despesa.cor === undefined
      || (typeof despesa.cor === 'string' && corCategoriaValida(despesa.cor)))
    && centavosNaoNegativos(despesa.centavos);
}

/**
 * Confere uma próxima conta pendente (RF-060.8).
 *
 * Só receita/despesa (transferência e ajuste ficam fora do contrato), `valorCentavos` positivo até o
 * teto, `data` civil e `contaId`/`categoriaId` positivos quando presentes. A `moeda` do item precisa ser a
 * **do envelope** (o §8.2 diz que todos os valores são da mesma moeda; divergente é resposta fora do
 * contrato — D111). `descricao`/`contaNome`/`categoriaNome` usam a defesa de texto da borda (200/80/80,
 * sem controles/invisíveis/bidi/`<`/`>`) e os nomes opcionais aceitam `null` explícito **ou** chave ausente
 * (`§8.2`/D262 do web) — a tela cai no fallback e nunca monta rótulo vazio (D110).
 */
function proximaContaValida(item: unknown, moeda: string): item is ProximaConta {
  if (typeof item !== 'object' || item === null) return false;
  const conta = item as Partial<ProximaConta>;
  return idPositivo(conta.id)
    && (conta.tipo === 'RECEITA' || conta.tipo === 'DESPESA')
    && descricaoLancamentoValida(conta.descricao)
    && valorLancamentoValido(conta.valorCentavos)
    && moedaValida(conta.moeda) && conta.moeda === moeda
    && dataApiValida(conta.data)
    && (conta.contaId === null || conta.contaId === undefined || idPositivo(conta.contaId))
    && (conta.contaNome === null || conta.contaNome === undefined
      || nomeTextoValido(conta.contaNome, NOME_RESUMO_MAXIMO))
    && (conta.categoriaId === null || conta.categoriaId === undefined || idPositivo(conta.categoriaId))
    && (conta.categoriaNome === null || conta.categoriaNome === undefined
      || nomeTextoValido(conta.categoriaNome, NOME_RESUMO_MAXIMO));
}

/** Normaliza os opcionais da próxima conta para `null` (o tipo do app não tem `undefined`). */
function normalizarProximaConta(item: ProximaConta): ProximaConta {
  return {
    id: item.id,
    tipo: item.tipo,
    descricao: item.descricao,
    valorCentavos: item.valorCentavos,
    moeda: item.moeda,
    data: item.data,
    contaId: item.contaId ?? null,
    contaNome: item.contaNome ?? null,
    categoriaId: item.categoriaId ?? null,
    categoriaNome: item.categoriaNome ?? null,
  };
}

/**
 * Lê o corpo de `GET /api/financas/resumo` (spec F1-T08 §8.1) e **recusa a resposta inteira** fora do
 * contrato.
 *
 * Valida o envelope (`hoje`/`mesInicio`/`mesFim` de calendário, `moeda` ISO de 2 casas, os seis `*Centavos`
 * como inteiros seguros — negativos aceitos no saldo/previsto/resultado e recusados nas somas do mês e nas
 * categorias —, as duas listas e os tetos de 10/1.000) e cada item, inclusive o texto (borda, D110) e a
 * moeda do item alinhada à do envelope (D111). Qualquer desvio vira o erro genérico com "Tentar novamente"
 * na tela, em vez de exibir meia página com valor inventado. Nenhum número é somado, subtraído ou
 * recalculado aqui: `resultadoMesCentavos` e todos os centavos são lidos **do corpo**.
 */
export function lerResumo(body: unknown): ResumoFinanceiro {
  if (typeof body !== 'object' || body === null) {
    throw new Error('Resposta inesperada do servidor.');
  }
  const resumo = body as Partial<ResumoFinanceiro>;
  const hoje = resumo.hoje;
  const mesInicio = resumo.mesInicio;
  const mesFim = resumo.mesFim;
  const moeda = resumo.moeda;
  if (typeof hoje !== 'string' || !dataApiValida(hoje)
    || typeof mesInicio !== 'string' || !dataApiValida(mesInicio)
    || typeof mesFim !== 'string' || !dataApiValida(mesFim)
    || typeof moeda !== 'string' || !moedaValida(moeda)
    || !centavosSeguros(resumo.saldoTotalCentavos)
    || !centavosSeguros(resumo.saldoArquivadasCentavos)
    || !centavosSeguros(resumo.saldoPrevistoFimMesCentavos)
    || !centavosNaoNegativos(resumo.receitasMesCentavos)
    || !centavosNaoNegativos(resumo.despesasMesCentavos)
    || !centavosSeguros(resumo.resultadoMesCentavos)) {
    throw new Error('Resposta inesperada do servidor.');
  }
  const despesas = resumo.despesasPorCategoria;
  const proximas = resumo.proximasContas;
  if (!Array.isArray(despesas) || despesas.length > MAX_DESPESAS_POR_CATEGORIA
    || !despesas.every(despesaPorCategoriaValida)
    || !Array.isArray(proximas) || proximas.length > MAX_PROXIMAS_CONTAS
    || !proximas.every(item => proximaContaValida(item, moeda))) {
    throw new Error('Resposta inesperada do servidor.');
  }
  return {
    hoje,
    mesInicio,
    mesFim,
    moeda,
    saldoTotalCentavos: resumo.saldoTotalCentavos,
    saldoArquivadasCentavos: resumo.saldoArquivadasCentavos,
    saldoPrevistoFimMesCentavos: resumo.saldoPrevistoFimMesCentavos,
    receitasMesCentavos: resumo.receitasMesCentavos,
    despesasMesCentavos: resumo.despesasMesCentavos,
    resultadoMesCentavos: resumo.resultadoMesCentavos,
    despesasPorCategoria: despesas.map(item => ({
      categoriaId: item.categoriaId,
      nome: item.nome,
      cor: item.cor ?? null,
      centavos: item.centavos,
    })),
    proximasContas: proximas.map(normalizarProximaConta),
  };
}

/**
 * `GET /api/financas/resumo` — leitura pura do dashboard no "hoje" do espaço (RN-080).
 *
 * Sem query, corpo, `Idempotency-Key`, `versao` ou `Location`: a rota não aceita parâmetros e o servidor
 * deriva o espaço da sessão (nenhum id de espaço/usuário/data vai no request). O cliente só formata os
 * centavos/datas; o realizado, o previsto, os fluxos, o resultado e o agrupamento por raiz chegam prontos
 * (ADR-0003/RN-015/D243).
 */
export function resumo(server: string, token: string): Promise<ResumoFinanceiro> {
  return request<unknown>(server, RESUMO, {}, token).then(lerResumo);
}
