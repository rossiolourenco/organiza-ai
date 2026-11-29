/**
 * Problem Details (RFC 9457) como a API responde (ADR-0007): `message` é mantido para compatibilidade,
 * `code` é estável e `errors[]` traz a validação por campo.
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

/** Texto e campos que o formulário consegue exibir, sem detalhe técnico do servidor. */
export interface ErroDeFormulario {
  mensagem: string;
  campos: Record<string, string>;
}

/**
 * Entrada de erro no transporte do app (RN/TS): o `status` HTTP (ou 0 em falha de rede/corpo inválido) e o corpo
 * já parseado (`corpo`). Equivale ao `HttpErrorResponse` do web (`status` + `error`).
 */
export interface ProblemaHttp {
  status?: number;
  corpo?: unknown;
}

const MENSAGENS_POR_CODIGO = new Map<string, string>([
  ['DADOS_INVALIDOS', 'Confira os dados informados e tente novamente.'],
  ['CONFLITO', 'Este registro foi alterado por outra pessoa. Recarregue e tente novamente.'],
  [
    'CHAVE_IDEMPOTENCIA_REUTILIZADA',
    'Esta ação já foi enviada com outros dados. Recarregue a página e tente novamente.',
  ],
  ['NAO_AUTENTICADO', 'Sua sessão expirou. Entre novamente para continuar.'],
]);

const CHAVES_PROIBIDAS = new Set(['__proto__', 'constructor', 'prototype']);
const MENSAGEM_GENERICA = 'Não foi possível concluir a ação. Tente novamente.';
const MAX_CAMPOS = 50;
const MAX_CARACTERES = 300;

// C0/C1, separadores de linha e controles bidirecionais (spoofing visual no formulário).
const CARACTERES_INVISIVEIS =
  /[\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069]/g;

/**
 * Converte um erro de transporte no que o formulário precisa: uma mensagem pt-BR e as mensagens por campo.
 *
 * - `message` e `errors[]` só são usados em 4xx de verdade (`status >= 400 && status < 500`) — 1xx/2xx/3xx,
 *   5xx, status 0 (rede) e corpo inválido caem em texto fixo;
 * - `code` conhecido tem texto próprio;
 * - `detail` nunca é lido, porque em 4xx ele é cópia de `message` (ADR-0007 e `security-core.md`);
 * - o texto exibido é higienizado (controles/bidi removidos) e limitado a 300 caracteres; no máximo 50 campos.
 */
export function traduzirErroApi(erro: ProblemaHttp): ErroDeFormulario {
  const status = typeof erro?.status === 'number' ? erro.status : 0;
  const corpo = lerCorpo(erro?.corpo);
  const erroExterno = status >= 400 && status < 500;

  const campos = erroExterno ? lerCampos(corpo?.errors) : criarCampos();

  if (erroExterno) {
    const codigo = lerCode(corpo);
    const mensagemDoCodigo = codigo ? MENSAGENS_POR_CODIGO.get(codigo) : undefined;
    if (mensagemDoCodigo) return { mensagem: mensagemDoCodigo, campos };

    const mensagem = limparTexto(corpo?.message);
    if (mensagem) return { mensagem, campos };
  }

  return { mensagem: mensagemPorStatus(status), campos };
}

function criarCampos(): Record<string, string> {
  // Protótipo nulo: uma chave `toString`/`valueOf` vinda do servidor não colide com o Object.prototype.
  return Object.create(null) as Record<string, string>;
}

function lerCorpo(corpo: unknown): ProblemaApi | null {
  if (typeof corpo !== 'object' || corpo === null) return null;
  return corpo as ProblemaApi;
}

/**
 * Código estável do Problem Details, apenas para 4xx, higienizado (controles/bidi) e sem chave de protótipo.
 * Devolve `undefined` quando ausente/inválido. Usado pelo `traduzirErroApi` e pelo `request()` (transporte).
 */
export function lerCode(corpo: unknown): string | undefined {
  if (typeof corpo !== 'object' || corpo === null) return undefined;
  const codigo = (corpo as ProblemaApi).code;
  if (typeof codigo !== 'string') return undefined;
  const limpo = limparTexto(codigo);
  if (!limpo || CHAVES_PROIBIDAS.has(limpo)) return undefined;
  return limpo;
}

/** Mapeia `errors[]` bem formado para `campos` (protótipo nulo, até 50 campos e 300 caracteres). */
export function lerCampos(erros: unknown): Record<string, string> {
  const campos = criarCampos();
  if (!Array.isArray(erros)) return campos;

  let aceitos = 0;
  for (const item of erros) {
    if (aceitos >= MAX_CAMPOS) break;
    if (typeof item !== 'object' || item === null) continue;

    const { campo, mensagem } = item as ErroCampoApi;
    if (typeof campo !== 'string' || typeof mensagem !== 'string') continue;

    const chave = campo.trim();
    const texto = limparTexto(mensagem);
    if (!chave || !texto || CHAVES_PROIBIDAS.has(chave)) continue;
    campos[chave] = texto;
    aceitos += 1;
  }
  return campos;
}

/** Remove caracteres de controle/bidi, normaliza espaços e limita o texto ao que o formulário exibe. */
function limparTexto(valor: unknown): string {
  if (typeof valor !== 'string') return '';
  return valor.replace(CARACTERES_INVISIVEIS, '').replace(/\s+/g, ' ').trim().slice(0, MAX_CARACTERES);
}

function mensagemPorStatus(status: number): string {
  if (status === 0) {
    return 'Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.';
  }
  if (status === 401) return 'Sua sessão expirou. Entre novamente para continuar.';
  if (status === 403) return 'Você não tem permissão para esta ação.';
  if (status === 404) return 'Não encontramos o que você procura.';
  if (status === 409) {
    return 'Este registro foi alterado por outra pessoa. Recarregue e tente novamente.';
  }
  if (status === 429) return 'Muitas tentativas. Aguarde um instante e tente novamente.';
  if (status >= 500) {
    return 'Não foi possível concluir a ação agora. Tente novamente em alguns instantes.';
  }
  return MENSAGEM_GENERICA;
}
