import { lerCampos, lerCode, limparTexto, ProblemaApi } from '../../services/problem-details';

export type { ErroCampoApi, ProblemaApi } from '../../services/problem-details';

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

const MENSAGEM_GENERICA = 'Não foi possível concluir a ação. Tente novamente.';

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

export interface ErroDeTransporte {
  status?: number;
  message?: string;
  code?: string;
  campos?: Record<string, string>;
}

/**
 * Adapta o erro já sanitizado do transporte (`ApiError`: status/message/code/campos) para o formato que
 * `traduzirErroApi` entende, sem reler `detail` nem o corpo cru.
 *
 * O `ApiError` do app guarda `campos` (de `errors[]`) e a `message` já higienizada/limitada; reconstruir
 * o `errors[]` aqui mantém uma única tradução de mensagens (código conhecido, status e fallback) para
 * telas que usam `request` diretamente.
 */
export function traduzirErroDeTransporte(erro: ErroDeTransporte | null | undefined): ErroDeFormulario {
  const campos = erro?.campos && typeof erro.campos === 'object' ? erro.campos : {};
  const errors = Object.keys(campos).map(campo => ({ campo, mensagem: campos[campo] }));
  return traduzirErroApi({
    status: erro?.status,
    corpo: { message: erro?.message, code: erro?.code, errors },
  });
}

function criarCampos(): Record<string, string> {
  // Protótipo nulo: uma chave `toString`/`valueOf` vinda do servidor não colide com o Object.prototype.
  return Object.create(null) as Record<string, string>;
}

function lerCorpo(corpo: unknown): ProblemaApi | null {
  if (typeof corpo !== 'object' || corpo === null) return null;
  return corpo as ProblemaApi;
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
