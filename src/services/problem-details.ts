/**
 * Parser genérico de Problem Details (RFC 9457) do transporte (ADR-0007), sem dependência do módulo Finanças.
 *
 * Fica em `src/services/` para que o núcleo (`api.ts`, Tarefas/Auth) consuma a sanitização de `code`/`errors[]`
 * sem acoplar-se a `src/domain/financas/` (rollback isolado, spec F0-T08 §7). A tradução para mensagens de
 * formulário continua em `src/domain/financas/problema-api.ts` (`traduzirErroApi`).
 */

export interface ProblemaApi {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  message?: string;
  code?: string;
  errors?: ErroCampoApi[];
}

export interface ErroCampoApi {
  campo: string;
  mensagem: string;
}

export const MAX_CAMPOS = 50;
export const MAX_CARACTERES = 300;
export const MAX_CARACTERES_CHAVE = 64;

const CHAVES_PROIBIDAS = new Set(['__proto__', 'constructor', 'prototype']);

// C0/C1, separadores de linha, controles bidirecionais e invisíveis de largura zero/BOM
// (spoofing visual no formulário).
const CARACTERES_INVISIVEIS =
  /[\u0000-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;

/** Remove caracteres de controle/bidi/invisíveis, normaliza espaços e limita o texto ao que o formulário exibe. */
export function limparTexto(valor: unknown): string {
  if (typeof valor !== 'string') return '';
  return valor.replace(CARACTERES_INVISIVEIS, '').replace(/\s+/g, ' ').trim().slice(0, MAX_CARACTERES);
}

/**
 * Código estável do Problem Details, higienizado (controles/bidi) e sem chave de protótipo.
 * Devolve `undefined` quando ausente/inválido.
 */
export function lerCode(corpo: unknown): string | undefined {
  if (typeof corpo !== 'object' || corpo === null) return undefined;
  const codigo = (corpo as ProblemaApi).code;
  if (typeof codigo !== 'string') return undefined;
  const limpo = limparTexto(codigo);
  if (!limpo || CHAVES_PROIBIDAS.has(limpo)) return undefined;
  return limpo;
}

/** Mapeia `errors[]` bem formado para `campos` (protótipo nulo, até 50 campos, 300 caracteres e chave até 64). */
export function lerCampos(erros: unknown): Record<string, string> {
  const campos = Object.create(null) as Record<string, string>;
  if (!Array.isArray(erros)) return campos;

  let aceitos = 0;
  for (const item of erros) {
    if (aceitos >= MAX_CAMPOS) break;
    if (typeof item !== 'object' || item === null) continue;

    const { campo, mensagem } = item as ErroCampoApi;
    if (typeof campo !== 'string' || typeof mensagem !== 'string') continue;

    const chave = limparTexto(campo).slice(0, MAX_CARACTERES_CHAVE);
    const texto = limparTexto(mensagem);
    if (!chave || !texto || CHAVES_PROIBIDAS.has(chave)) continue;
    campos[chave] = texto;
    aceitos += 1;
  }
  return campos;
}
