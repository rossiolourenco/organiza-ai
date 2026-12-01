import {
  CategoriaFinanceira,
  NATUREZAS_CATEGORIA,
  NaturezaCategoria,
  ROTULOS_NATUREZA,
} from '../../types/financas';
import { corContaValida, iconeContaValido, nomeTextoValido } from './contas';

/**
 * Regras de UX das categorias financeiras (F1-T02, RC-03/RC-04), espelhando a borda.
 *
 * A autoridade continua sendo o servidor; estas funções evitam uma ida à API para erro previsível,
 * alimentam o formulário e montam a árvore de dois níveis (RN-070) na tela. Nenhum valor financeiro
 * é calculado aqui: categoria não guarda saldo, valor ou moeda.
 */

/** Limite de `nome` da API (`VARCHAR(60)`); o mesmo vale para os nomes do conjunto padrão. */
export const NOME_MAXIMO_CATEGORIA = 60;

/** Mesma regra de cor do contrato (RC-03): `#RRGGBB` ou nulo. */
export const corCategoriaValida = corContaValida;

/** Mesma regra de ícone do contrato (RC-03): slug `[a-z0-9-]` de 1 a 40, vazio ou nulo. */
export const iconeCategoriaValido = iconeContaValido;

/** `true` somente para as duas naturezas do contrato. */
export function naturezaCategoriaValida(valor: unknown): valor is NaturezaCategoria {
  return valor === 'RECEITA' || valor === 'DESPESA';
}

/** `true` para nome não vazio, até 60 caracteres, com conteúdo real e sem spoofing. */
export function nomeCategoriaValido(nome: string | null | undefined): boolean {
  return nomeTextoValido(nome, NOME_MAXIMO_CATEGORIA);
}

/** `categoriaPaiId` do contrato: nulo (raiz) ou inteiro positivo e seguro. */
export function categoriaPaiIdValido(valor: unknown): valor is number | null {
  return valor === null
    || (typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0);
}

/**
 * Mesma comparação de nome que a API usa na unicidade: NFC + `trim`, **sensível a caixa**.
 *
 * Usada apenas para explicar o 409 `CATEGORIA_DUPLICADA` quando o nome está reservado por uma
 * categoria arquivada; quem decide unicidade continua sendo o servidor.
 */
export function nomeComparavel(nome: string): string {
  return nome.normalize('NFC').trim();
}

/** Nível de uma categoria (natureza + pai): a unicidade da API vale dentro dele. */
export interface NivelCategoria {
  natureza: NaturezaCategoria;
  categoriaPaiId: number | null;
}

/** Existe categoria arquivada com o mesmo nome no mesmo nível da lista já carregada? */
export function arquivadaComMesmoNome(
  categorias: readonly CategoriaFinanceira[],
  nivel: NivelCategoria,
  nome: string,
): boolean {
  const alvo = nomeComparavel(nome);
  if (!alvo) return false;
  return categorias.some(categoria => categoria.arquivada
    && categoria.categoriaPaiId === nivel.categoriaPaiId
    && categoria.natureza === nivel.natureza
    && nomeComparavel(categoria.nome) === alvo);
}

/** Raiz com as filhas na ordem do servidor e a contagem real por estado (o filtro só esconde). */
export interface RamoCategoria {
  raiz: CategoriaFinanceira;
  filhas: CategoriaFinanceira[];
  filhasAtivas: number;
  filhasArquivadas: number;
}

/** Seção por natureza; a ordem é sempre despesa → receita (`NATUREZAS_CATEGORIA`). */
export interface SecaoCategorias {
  natureza: NaturezaCategoria;
  rotulo: string;
  ramos: RamoCategoria[];
}

/**
 * Monta a árvore que a tela desenha: seções por natureza, raízes e filhas na ordem do servidor.
 *
 * As filhas são indexadas pela lista **completa**: a contagem de uma raiz inclui as arquivadas mesmo
 * quando o filtro as esconde (RC-05), e o recorte do filtro fica só na árvore exibida. A API impede
 * filha ativa sob raiz arquivada (`CATEGORIA_COM_SUBCATEGORIAS`), então o filtro não cria órfãs
 * exibidas; a paginação (A3, ainda fora de escopo) exigirá tratar a filha cuja raiz ficou fora da
 * página.
 */
export function agruparCategorias(
  categorias: readonly CategoriaFinanceira[],
  mostrarArquivadas = true,
): SecaoCategorias[] {
  const filhasPorPai = new Map<number, CategoriaFinanceira[]>();
  for (const categoria of categorias) {
    const paiId = categoria.categoriaPaiId;
    if (paiId === null) continue;
    const filhas = filhasPorPai.get(paiId) ?? [];
    filhas.push(categoria);
    filhasPorPai.set(paiId, filhas);
  }

  const visiveis = mostrarArquivadas
    ? categorias : categorias.filter(categoria => !categoria.arquivada);

  const secoes: SecaoCategorias[] = [];
  for (const natureza of NATUREZAS_CATEGORIA) {
    const raizes = visiveis.filter(
      categoria => categoria.categoriaPaiId === null && categoria.natureza === natureza,
    );
    if (raizes.length === 0) continue;
    secoes.push({
      natureza,
      rotulo: ROTULOS_NATUREZA[natureza],
      ramos: raizes.map((raiz) => {
        const filhas = filhasPorPai.get(raiz.id) ?? [];
        return {
          raiz,
          filhas: filhas.filter(filha => mostrarArquivadas || !filha.arquivada),
          filhasAtivas: filhas.filter(filha => !filha.arquivada).length,
          filhasArquivadas: filhas.filter(filha => filha.arquivada).length,
        };
      }),
    });
  }
  return secoes;
}

/** Resumo pt-BR das subcategorias de uma raiz, contando as arquivadas (o motivo de um 409). */
export function resumoSubcategorias(ramo: RamoCategoria): string {
  if (ramo.filhasArquivadas === 0) {
    const total = ramo.filhasAtivas;
    return `${total} ${total === 1 ? 'subcategoria' : 'subcategorias'}`;
  }
  return `${ramo.filhasAtivas} ${ramo.filhasAtivas === 1 ? 'ativa' : 'ativas'} · `
    + `${ramo.filhasArquivadas} ${ramo.filhasArquivadas === 1 ? 'arquivada' : 'arquivadas'}`;
}
