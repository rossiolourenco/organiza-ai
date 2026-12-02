import { CategoriaFinanceira, ContaFinanceira, TipoLancamentoComum } from '../../types/financas';

/**
 * Memória do **lançamento rápido** (F1-T09-mobile, D264/D269 do web).
 *
 * A conta e a categoria da última criação simples bem-sucedida são lembradas **somente em memória** do processo
 * (nunca `AsyncStorage`/`SecureStore`/URL/cookie/log — W4). A memória é por usuário: trocar de sessão reinicia os
 * padrões, e o 401 chama `limparMemoriaLancamentoRapido`. Só ids positivos entram; nada financeiro é guardado.
 *
 * A autoridade dos padrões continua sendo a lista carregada do servidor: um id lembrado só é reaplicado se o
 * registro ainda existir, estiver **ativo** e (na categoria) for da natureza do tipo. Sem padrão válido, o campo
 * fica vazio; não há fallback inventado para categoria. Nenhum valor é calculado aqui.
 */

/** Padrões lembrados na sessão do app (ids opacos, sem valor/descrição/moeda). */
export interface PadroesLancamentoRapido {
  contaId: number | null;
  categorias: Record<TipoLancamentoComum, number | null>;
}

const VAZIO: PadroesLancamentoRapido = {
  contaId: null,
  categorias: { DESPESA: null, RECEITA: null },
};

let dono: number | null = null;
let padroes: PadroesLancamentoRapido = VAZIO;
/**
 * Pedido de UI (sem dado financeiro) de abrir o formulário completo. Fica ligado ao **usuário** que pediu: se a
 * sessão troca antes de a aba consumir, o pedido não vaza para o próximo usuário.
 */
let solicitacao: { usuarioId: number | null } | null = null;

function idPositivo(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0;
}

/**
 * Vincula a memória à sessão atual. Chamado ao montar a tela: o primeiro acesso (ou a troca de usuário) começa
 * vazio; voltar para a aba no mesmo usuário preserva o que foi lembrado. Não grava nada fora da memória.
 */
export function iniciarMemoriaLancamentoRapido(usuarioId: number | null): void {
  if (dono === usuarioId) return;
  dono = usuarioId;
  padroes = VAZIO;
  if (solicitacao !== null && solicitacao.usuarioId !== usuarioId) solicitacao = null;
}

/** Esquece a conta/categoria lembradas e qualquer pedido de formulário (401, logout, exclusão de conta). */
export function limparMemoriaLancamentoRapido(): void {
  dono = null;
  padroes = VAZIO;
  solicitacao = null;
}

/**
 * Pede que a aba Lançamentos abra o **formulário completo** (criação simples em branco, com os quatro tipos) no
 * próximo foco. É intenção de UI em memória — nenhum valor, descrição ou rascunho é transferido (W4). O pedido é
 * do usuário atual e é descartado se outro usuário consumir/abrir a aba antes.
 */
export function solicitarFormularioCompleto(usuarioId: number | null): void {
  solicitacao = { usuarioId };
}

/**
 * Consome (uma vez) o pedido de abrir o formulário completo. A aba Lançamentos chama no foco com o usuário da
 * sessão; um pedido de outro usuário nunca é aplicado.
 */
export function consumirSolicitacaoFormularioCompleto(usuarioId: number | null): boolean {
  const solicitado = solicitacao !== null && solicitacao.usuarioId === usuarioId;
  solicitacao = null;
  return solicitado;
}

/**
 * Atualiza a memória **somente** com valores válidos de uma criação simples bem-sucedida. A categoria é lembrada
 * por natureza (despesa/receita têm categorias distintas); um id inválido não apaga o padrão anterior.
 */
export function lembrarPadroesLancamentoRapido(
  contaId: number | null,
  tipo: TipoLancamentoComum,
  categoriaId: number | null,
): void {
  if (idPositivo(contaId)) padroes = { ...padroes, contaId };
  if (idPositivo(categoriaId)) {
    padroes = {
      ...padroes,
      categorias: { ...padroes.categorias, [tipo]: categoriaId },
    };
  }
}

/**
 * Conta padrão do rápido: a lembrada se ainda estiver **ativa**; senão, a **única** conta ativa; senão, vazia
 * (RF-090.4/CA-web-3). Contas arquivadas nunca são oferecidas.
 */
export function contaPadraoLancamentoRapido(contas: readonly ContaFinanceira[]): number | null {
  const ativas = contas.filter(conta => !conta.arquivada && idPositivo(conta.id));
  if (padroes.contaId !== null && ativas.some(conta => conta.id === padroes.contaId)) {
    return padroes.contaId;
  }
  return ativas.length === 1 ? ativas[0].id : null;
}

/**
 * Categoria padrão do rápido: a lembrada **da natureza do tipo**, se ainda existir e estiver ativa; senão, vazia
 * (RF-090.5). Não há fallback para outra categoria.
 */
export function categoriaPadraoLancamentoRapido(
  categorias: readonly CategoriaFinanceira[],
  tipo: TipoLancamentoComum,
): number | null {
  const lembrada = padroes.categorias[tipo];
  if (lembrada === null) return null;
  const categoria = categorias.find(item => item.id === lembrada);
  if (!categoria || categoria.arquivada || categoria.natureza !== tipo) return null;
  return categoria.id;
}
