import { formatarDataApi } from './data';
import { formatarCentavos, moedaValida } from './dinheiro';
import {
  DadosLancamentoHistorico, EventoHistoricoLancamento, ROTULOS_TIPO_LANCAMENTO,
} from '../../types/financas';

/**
 * Histórico de alterações de um lançamento (F1-T06-mobile, RF-033/RN-112).
 *
 * A trilha devolve `antes`/`depois` como snapshots JSON. A tela mostra **só** os campos que conhece, na ordem em
 * que o usuário pensa no lançamento; campos desconhecidos (inclusive `ip`/`userAgent` de versões antigas) nunca são
 * renderizados. Nenhum valor é recalculado: a formatação usa a moeda do próprio evento e datas civis do contrato.
 */

/** Campo exibido no histórico, com os valores crus dos snapshots (podem ser `null`/ausentes). */
export interface CampoHistorico {
  campo: string;
  rotulo: string;
  antes: unknown;
  depois: unknown;
}

/** Ordem visual dos campos; `versao`, `id` e metadados técnicos ficam de fora. */
const CAMPOS_CONHECIDOS: readonly { campo: string; rotulo: string }[] = [
  { campo: 'tipo', rotulo: 'Tipo' },
  { campo: 'direcaoTransferencia', rotulo: 'Direção da transferência' },
  { campo: 'direcaoAjuste', rotulo: 'Direção do ajuste' },
  { campo: 'descricao', rotulo: 'Descrição' },
  { campo: 'valorCentavos', rotulo: 'Valor' },
  { campo: 'moeda', rotulo: 'Moeda' },
  { campo: 'data', rotulo: 'Data' },
  { campo: 'pagoEm', rotulo: 'Pagamento' },
  { campo: 'contaId', rotulo: 'Conta' },
  { campo: 'categoriaId', rotulo: 'Categoria' },
  { campo: 'observacao', rotulo: 'Observação' },
];

/** Rótulo pt-BR da operação; valores futuros são exibidos como vieram (sem detalhe interno). */
export function rotuloOperacao(operacao: string): string {
  switch (operacao.trim().toUpperCase()) {
    case 'CRIAR':
      return 'Criado';
    case 'ALTERAR':
      return 'Alterado';
    case 'EXCLUIR':
      return 'Excluído';
    default:
      return operacao;
  }
}

/**
 * Autor legível: "Você" para o usuário da sessão, `Usuário #id` para outro ator e "Autor não disponível" quando a
 * conta foi excluída (FK `SET NULL`). O id é o mesmo exposto pela API (a F4 revisa nomes no espaço compartilhado).
 */
export function autorDoEvento(evento: EventoHistoricoLancamento, usuarioId: number | null): string {
  if (evento.autorUsuarioId === null) return 'Autor não disponível';
  if (usuarioId !== null && evento.autorUsuarioId === usuarioId) return 'Você';
  return `Usuário #${evento.autorUsuarioId}`;
}

/**
 * Campos a mostrar no evento: criação/exclusão mostram o snapshot conhecido inteiro; alteração mostra só o que
 * mudou (comparação estrita, tratando ausente e `null` como o mesmo "sem valor"). Operações futuras com um só lado
 * do snapshot caem no mesmo formato de criação/exclusão.
 */
export function camposDoEvento(evento: EventoHistoricoLancamento): CampoHistorico[] {
  const operacao = evento.operacao.trim().toUpperCase();
  if (operacao === 'CRIAR') return doSnapshot(evento.depois, 'depois');
  if (operacao === 'EXCLUIR') return doSnapshot(evento.antes, 'antes');
  if (evento.antes === null || evento.depois === null) {
    return evento.depois !== null
      ? doSnapshot(evento.depois, 'depois') : doSnapshot(evento.antes, 'antes');
  }

  return CAMPOS_CONHECIDOS
    .filter(({ campo }) => !mesmoValor(evento.antes?.[campo], evento.depois?.[campo]))
    .map(({ campo, rotulo }) => ({
      campo,
      rotulo,
      antes: evento.antes?.[campo] ?? null,
      depois: evento.depois?.[campo] ?? null,
    }));
}

/** Moeda do evento (a mesma nos dois lados quando existir); `null` quando fora do contrato. */
export function moedaDoEvento(evento: EventoHistoricoLancamento): string | null {
  const moeda = evento.depois?.moeda ?? evento.antes?.moeda;
  return typeof moeda === 'string' && moedaValida(moeda) ? moeda : null;
}

/**
 * Texto de um valor do snapshot para a tela.
 *
 * Dinheiro usa `formatarCentavos` com a moeda do evento; datas civis viram `dd/mm/aaaa`; `null`/ausente vira `—`.
 * Conta/categoria aparecem como `#id` (o histórico não carrega as listas e o nome atual não é o histórico). Um
 * valor de tipo inesperado nunca vira `[object Object]`: cai em `—` ou no texto simples.
 */
export function textoDoValor(campo: string, valor: unknown, moeda: string | null): string {
  if (valor === null || valor === undefined || valor === '') return '—';
  switch (campo) {
    case 'tipo':
      return rotuloDoTipo(String(valor));
    case 'direcaoTransferencia':
      if (valor === 'SAIDA') return 'Saída';
      if (valor === 'ENTRADA') return 'Entrada';
      return String(valor);
    case 'direcaoAjuste':
      if (valor === 'POSITIVO') return 'Entrada';
      if (valor === 'NEGATIVO') return 'Saída';
      return String(valor);
    case 'valorCentavos':
      return typeof valor === 'number' && Number.isSafeInteger(valor) && moeda !== null
        ? formatarCentavos(valor, moeda) : '—';
    case 'data':
    case 'pagoEm':
      return formatarDataApi(typeof valor === 'string' ? valor : null) ?? '—';
    case 'contaId':
    case 'categoriaId':
      return typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0
        ? `#${valor}` : '—';
    default:
      return typeof valor === 'string' ? valor : '—';
  }
}

/** Rótulo do tipo sem herdar protótipo: um `tipo` desconhecido nunca vira objeto/`toString`. */
function rotuloDoTipo(tipo: string): string {
  return Object.prototype.hasOwnProperty.call(ROTULOS_TIPO_LANCAMENTO, tipo)
    ? ROTULOS_TIPO_LANCAMENTO[tipo as keyof typeof ROTULOS_TIPO_LANCAMENTO] : tipo;
}

function doSnapshot(
  dados: DadosLancamentoHistorico | null,
  lado: 'antes' | 'depois',
): CampoHistorico[] {
  if (dados === null) return [];
  return CAMPOS_CONHECIDOS
    .filter(({ campo }) => temValor(dados[campo]))
    .map(({ campo, rotulo }) => ({
      campo,
      rotulo,
      antes: lado === 'antes' ? dados[campo] : null,
      depois: lado === 'depois' ? dados[campo] : null,
    }));
}

function temValor(valor: unknown): boolean {
  return valor !== null && valor !== undefined && valor !== '';
}

function mesmoValor(antes: unknown, depois: unknown): boolean {
  if (antes === depois) return true;
  return !temValor(antes) && !temValor(depois);
}
