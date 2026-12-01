import { request } from './api';
import { dataApiValida } from '../domain/financas/data';
import { tipoContaValido } from '../domain/financas/contas';
import { moedaValida } from '../domain/financas/dinheiro';
import {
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
  return request<ContaFinanceira>(server, `${CONTAS}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(dados),
  }, token);
}

/** `POST /api/financas/contas/{id}/arquivar` — idempotente, sem corpo (RF-08). */
export function arquivar(server: string, token: string, id: number): Promise<ContaFinanceira> {
  return request<ContaFinanceira>(server, `${CONTAS}/${id}/arquivar`, { method: 'POST' }, token);
}

/** `POST /api/financas/contas/{id}/desarquivar` — a conta volta a ser editável (RF-08). */
export function desarquivar(server: string, token: string, id: number): Promise<ContaFinanceira> {
  return request<ContaFinanceira>(server, `${CONTAS}/${id}/desarquivar`, { method: 'POST' }, token);
}

/** `DELETE /api/financas/contas/{id}` — 204; inexistente/outro espaço responde 404 (RF-07). */
export function excluirConta(server: string, token: string, id: number): Promise<void> {
  return request<void>(server, `${CONTAS}/${id}`, { method: 'DELETE' }, token);
}
