/**
 * Chave de idempotência dos envios financeiros (RN-100, ADR-0003).
 *
 * A API exige `Idempotency-Key` nas criações e devolve o mesmo resultado para a mesma chave + mesmo
 * conteúdo. A chave não é segredo nem dado da conta: é um identificador do envio, vinculado pelo
 * servidor ao espaço + hash do payload, e só precisa ser improvável de repetir.
 */

/** Fonte de aleatoriedade injetável no teste; o padrão é `globalThis.crypto`, quando existir. */
export interface FonteAleatoria {
  randomUUID?: () => string;
  getRandomValues?: (destino: Uint8Array) => Uint8Array;
}

/** Contador do último recurso: só é usado quando o runtime não oferece Web Crypto. */
let contadorLocal = 0;

function fontePadrao(): FonteAleatoria | undefined {
  return (globalThis as { crypto?: FonteAleatoria }).crypto;
}

/**
 * Gera uma chave para o header `Idempotency-Key`.
 *
 * Ordem: `randomUUID` → `getRandomValues` (32 hex) → último recurso documentado. O Hermes do React
 * Native 0.81 não traz Web Crypto, e o projeto não tem dependência nativa de criptografia; nesse caso
 * a chave usa tempo + contador + aleatório do runtime (D7 de `docs/auto/DECISOES-F1.md`). O risco de
 * colisão é limitado ao mesmo espaço no mesmo milissegundo e um payload diferente responderia 422
 * `CHAVE_IDEMPOTENCIA_REUTILIZADA`, nunca a criação silenciosa de dados trocados.
 */
export function chaveIdempotencia(fonte: FonteAleatoria | undefined = fontePadrao()): string {
  if (fonte && typeof fonte.randomUUID === 'function') {
    try {
      const chave = fonte.randomUUID();
      if (chave) return chave;
    } catch { /* fonte indisponível: segue para a próxima opção */ }
  }

  if (fonte && typeof fonte.getRandomValues === 'function') {
    try {
      const bytes = new Uint8Array(16);
      fonte.getRandomValues(bytes);
      return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    } catch { /* fonte indisponível: segue para o último recurso */ }
  }

  contadorLocal = (contadorLocal + 1) % 0x1000000;
  const aleatorio = `${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`;
  return `idem-${Date.now().toString(36)}-${contadorLocal.toString(36).padStart(5, '0')}-${aleatorio}`;
}
