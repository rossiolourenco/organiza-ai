import { TIPOS_CONTA, TipoConta } from '../../types/financas';

/**
 * Validações de UX das contas financeiras (RC-03/RC-04), espelhando a borda.
 *
 * A autoridade continua sendo o servidor; estas funções evitam uma ida à API para erro previsível e são
 * usadas pelo formulário e pelos testes. Nenhum valor financeiro é calculado aqui.
 */

/** Caracteres de controle/HTML e invisíveis que o servidor recusa (D19/D24). Ranges compatíveis com Hermes. */
const CONTROLES_E_HTML = /[\u0000-\u001F\u007F-\u009F<>]/;
const INVISIVEIS = /[\u00AD\u061C\u180E\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/;
/** Fallback do conteúdo mínimo quando o runtime não aceita classes Unicode (`\p{...}`): cobre o pt-BR. */
const CONTEUDO_LATINO = /[0-9A-Za-zÀ-ÖØ-öø-ÿ]/;
const COR_VALIDA = /^#[0-9A-Fa-f]{6}$/;
const ICONE_VALIDO = /^[a-z0-9-]{1,40}$/;

/**
 * Regra completa da borda (D24), construída em runtime:
 * `^(?=.*[\p{L}\p{N}])[^\p{Cc}\p{Cf}\p{Cs}\p{Co}<>]*$`.
 *
 * O Hermes varia no suporte a classes Unicode; um literal com `\p` poderia quebrar o módulo no parse. A
 * construção em `new RegExp` dentro de `try` permite cair no fallback sem derrubar o app (o servidor
 * continua sendo a autoridade da regra completa).
 */
let regraDeNomeUnicode: RegExp | null | undefined;
function regraDeNome(): RegExp | null {
  if (regraDeNomeUnicode !== undefined) return regraDeNomeUnicode;
  try {
    regraDeNomeUnicode = new RegExp(
      '^(?=.*[\\p{L}\\p{N}])[^\\p{Cc}\\p{Cf}\\p{Cs}\\p{Co}<>]*$', 'u');
  } catch {
    regraDeNomeUnicode = null;
  }
  return regraDeNomeUnicode;
}

/** `true` quando o texto tem caractere invisível/bidi da lista recusada pela borda (D19/D24). */
export function invisiveisPresentes(texto: string): boolean {
  return INVISIVEIS.test(texto);
}

/** `true` somente para um dos cinco tipos do contrato. */
export function tipoContaValido(valor: unknown): valor is TipoConta {
  return typeof valor === 'string' && (TIPOS_CONTA as readonly string[]).includes(valor);
}

/**
 * Regra comum de nome financeiro (contas e categorias): não vazio, até `max` caracteres, com
 * conteúdo real e sem caracteres de controle/invisíveis/`<`/`>`. Contas usam 80 e categorias 60
 * (RC-03 das specs F1-T01/F1-T02); a autoridade continua sendo o servidor.
 */
export function nomeTextoValido(nome: string | null | undefined, max: number): boolean {
  if (typeof nome !== 'string') return false;
  const limpo = nome.trim();
  if (!limpo || limpo.length > max) return false;
  if (CONTROLES_E_HTML.test(limpo) || invisiveisPresentes(limpo)) return false;
  const regra = regraDeNome();
  // Sem classes Unicode no runtime, exige conteúdo latino (o servidor valida scripts completos).
  return regra ? regra.test(limpo) : CONTEUDO_LATINO.test(limpo);
}

/** `true` para nome de conta não vazio, até 80 caracteres, com conteúdo real e sem spoofing. */
export function nomeContaValido(nome: string | null | undefined): boolean {
  return nomeTextoValido(nome, 80);
}

/** `true` para `null`/ausente (cor opcional) ou `#RRGGBB`. */
export function corContaValida(valor: string | null | undefined): boolean {
  if (valor === null || valor === undefined) return true;
  return typeof valor === 'string' && COR_VALIDA.test(valor);
}

/** `true` para `null`/vazio (ícone opcional) ou slug minúsculo `[a-z0-9-]` de 1 a 40. */
export function iconeContaValido(valor: string | null | undefined): boolean {
  if (valor === null || valor === undefined || valor === '') return true;
  return typeof valor === 'string' && ICONE_VALIDO.test(valor);
}
