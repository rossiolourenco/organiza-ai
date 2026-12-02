import { dataApiValida, formatarDataApi } from './data';
import {
  CategoriaFinanceira, ContaFinanceira, FiltrosLancamentos, ROTULOS_STATUS_LANCAMENTO,
  ROTULOS_TIPO_LANCAMENTO, StatusLancamento, TipoLancamento,
} from '../../types/financas';
import { caminhoCategoria } from './lancamentos';

/**
 * Filtros da consulta de lançamentos no app (F1-T06-mobile, RF-032).
 *
 * A autoridade das regras é o servidor (spec F1-T06 §8.2); aqui ficam só a validação que evita uma consulta que
 * já nasce inválida (`de`/`ate`, `de > ate`, texto até 100) e a normalização do texto (NFC/`strip`). O texto é o
 * único filtro que **não** pode sair da memória da tela: descrição/observação do usuário não vai para
 * `AsyncStorage`/`SecureStore` (W4). Nenhum filtro altera valor, saldo ou ordem da resposta.
 */

/** Teto do `texto` de busca: acima disso a API responde 400 (spec §8.2). */
export const MAX_TEXTO_BUSCA = 100;

/** Consulta sem filtro: primeira página do espaço (o servidor decide a ordem `data desc`/`id desc`). */
export const FILTROS_VAZIOS: FiltrosLancamentos = Object.freeze({
  de: null,
  ate: null,
  contaId: null,
  categoriaId: null,
  status: null,
  tipo: null,
  texto: null,
});

/** Valores do formulário do bottom sheet (`texto` sempre string, vazia quando não há busca). */
export interface FormularioFiltros {
  de: string | null;
  ate: string | null;
  contaId: number | null;
  categoriaId: number | null;
  status: StatusLancamento | null;
  tipo: TipoLancamento | null;
  texto: string;
}

/** Formulário a partir dos filtros aplicados (abrir o bottom sheet com o recorte atual). */
export function formularioDosFiltros(filtros: FiltrosLancamentos): FormularioFiltros {
  return {
    de: filtros.de,
    ate: filtros.ate,
    contaId: filtros.contaId,
    categoriaId: filtros.categoriaId,
    status: filtros.status,
    tipo: filtros.tipo,
    texto: filtros.texto ?? '',
  };
}

/**
 * Normaliza o texto de busca (NFC + `strip`) e recusa vazio ou acima de 100.
 *
 * Espelha a borda: vazio = sem filtro; texto acima de 100 não é enviado (o formulário já bloqueia e mostra o
 * erro, e o serviço recusa antes do `fetch`).
 */
export function normalizarTextoBusca(texto: string | null | undefined): string | null {
  if (typeof texto !== 'string') return null;
  const normalizado = texto.normalize('NFC').trim();
  if (!normalizado || normalizado.length > MAX_TEXTO_BUSCA) return null;
  return normalizado;
}

/**
 * Erros locais do formulário de filtros, com o nome do campo da API.
 *
 * `de`/`ate` já vêm validados do `CampoData`, mas a checagem é repetida (defesa em profundidade) e `de > ate` é
 * barrado aqui — o servidor também responderia 400 em `ate`, e esse erro é exibido no mesmo campo.
 */
export function errosDoFormulario(formulario: FormularioFiltros): Record<string, string> {
  const erros: Record<string, string> = {};
  if (formulario.de !== null && !dataApiValida(formulario.de)) {
    erros.de = 'Data inválida. Use AAAA-MM-DD.';
  }
  if (formulario.ate !== null && !dataApiValida(formulario.ate)) {
    erros.ate = 'Data inválida. Use AAAA-MM-DD.';
  }
  if (formulario.de !== null && formulario.ate !== null
    && dataApiValida(formulario.de) && dataApiValida(formulario.ate)
    && formulario.de > formulario.ate) {
    erros.ate = 'A data final deve ser igual ou posterior à inicial.';
  }
  if (formulario.texto.length > MAX_TEXTO_BUSCA) {
    erros.texto = `A busca deve ter até ${MAX_TEXTO_BUSCA} caracteres.`;
  }
  return erros;
}

/** Filtros aplicáveis a partir do formulário (texto normalizado; vazio/sem valor não vira parâmetro). */
export function filtrosDoFormulario(formulario: FormularioFiltros): FiltrosLancamentos {
  return {
    de: formulario.de,
    ate: formulario.ate,
    contaId: formulario.contaId,
    categoriaId: formulario.categoriaId,
    status: formulario.status,
    tipo: formulario.tipo,
    texto: normalizarTextoBusca(formulario.texto),
  };
}

/** `true` quando ao menos um filtro (inclusive o texto em memória) está aplicado. */
export function filtrosAtivos(filtros: FiltrosLancamentos): boolean {
  return filtros.de !== null || filtros.ate !== null || filtros.contaId !== null
    || filtros.categoriaId !== null || filtros.status !== null || filtros.tipo !== null
    || (filtros.texto !== null && filtros.texto.trim() !== '');
}

/**
 * Resumo legível dos filtros aplicados (chips de contexto acima da lista).
 *
 * Só formata nomes/labels; nenhum valor financeiro e nenhum dado fora do recorte escolhido. O texto aparece entre
 * aspas, como o usuário digitou (já normalizado).
 */
export function resumoDosFiltros(
  filtros: FiltrosLancamentos,
  contas: readonly ContaFinanceira[],
  categorias: readonly CategoriaFinanceira[],
): string[] {
  const partes: string[] = [];
  const de = formatarDataApi(filtros.de) ?? null;
  const ate = formatarDataApi(filtros.ate) ?? null;
  if (de !== null && ate !== null) partes.push(`${de} a ${ate}`);
  else if (de !== null) partes.push(`a partir de ${de}`);
  else if (ate !== null) partes.push(`até ${ate}`);

  if (filtros.contaId !== null) {
    const conta = contas.find(item => item.id === filtros.contaId);
    partes.push(`Conta: ${conta ? String(conta.nome) : `#${filtros.contaId}`}`);
  }
  if (filtros.categoriaId !== null) {
    partes.push(`Categoria: ${caminhoCategoria(categorias, filtros.categoriaId) ?? `#${filtros.categoriaId}`}`);
  }
  if (filtros.status !== null) partes.push(`Status: ${ROTULOS_STATUS_LANCAMENTO[filtros.status]}`);
  if (filtros.tipo !== null) partes.push(`Tipo: ${ROTULOS_TIPO_LANCAMENTO[filtros.tipo]}`);
  if (filtros.texto !== null && filtros.texto.trim() !== '') partes.push(`Busca: “${filtros.texto}”`);
  return partes;
}
