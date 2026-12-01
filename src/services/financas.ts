import { request } from './api';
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

/**
 * Confere o shape mínimo de `GET /api/financas/contas` antes de a resposta virar lista na tela.
 *
 * O TypeScript não protege em runtime: uma resposta nula/objeto faria a tela lançar ao filtrar e ficar
 * presa em "Carregando". Corpo fora do contrato vira erro com "Tentar novamente".
 */
export function lerContas(body: unknown): ContaFinanceira[] {
  if (!Array.isArray(body)) throw new Error('Resposta inesperada do servidor.');
  return body as ContaFinanceira[];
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
