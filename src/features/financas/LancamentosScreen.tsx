import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import {
  Badge, Button, Confirm, EmptyState, ErrorState, IconButton, Label, LoadingSkeleton, PremiumCard,
  Row, Screen, SectionHeader,
} from '../../components/ui';
import { useAuth } from '../../state/AuthProvider';
import { ApiError, isNetworkError } from '../../services/api';
import {
  acoesEmLote, atualizarAjuste, atualizarLancamento, atualizarTransferencia, consultarLancamentos,
  criarAjuste, criarLancamento, criarTransferencia, excluirAjuste, excluirLancamento,
  excluirTransferencia, listarCategorias, listarContas,
} from '../../services/financas';
import {
  AcaoLoteLancamento, AjusteSaldoCriacao, CategoriaFinanceira, ContaFinanceira, FiltrosLancamentos,
  LancamentoFinanceiro, LancamentoFinanceiroCriacao, ROTULOS_TIPO_LANCAMENTO, TransferenciaCriacao,
} from '../../types/financas';
import { dataHojeApi, formatarDataApi } from '../../domain/financas/data';
import { caminhoCategoria } from '../../domain/financas/lancamentos';
import {
  ajusteForaDoLote, nomeDoRegistro, rotuloDoAjuste, sinalDoLancamento,
} from '../../domain/financas/ajustes';
import {
  agruparLancamentos, avisoTransferenciaParcial, TransferenciaConsolidada,
} from '../../domain/financas/transferencias';
import { formatarCentavos, moedaValida } from '../../domain/financas/dinheiro';
import { chaveIdempotencia } from '../../domain/financas/idempotencia';
import {
  ErroDeFormulario, traduzirErroDeTransporte,
} from '../../domain/financas/problema-api';
import {
  FILTROS_VAZIOS, filtrosAtivos, resumoDosFiltros,
} from '../../domain/financas/consulta-lancamentos';
import {
  itensDoLote, MAX_ITENS_LOTE, naturezaDaSelecao, selecionarTodos,
} from '../../domain/financas/lote-lancamentos';
import { revisaoDasFinancas } from '../../domain/financas/revalidacao';
import { consumirSolicitacaoFormularioCompleto } from '../../domain/financas/lancamento-rapido';
import { tokens, useTheme } from '../../theme/ThemeProvider';
import { FiltrosLancamentosSheet } from './FiltrosLancamentosSheet';
import { CategoriaLoteSheet } from './CategoriaLoteSheet';
import { HistoricoLancamentoScreen } from './HistoricoLancamentoScreen';
import { LancamentoFormulario } from './LancamentoFormulario';
import { ModuloSeletor } from './ModuloSeletor';

/** Converte o erro do transporte no que a tela exibe; `detail`/corpo cru nunca são lidos. */
function problemaDe(erro: unknown): ErroDeFormulario {
  if (erro instanceof ApiError) return traduzirErroDeTransporte(erro);
  // Sem `ApiError`, não repassa `Error.message` cru (pode vir de qualquer camada): falha de rede usa
  // o texto padrão do transporte; o resto cai no genérico. Corpo fora do contrato também cai aqui.
  if (isNetworkError(erro)) return traduzirErroDeTransporte({ status: 0 });
  return { mensagem: 'Não foi possível concluir a ação. Tente novamente.', campos: {} };
}

function statusDe(erro: unknown): number {
  return erro instanceof ApiError ? erro.status : 0;
}

/** Rótulo do tipo sem herdar protótipo: `tipo` desconhecido do servidor nunca vira objeto/`toString`. */
function rotuloDoTipo(tipo: string): string {
  return Object.prototype.hasOwnProperty.call(ROTULOS_TIPO_LANCAMENTO, tipo)
    ? ROTULOS_TIPO_LANCAMENTO[tipo as keyof typeof ROTULOS_TIPO_LANCAMENTO] : String(tipo);
}

/**
 * Valor do lançamento para exibição: `formatarCentavos` + um prefixo `+`/`-` derivado do tipo/direção
 * (RN-012). O prefixo é sinal de **direção**, não aritmética: nenhuma soma/saldo é calculado aqui. Ajuste
 * sem direção e transferência ficam neutros (a transferência usa outro formatador).
 */
function valorFormatado(lancamento: LancamentoFinanceiro): string {
  if (!moedaValida(lancamento.moeda)) return '—';
  try {
    const sinal = sinalDoLancamento(lancamento);
    return `${sinal ? `${sinal} ` : ''}`
      + `${formatarCentavos(lancamento.valorCentavos, lancamento.moeda)}`;
  } catch {
    return '—';
  }
}

function LinhaLancamento({ lancamento, contas, categorias, bloqueado, selecionando, selecionado,
  onSelecionar, onHistorico, onEditar, onExcluir }: {
  lancamento: LancamentoFinanceiro;
  contas: ContaFinanceira[];
  categorias: CategoriaFinanceira[];
  bloqueado: boolean;
  selecionando: boolean;
  selecionado: boolean;
  onSelecionar: (lancamento: LancamentoFinanceiro) => void;
  onHistorico: (lancamento: LancamentoFinanceiro) => void;
  onEditar: (lancamento: LancamentoFinanceiro) => void;
  onExcluir: (lancamento: LancamentoFinanceiro) => void;
}) {
  const { colors } = useTheme();
  const descricao = String(lancamento.descricao);
  const conta = contas.find(item => item.id === lancamento.contaId) ?? null;
  const categoria = categorias.find(item => item.id === lancamento.categoriaId) ?? null;
  const data = formatarDataApi(lancamento.data) ?? '—';
  const ehAjuste = lancamento.tipo === 'AJUSTE';
  const registro = nomeDoRegistro(lancamento);
  const caminho = ehAjuste
    ? 'Sem categoria'
    : caminhoCategoria(categorias, lancamento.categoriaId) ?? '—';
  const status = lancamento.pagoEm === null
    ? 'Pendente' : `Pago em ${formatarDataApi(lancamento.pagoEm) ?? lancamento.pagoEm}`;
  const rotulo = ehAjuste ? rotuloDoAjuste(lancamento.direcaoAjuste)
    : rotuloDoTipo(lancamento.tipo);
  const tone = lancamento.tipo === 'RECEITA'
    || (ehAjuste && lancamento.direcaoAjuste === 'POSITIVO')
    ? 'success' : ehAjuste && lancamento.direcaoAjuste === 'NEGATIVO' ? 'danger' : 'neutral';
  const valorPositivo = lancamento.tipo === 'RECEITA'
    || (ehAjuste && lancamento.direcaoAjuste === 'POSITIVO');
  return <PremiumCard style={{ gap: tokens.space.sm }}>
    <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap', alignItems: 'flex-start' }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Label size="subtitle" weight="bold" numberOfLines={1}>{descricao}</Label>
        <Label muted size="micro" numberOfLines={1}>
          {data} · {conta ? String(conta.nome) : '—'} · {caminho}
        </Label>
        <Row>
          <Badge title={rotulo} tone={tone} />
          <Badge title={status} tone={lancamento.pagoEm === null ? 'warning' : 'success'} />
          {conta?.arquivada ? <Badge title="Conta arquivada" tone="muted" /> : null}
          {categoria?.arquivada ? <Badge title="Categoria arquivada" tone="muted" /> : null}
        </Row>
      </View>
      <Label weight="bold" style={{ fontVariant: ['tabular-nums'], color: valorPositivo
        ? colors.success : colors.text }}>{valorFormatado(lancamento)}</Label>
    </Row>
    <Row>
      {selecionando && !ehAjuste ? <Pressable accessibilityRole="checkbox"
        accessibilityLabel={`Selecionar lançamento ${descricao}`}
        accessibilityState={{ checked: selecionado, disabled: bloqueado }}
        disabled={bloqueado} onPress={() => onSelecionar(lancamento)}
        style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 14, alignItems: 'center',
          justifyContent: 'center', opacity: bloqueado ? 0.5 : pressed ? 0.75 : 1 })}>
        <Feather name={selecionado ? 'check-square' : 'square'} size={20}
          color={selecionado ? colors.primary : colors.muted} />
      </Pressable> : null}
      <IconButton icon="edit-2" label={`Editar ${registro} ${descricao}`}
        disabled={bloqueado || selecionando} onPress={() => onEditar(lancamento)} />
      <IconButton icon="clock" label={`Histórico do ${registro} ${descricao}`}
        disabled={bloqueado || selecionando} onPress={() => onHistorico(lancamento)} />
      <IconButton icon="trash-2" tone="danger" label={`Excluir ${registro} ${descricao}`}
        disabled={bloqueado || selecionando} onPress={() => onExcluir(lancamento)} />
    </Row>
  </PremiumCard>;
}

/**
 * Valor da transferência para exibição: formatado e **sem sinal** — a transferência é neutra e não entra
 * em receitas/despesas (RN-020/RN-022). Nenhuma soma é feita aqui.
 */
function valorTransferenciaFormatado(transferencia: TransferenciaConsolidada): string {
  if (!moedaValida(transferencia.moeda)) return '—';
  try {
    return formatarCentavos(transferencia.valorCentavos, transferencia.moeda);
  } catch {
    return '—';
  }
}

function textoStatus(pagoEm: string | null): string {
  return pagoEm === null
    ? 'Pendente' : `Pago em ${formatarDataApi(pagoEm) ?? pagoEm}`;
}

/** Alvo da confirmação de exclusão: o lançamento comum ou a transferência (unidade `grupoId`). */
type AlvoExclusao =
  | { tipo: 'LANCAMENTO'; lancamento: LancamentoFinanceiro }
  | { tipo: 'TRANSFERENCIA'; transferencia: TransferenciaConsolidada };

/** Alvo do histórico: o lançamento simples ou a perna carregada da transferência (só com id). */
interface AlvoHistorico {
  id: number;
  descricao: string;
}

function mensagemDoLote(acao: AcaoLoteLancamento, afetados: number): string {
  const quantidade = afetados === 1 ? '1 lançamento' : `${afetados} lançamentos`;
  switch (acao) {
    case 'MARCAR_PAGO':
      return `${quantidade} ${afetados === 1 ? 'marcado' : 'marcados'} como pago.`;
    case 'MARCAR_PENDENTE':
      return `${quantidade} ${afetados === 1 ? 'marcado' : 'marcados'} como pendente.`;
    case 'MUDAR_CATEGORIA':
      return `${quantidade} com a categoria atualizada.`;
    default:
      return `${quantidade} ${afetados === 1 ? 'excluído' : 'excluídos'}.`;
  }
}

/**
 * Linha única de uma transferência (F1-T04/RF-03).
 *
 * Mostra `Origem → Destino`, valor sem sinal e status por `pagoEm`; o par `completa` é editável/excluível
 * e o `parcial`/`divergente` fica somente leitura com o motivo explícito — o cliente nunca escolhe uma
 * perna/versão nem recalcula o valor (D134/D143 do web). A transferência **não** entra no lote: a unidade é o
 * par, editado/excluído pela rota própria (D198).
 */
function LinhaTransferencia({ transferencia, contas, bloqueado, selecionando, haMaisPaginas,
  onHistorico, onEditar, onExcluir }: {
  transferencia: TransferenciaConsolidada;
  contas: ContaFinanceira[];
  bloqueado: boolean;
  selecionando: boolean;
  /** `true` quando a consulta tem próxima página: a perna ausente pode estar nela (D198/D206). */
  haMaisPaginas: boolean;
  onHistorico: (transferencia: TransferenciaConsolidada) => void;
  onEditar: (transferencia: TransferenciaConsolidada) => void;
  onExcluir: (transferencia: TransferenciaConsolidada) => void;
}) {
  const { colors } = useTheme();
  const descricao = String(transferencia.descricao);
  const origem = contas.find(item => item.id === transferencia.contaOrigemId) ?? null;
  const destino = contas.find(item => item.id === transferencia.contaDestinoId) ?? null;
  const nomeOrigem = origem ? String(origem.nome) : '—';
  const nomeDestino = destino ? String(destino.nome) : '—';
  const data = formatarDataApi(transferencia.data) ?? '—';
  const status = textoStatus(transferencia.pagoEm);
  const completa = transferencia.estado === 'completa';
  const rotulo = `${descricao} (${nomeOrigem} → ${nomeDestino}, ${data})`;
  const contaArquivada = !!origem?.arquivada || !!destino?.arquivada;
  const temPerna = transferencia.pernaSaidaId !== null || transferencia.pernaEntradaId !== null;
  return <PremiumCard style={{ gap: tokens.space.sm }}>
    <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap', alignItems: 'flex-start' }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Label size="subtitle" weight="bold" numberOfLines={1}>{descricao}</Label>
        <Label muted size="micro" numberOfLines={1}>
          {data} · {nomeOrigem} → {nomeDestino}
        </Label>
        <Row>
          <Badge title="Transferência" tone="primary" />
          <Badge title={status} tone={transferencia.pagoEm === null ? 'warning' : 'success'} />
          {transferencia.estado === 'parcial'
            ? <Badge title="Par incompleto" tone="danger" /> : null}
          {transferencia.estado === 'divergente'
            ? <Badge title="Versões divergentes" tone="danger" /> : null}
          {contaArquivada ? <Badge title="Conta arquivada" tone="muted" /> : null}
        </Row>
        {transferencia.estado === 'parcial' ? <Label muted size="micro">
          {avisoTransferenciaParcial(haMaisPaginas)}
        </Label> : null}
        {transferencia.estado === 'divergente' ? <Label muted size="micro">
          Versões divergentes: recarregue a lista e tente de novo; se persistir, avise o suporte.
        </Label> : null}
      </View>
      <Label weight="bold" style={{ fontVariant: ['tabular-nums'], color: colors.text }}>
        {valorTransferenciaFormatado(transferencia)}
      </Label>
    </Row>
    <Row>
      <IconButton icon="edit-2" label={`Editar transferência ${rotulo}`}
        disabled={bloqueado || selecionando || !completa} onPress={() => onEditar(transferencia)} />
      <IconButton icon="clock" label={`Histórico da transferência ${rotulo}`}
        disabled={bloqueado || selecionando || !temPerna || transferencia.estado === 'parcial'}
        onPress={() => onHistorico(transferencia)} />
      <IconButton icon="trash-2" tone="danger" label={`Excluir transferência ${rotulo}`}
        disabled={bloqueado || selecionando || !completa} onPress={() => onExcluir(transferencia)} />
    </Row>
  </PremiumCard>;
}

/** Resultado de uma carga: o problema traduzido (ou `null`) e o status HTTP (0 = rede). */
interface ResultadoCarga {
  erro: ErroDeFormulario | null;
  status: number;
}

/**
 * Lançamentos financeiros no app (F1-T03/F1-T04/F1-T06, contrato §8).
 *
 * A lista usa **`GET /lancamentos/consulta`** (cursor keyset, `limite` 50, filtros e "Carregar mais"), em uma
 * `FlatList` virtualizada; pull-to-refresh recarrega a primeira página. Os filtros ficam em bottom sheet e só
 * existem no estado da tela (o texto de busca nunca vai para storage). A seleção opera **lançamentos simples** com
 * `{id, versao}` e as quatro ações atômicas do lote, sem `Idempotency-Key`; transferência é uma unidade em par e
 * fica fora (D198). O histórico abre em tela própria, por lançamento/perna, sem IP/UA. Lançamentos + contas +
 * categorias são carregados em conjunto; cria/edita com `Idempotency-Key`/`versao` como antes. Nenhum valor
 * financeiro é calculado, somado ou persistido no aparelho.
 */
export default function LancamentosScreen() {
  const { session, expire } = useAuth();
  const { colors } = useTheme();

  const server = session?.server;
  const token = session?.token;
  const usuarioId = session?.id ?? null;

  const [lancamentos, setLancamentos] = useState<LancamentoFinanceiro[]>([]);
  const [proximoCursor, setProximoCursor] = useState<string | null>(null);
  const [temMais, setTemMais] = useState(false);
  const [contas, setContas] = useState<ContaFinanceira[]>([]);
  const [categorias, setCategorias] = useState<CategoriaFinanceira[]>([]);
  const [filtros, setFiltros] = useState<FiltrosLancamentos>(FILTROS_VAZIOS);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [filtrosChave, setFiltrosChave] = useState(0);
  const [errosFiltros, setErrosFiltros] = useState<Record<string, string>>({});
  const [carregando, setCarregando] = useState(true);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [formAberto, setFormAberto] = useState(false);
  const [formChave, setFormChave] = useState(0);
  /** Pedido vindo do lançamento rápido ("Usar formulário completo"): abrir a criação simples em branco. */
  const [pedidoFormularioCompleto, setPedidoFormularioCompleto] = useState(false);
  const [editando, setEditando] = useState<LancamentoFinanceiro | null>(null);
  const [editandoTransferencia, setEditandoTransferencia] =
    useState<TransferenciaConsolidada | null>(null);
  const [confirmando, setConfirmando] = useState<AlvoExclusao | null>(null);
  const [historico, setHistorico] = useState<AlvoHistorico | null>(null);
  const [esperaSegundos, setEsperaSegundos] = useState<number | null>(null);

  const [selecionando, setSelecionando] = useState(false);
  const [selecionados, setSelecionados] = useState<Set<number>>(() => new Set());
  const [avisoSelecao, setAvisoSelecao] = useState<string | null>(null);
  const [enviandoLote, setEnviandoLote] = useState(false);
  const [categoriaLoteAberta, setCategoriaLoteAberta] = useState(false);
  const [errosCategoriaLote, setErrosCategoriaLote] = useState<Record<string, string>>({});
  const [confirmandoLote, setConfirmandoLote] = useState(false);

  const geracao = useRef(0);
  const montado = useRef(true);
  const timerEspera = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Trava síncrona do envio: dois toques no mesmo frame não disparam duas criações. */
  const enviando = useRef(false);
  /** Trava síncrona das ações da lista (excluir/filtros) contra duplo toque. */
  const acaoEmVoo = useRef(false);
  /** Trava síncrona do lote: um envio por vez. */
  const loteEmVoo = useRef(false);
  /** Trava síncrona do "Carregar mais" (o cursor só avança com a resposta). */
  const maisEmVoo = useRef(false);
  /** Chave pendente do envio: reusa na retentativa do mesmo payload e renova ao mudar os dados. */
  const chavePendente = useRef<{ chave: string; impressao: string } | null>(null);
  /** Revisão das escritas financeiras vista pela tela: só recarrega no foco quando outra aba escreveu. */
  const revisaoVista = useRef(revisaoDasFinancas());
  /** `abrirNova` atualizado a cada render para o efeito do pedido do rápido (sem reexecutar por dependência). */
  const abrirNovaRef = useRef(abrirNova);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      if (timerEspera.current) clearTimeout(timerEspera.current);
    };
  }, []);

  const carregar = useCallback(async (
    filtrosAtuais: FiltrosLancamentos,
    opcoes: { preservarMensagem?: boolean; descartarRecorteEm404?: boolean } = {},
  ): Promise<ResultadoCarga> => {
    const { preservarMensagem = false, descartarRecorteEm404 = true } = opcoes;
    if (!server || !token) { setCarregando(false); return { erro: null, status: 0 }; }
    const atual = ++geracao.current;
    maisEmVoo.current = false;
    setCarregando(true);
    setCarregandoMais(false);
    if (!preservarMensagem) { setErro(null); setErroCarga(null); }
    try {
      // Carga conjunta (D108 do web): a consulta + os selects completos do formulário. A consulta falha em
      // qualquer item fora do contrato; contas/categorias resolvem nomes do histórico e do filtro.
      const [consulta, listaContas, listaCategorias] = await Promise.all([
        consultarLancamentos(server, token, filtrosAtuais),
        listarContas(server, token, true),
        listarCategorias(server, token, true),
      ]);
      if (atual !== geracao.current || !montado.current) return { erro: null, status: 0 };
      setLancamentos(consulta.itens);
      setProximoCursor(consulta.proximoCursor);
      setTemMais(consulta.temMais);
      setContas(listaContas);
      setCategorias(listaCategorias);
      setErroCarga(null);
      // Uma recarga relê a versão dos itens: a seleção guardada não vale mais (RN-103/D199).
      setSelecionando(false);
      setSelecionados(new Set());
      setAvisoSelecao(null);
      return { erro: null, status: 0 };
    } catch (e) {
      if (atual !== geracao.current || !montado.current) return { erro: null, status: statusDe(e) };
      const status = statusDe(e);
      // 404 com conta/categoria no recorte: o registro do filtro não existe mais (ou é de outro espaço) e o
      // retry repetiria o erro. Descarta **conta/categoria**, recarrega UMA vez e explica qual filtro caiu
      // (espelho do D206/D207 do web). A rota também responde 404 com a flag desligada: nesse caso a recarga
      // falha de novo e o erro fica visível — a segunda tentativa não descarta outra vez (sem laço).
      if (status === 404 && descartarRecorteEm404
        && (filtrosAtuais.contaId !== null || filtrosAtuais.categoriaId !== null)) {
        const tinhaConta = filtrosAtuais.contaId !== null;
        const tinhaCategoria = filtrosAtuais.categoriaId !== null;
        const semRecorte: FiltrosLancamentos = { ...filtrosAtuais, contaId: null, categoriaId: null };
        setFiltros(semRecorte);
        setSelecionando(false);
        setSelecionados(new Set());
        setAvisoSelecao(null);
        const resultado = await carregar(semRecorte, {
          preservarMensagem: true, descartarRecorteEm404: false,
        });
        if (!montado.current) return { erro: null, status: 0 };
        const aviso = tinhaConta && tinhaCategoria
          ? 'Não encontramos a conta nem a categoria do filtro. '
            + 'O recorte foi removido e a lista, recarregada.'
          : tinhaConta
            ? 'Não encontramos a conta do filtro. '
              + 'O filtro de conta foi removido e a lista, recarregada.'
            : 'Não encontramos a categoria do filtro. '
              + 'O filtro de categoria foi removido e a lista, recarregada.';
        setErro(anterior => (anterior ? `${anterior} ${aviso}` : aviso));
        return resultado;
      }
      const problema = problemaDe(e);
      setErroCarga(problema.mensagem);
      if (status === 401) {
        if (token) expire(token);
      }
      return { erro: problema, status };
    } finally {
      if (atual === geracao.current && montado.current) setCarregando(false);
    }
  }, [server, token, expire]);

  useEffect(() => {
    // Troca/expiração de sessão: descarta qualquer estado da sessão anterior preso em refs/timers, em
    // vez de depender só do unmount (auditoria da F1-T04). O contador invalida cargas em voo.
    geracao.current += 1;
    chavePendente.current = null;
    enviando.current = false;
    acaoEmVoo.current = false;
    loteEmVoo.current = false;
    maisEmVoo.current = false;
    if (timerEspera.current) {
      clearTimeout(timerEspera.current);
      timerEspera.current = null;
    }
    setConfirmando(null);
    setEsperaSegundos(null);
    setLancamentos([]);
    setProximoCursor(null);
    setTemMais(false);
    setContas([]);
    setCategorias([]);
    setFiltros(FILTROS_VAZIOS);
    setFiltrosAbertos(false);
    setErrosFiltros({});
    setFormAberto(false);
    setPedidoFormularioCompleto(false);
    setEditando(null);
    setEditandoTransferencia(null);
    setHistorico(null);
    setSelecionando(false);
    setSelecionados(new Set());
    setAvisoSelecao(null);
    setCategoriaLoteAberta(false);
    setErrosCategoriaLote({});
    setConfirmandoLote(false);
    setErro(null);
    setErroCarga(null);
    setFeedback(null);
    void carregar(FILTROS_VAZIOS);
  }, [carregar]);

  // O efeito de foco lê sempre o `carregar`/recorte mais recente sem trocar de identidade a cada render.
  const carregarRef = useRef(carregar);
  const filtrosRef = useRef(filtros);
  useEffect(() => { carregarRef.current = carregar; }, [carregar]);
  useEffect(() => { filtrosRef.current = filtros; }, [filtros]);

  useFocusEffect(useCallback(() => {
    // "Usar formulário completo" do rápido: só a intenção de UI do mesmo usuário é lembrada (sem rascunho).
    if (consumirSolicitacaoFormularioCompleto(usuarioId)) setPedidoFormularioCompleto(true);
    // Escrita feita em outra aba (ex.: lançamento rápido) invalida a lista: recarrega a primeira página
    // com o recorte atual. Sem escrita, o foco não dispara requisição (não há cache de dado financeiro).
    if (revisaoDasFinancas() !== revisaoVista.current) {
      revisaoVista.current = revisaoDasFinancas();
      void carregarRef.current(filtrosRef.current, { preservarMensagem: true });
    }
  }, [usuarioId]));

  useEffect(() => { abrirNovaRef.current = abrirNova; });

  useEffect(() => {
    // Abre a criação simples em branco depois da carga; se já há formulário/edição/histórico, não substitui
    // o rascunho existente — o pedido só direciona a aba para o formulário completo.
    if (!pedidoFormularioCompleto || carregando) return;
    setPedidoFormularioCompleto(false);
    if (erroCarga || formAberto || editando || editandoTransferencia || historico || selecionando) return;
    abrirNovaRef.current();
  }, [pedidoFormularioCompleto, carregando, erroCarga, formAberto, editando,
    editandoTransferencia, historico, selecionando]);

  const acoesBloqueadas = salvando || ocupado || enviandoLote || carregando
    || esperaSegundos !== null;

  function limparMensagens() {
    setErro(null);
    setErrosCampo({});
    setFeedback(null);
  }

  function fecharFormulario() {
    // A chave vale só para a sessão do formulário aberta: fechar/abrir de novo renova o envio, mesmo
    // com payload idêntico (D42). A retentativa sem fechar continua reusando a mesma chave.
    chavePendente.current = null;
    setEditando(null);
    setEditandoTransferencia(null);
    setFormAberto(false);
    setFormChave(chave => chave + 1);
  }

  function abrirNova() {
    if (acoesBloqueadas || erroCarga) return;
    chavePendente.current = null;
    limparMensagens();
    setEditando(null);
    setEditandoTransferencia(null);
    setFormAberto(true);
    setFormChave(chave => chave + 1);
  }

  function abrirEdicao(lancamento: LancamentoFinanceiro) {
    if (acoesBloqueadas || erroCarga || selecionando) return;
    chavePendente.current = null;
    limparMensagens();
    setEditandoTransferencia(null);
    setEditando(lancamento);
    setFormAberto(true);
    setFormChave(chave => chave + 1);
  }

  function abrirEdicaoTransferencia(transferencia: TransferenciaConsolidada) {
    if (acoesBloqueadas || erroCarga || selecionando) return;
    // Só o par canônico e com grupo conhecido é editável; os demais já vêm com a ação desabilitada.
    if (transferencia.estado !== 'completa' || !transferencia.grupoId) return;
    chavePendente.current = null;
    limparMensagens();
    setEditando(null);
    setEditandoTransferencia(transferencia);
    setFormAberto(true);
    setFormChave(chave => chave + 1);
  }

  function abrirHistorico(id: number, descricao: string) {
    if (acoesBloqueadas || formAberto) return;
    // O histórico é uma tela própria dentro da aba; o id é o da perna/lançamento carregado (nunca de URL).
    setHistorico({ id, descricao });
  }

  function chaveDoEnvio(
    dados: LancamentoFinanceiroCriacao | TransferenciaCriacao | AjusteSaldoCriacao,
  ): string {
    const impressao = JSON.stringify(dados);
    const atual = chavePendente.current;
    if (!atual || atual.impressao !== impressao) {
      chavePendente.current = { chave: chaveIdempotencia(), impressao };
    }
    const pendente = chavePendente.current;
    return pendente ? pendente.chave : '';
  }

  function iniciarEspera(segundos: number) {
    if (timerEspera.current) clearTimeout(timerEspera.current);
    setEsperaSegundos(segundos);
    timerEspera.current = setTimeout(() => {
      timerEspera.current = null;
      if (montado.current) setEsperaSegundos(null);
    }, segundos * 1000);
  }

  function removerEdicaoSeFor(lancamentoId: number) {
    if (editando?.id !== lancamentoId) return;
    chavePendente.current = null;
    setEditando(null);
    setFormAberto(false);
    setFormChave(chave => chave + 1);
  }

  function removerEdicaoTransferenciaSeFor(grupoId: string) {
    if (editandoTransferencia?.grupoId !== grupoId) return;
    chavePendente.current = null;
    setEditandoTransferencia(null);
    setFormAberto(false);
    setFormChave(chave => chave + 1);
  }

  function tratarErroDeEscrita(e: unknown, ehEdicao: boolean) {
    const problema = problemaDe(e);
    const status = statusDe(e);

    // 401: a sessão já caiu; não deixa dado financeiro digitado nem a chave presa em memória.
    if (status === 401) {
      chavePendente.current = null;
      fecharFormulario();
      if (token) expire(token);
    }

    // Versão vencida, conta/categoria arquivada ou lançamento excluído em outra sessão: a edição não
    // continua com estado velho (D32/D113); recarrega e encerra o formulário. Na criação (POST) o
    // formulário e a chave são preservados para a retentativa.
    if (ehEdicao && (status === 409 || status === 404)) {
      fecharFormulario();
      void carregar(filtros, { preservarMensagem: true });
    }

    if (status === 429 && e instanceof ApiError && e.retryAfterSegundos !== null) {
      iniciarEspera(e.retryAfterSegundos);
    }

    // 422 de chave já usada com outro conteúdo: a chave pendente não serve para a retentativa.
    if (e instanceof ApiError && e.code === 'CHAVE_IDEMPOTENCIA_REUTILIZADA') {
      chavePendente.current = null;
    }

    // Gravado depois do reset/recarga para a mensagem da escrita não ser sobrescrita por erro de carga.
    setErro(problema.mensagem);
    setErrosCampo(problema.campos);
  }

  function tratarErroDeAcao(e: unknown, lancamentoId: number) {
    const problema = problemaDe(e);
    const status = statusDe(e);
    setConfirmando(null);

    if (status === 401) {
      chavePendente.current = null;
      fecharFormulario();
      if (token) expire(token);
    }
    if (status === 409 || status === 404) {
      removerEdicaoSeFor(lancamentoId);
      void carregar(filtros, { preservarMensagem: true });
    }
    if (status === 429 && e instanceof ApiError && e.retryAfterSegundos !== null) {
      iniciarEspera(e.retryAfterSegundos);
    }
    setErro(problema.mensagem);
  }

  function tratarErroDeAcaoTransferencia(e: unknown, grupoId: string) {
    const problema = problemaDe(e);
    const status = statusDe(e);
    setConfirmando(null);

    if (status === 401) {
      chavePendente.current = null;
      fecharFormulario();
      if (token) expire(token);
    }
    if (status === 409 || status === 404) {
      removerEdicaoTransferenciaSeFor(grupoId);
      void carregar(filtros, { preservarMensagem: true });
    }
    if (status === 429 && e instanceof ApiError && e.retryAfterSegundos !== null) {
      iniciarEspera(e.retryAfterSegundos);
    }
    setErro(problema.mensagem);
  }

  async function salvar(dados: LancamentoFinanceiroCriacao) {
    if (!server || !token || enviando.current || acoesBloqueadas) return;
    enviando.current = true;
    limparMensagens();
    setSalvando(true);
    const edicao = editando;
    try {
      if (edicao) {
        await atualizarLancamento(server, token, edicao.id, { ...dados, versao: edicao.versao });
        setFeedback('Lançamento atualizado.');
      } else {
        await criarLancamento(server, token, dados, chaveDoEnvio(dados));
        setFeedback('Lançamento criado.');
      }
      chavePendente.current = null;
      fecharFormulario();
      await carregar(filtros);
    } catch (e) {
      tratarErroDeEscrita(e, !!edicao);
    } finally {
      enviando.current = false;
      if (montado.current) setSalvando(false);
    }
  }

  async function salvarTransferencia(dados: TransferenciaCriacao) {
    if (!server || !token || enviando.current || acoesBloqueadas) return;
    const edicao = editandoTransferencia;
    if (edicao && !edicao.grupoId) return;
    enviando.current = true;
    limparMensagens();
    setSalvando(true);
    try {
      if (edicao && edicao.grupoId) {
        await atualizarTransferencia(server, token, edicao.grupoId,
          { ...dados, versao: edicao.versao });
        setFeedback('Transferência atualizada.');
      } else {
        await criarTransferencia(server, token, dados, chaveDoEnvio(dados));
        setFeedback('Transferência criada.');
      }
      chavePendente.current = null;
      fecharFormulario();
      await carregar(filtros);
    } catch (e) {
      tratarErroDeEscrita(e, !!edicao);
    } finally {
      enviando.current = false;
      if (montado.current) setSalvando(false);
    }
  }

  /**
   * Cria/edita um ajuste pela **rota própria** (`/financas/ajustes`): `POST` com `Idempotency-Key` na
   * criação e `PUT` com a `versao` lida na edição. A rota individual de lançamento nunca é usada para
   * ajuste (a API responde 422 `AJUSTE_EM_ROTA_PROPRIA`, D221/D236), então o caminho é único.
   */
  async function salvarAjuste(dados: AjusteSaldoCriacao) {
    if (!server || !token || enviando.current || acoesBloqueadas) return;
    const edicao = editando?.tipo === 'AJUSTE' ? editando : null;
    enviando.current = true;
    limparMensagens();
    setSalvando(true);
    try {
      if (edicao) {
        await atualizarAjuste(server, token, edicao.id, { ...dados, versao: edicao.versao });
        setFeedback('Ajuste atualizado.');
      } else {
        await criarAjuste(server, token, dados, chaveDoEnvio(dados));
        setFeedback('Ajuste criado.');
      }
      chavePendente.current = null;
      fecharFormulario();
      await carregar(filtros);
    } catch (e) {
      tratarErroDeEscrita(e, !!edicao);
    } finally {
      enviando.current = false;
      if (montado.current) setSalvando(false);
    }
  }

  async function executarAcao(lancamento: LancamentoFinanceiro, mensagem: string) {
    if (!server || !token || acoesBloqueadas || acaoEmVoo.current) return;
    acaoEmVoo.current = true;
    limparMensagens();
    setOcupado(true);
    try {
      // Ajuste tem rota própria (`DELETE /ajustes/{id}`); o lançamento comum usa `/lancamentos/{id}`.
      if (lancamento.tipo === 'AJUSTE') {
        await excluirAjuste(server, token, lancamento.id);
      } else {
        await excluirLancamento(server, token, lancamento.id);
      }
      setFeedback(mensagem);
      removerEdicaoSeFor(lancamento.id);
      await carregar(filtros, { preservarMensagem: true });
    } catch (e) {
      tratarErroDeAcao(e, lancamento.id);
    } finally {
      acaoEmVoo.current = false;
      if (montado.current) setOcupado(false);
    }
  }

  async function executarExclusaoTransferencia(
    transferencia: TransferenciaConsolidada,
    mensagem: string,
  ) {
    if (!server || !token || acoesBloqueadas || acaoEmVoo.current) return;
    // Defesa em profundidade (D143 do web): só o par canônico e com grupo conhecido é excluível; a ação
    // já nasce desabilitada nos demais estados, mas o estado pode mudar entre a confirmação e o envio.
    if (transferencia.estado !== 'completa') return;
    if (!transferencia.grupoId) return;
    const grupoId = transferencia.grupoId;
    acaoEmVoo.current = true;
    limparMensagens();
    setOcupado(true);
    try {
      await excluirTransferencia(server, token, grupoId);
      setFeedback(mensagem);
      removerEdicaoTransferenciaSeFor(grupoId);
      await carregar(filtros, { preservarMensagem: true });
    } catch (e) {
      tratarErroDeAcaoTransferencia(e, grupoId);
    } finally {
      acaoEmVoo.current = false;
      if (montado.current) setOcupado(false);
    }
  }

  /** Recarrega a primeira página (sem cursor) com o recorte aplicado; usado após escrita/lote/refresh. */
  async function recarregarPrimeiraPagina(preservarMensagem = false) {
    await carregar(filtros, { preservarMensagem });
  }

  async function carregarMais() {
    if (!server || !token || proximoCursor === null || maisEmVoo.current
      || carregando || carregandoMais || esperaSegundos !== null) return;
    maisEmVoo.current = true;
    const atual = geracao.current;
    const cursor = proximoCursor;
    setCarregandoMais(true);
    setErro(null);
    try {
      const consulta = await consultarLancamentos(server, token, filtros, { cursor });
      if (atual !== geracao.current || !montado.current) return;
      // Dedupe por id: o keyset não é snapshot e uma linha pode repetir entre páginas (D193).
      setLancamentos(atuais => {
        const vistos = new Set(atuais.map(item => item.id));
        return [...atuais, ...consulta.itens.filter(item => !vistos.has(item.id))];
      });
      setProximoCursor(consulta.proximoCursor);
      setTemMais(consulta.temMais);
    } catch (e) {
      if (atual !== geracao.current || !montado.current) return;
      if (statusDe(e) === 401 && token) {
        expire(token);
        return;
      }
      setErro(problemaDe(e).mensagem);
    } finally {
      maisEmVoo.current = false;
      if (montado.current) setCarregandoMais(false);
    }
  }

  async function aplicarFiltros(novos: FiltrosLancamentos) {
    if (acoesBloqueadas) return;
    setSelecionando(false);
    setSelecionados(new Set());
    const anteriores = filtros;
    setFiltros(novos);
    const resultado = await carregar(novos);
    // 400 por campo: a lista mantém o recorte anterior (não aplica um filtro inválido) e o sheet mostra o
    // erro no campo — o usuário corrige e aplica de novo (o servidor continua sendo a autoridade).
    if (resultado.status === 400 && resultado.erro
      && Object.keys(resultado.erro.campos).length > 0) {
      setFiltros(anteriores);
      setErroCarga(null);
      setErrosFiltros(resultado.erro.campos);
      return;
    }
    setErrosFiltros({});
    setFiltrosAbertos(false);
    setFiltrosChave(chave => chave + 1);
  }

  function abrirFiltros() {
    if (acoesBloqueadas || formAberto) return;
    setErrosFiltros({});
    setFiltrosChave(chave => chave + 1);
    setFiltrosAbertos(true);
  }

  function limparFiltros() {
    if (acoesBloqueadas) return;
    void aplicarFiltros(FILTROS_VAZIOS);
  }

  function limparSelecao() {
    setSelecionando(false);
    setSelecionados(new Set());
    setAvisoSelecao(null);
  }

  function alternarSelecao(lancamento: LancamentoFinanceiro) {
    if (acoesBloqueadas) return;
    // Transferência é um par e ajuste tem rota própria: os dois ficam fora do lote (D198/D235).
    if (lancamento.tipo === 'TRANSFERENCIA' || ajusteForaDoLote(lancamento)) return;
    setAvisoSelecao(null);
    const proximo = new Set(selecionados);
    if (proximo.has(lancamento.id)) {
      proximo.delete(lancamento.id);
    } else {
      if (proximo.size >= MAX_ITENS_LOTE) {
        setAvisoSelecao(`Selecione no máximo ${MAX_ITENS_LOTE} lançamentos por vez.`);
        return;
      }
      proximo.add(lancamento.id);
    }
    setSelecionados(proximo);
  }

  function selecionarTodosCarregados() {
    if (acoesBloqueadas) return;
    const linhasAtuais = agruparLancamentos(lancamentos);
    const { ids, excedeu } = selecionarTodos(linhasAtuais);
    if (ids.length === 0) {
      setAvisoSelecao('Nenhum lançamento simples carregado para selecionar.');
      return;
    }
    setSelecionados(new Set(ids));
    setAvisoSelecao(excedeu
      ? `Selecionamos os primeiros ${MAX_ITENS_LOTE} lançamentos. Marque o restante em outra ação.`
      : null);
  }

  async function executarLote(
    acao: AcaoLoteLancamento,
    extras: { pagoEm?: string; categoriaId?: number } = {},
  ) {
    if (!server || !token || loteEmVoo.current || acoesBloqueadas) return;
    const itens = itensDoLote(lancamentos, selecionados);
    if (itens.length === 0) {
      setAvisoSelecao('Selecione ao menos um lançamento.');
      return;
    }
    loteEmVoo.current = true;
    limparMensagens();
    setAvisoSelecao(null);
    setErrosCategoriaLote({});
    setEnviandoLote(true);
    try {
      const resposta = await acoesEmLote(server, token, {
        acao,
        ...(acao === 'MARCAR_PAGO' ? { pagoEm: extras.pagoEm } : {}),
        ...(acao === 'MUDAR_CATEGORIA' ? { categoriaId: extras.categoriaId } : {}),
        itens,
      });
      setFeedback(mensagemDoLote(acao, resposta.afetados));
      limparSelecao();
      setCategoriaLoteAberta(false);
      setConfirmandoLote(false);
      // A resposta só traz `afetados`: recarrega a primeira página para ver as versões novas (D189/D193).
      await recarregarPrimeiraPagina(true);
    } catch (e) {
      const problema = problemaDe(e);
      const status = statusDe(e);
      if (status === 401) {
        chavePendente.current = null;
        fecharFormulario();
        limparSelecao();
        setCategoriaLoteAberta(false);
        setConfirmandoLote(false);
        setHistorico(null);
        setLancamentos([]);
        setContas([]);
        setCategorias([]);
        setProximoCursor(null);
        setTemMais(false);
        if (token) expire(token);
        return;
      }
      if (status === 429 && e instanceof ApiError && e.retryAfterSegundos !== null) {
        // Cota por item (DD-02): mantém a seleção e respeita o Retry-After antes de uma nova tentativa.
        iniciarEspera(e.retryAfterSegundos);
        setErro(problema.mensagem);
        return;
      }
      if (status === 409 || status === 404) {
        // Versão vencida/item inexistente desfaz o lote inteiro: a seleção não pode ser reusada com versões velhas.
        limparSelecao();
        setCategoriaLoteAberta(false);
        setConfirmandoLote(false);
        await recarregarPrimeiraPagina(true);
        setErro(problema.mensagem);
        return;
      }
      if (status === 422 && acao === 'MUDAR_CATEGORIA'
        && Object.keys(problema.campos).length > 0) {
        // Natureza/categoria: a seleção permanece e o sheet mostra o erro no campo `categoriaId`.
        setErrosCategoriaLote(problema.campos);
        setCategoriaLoteAberta(true);
        setConfirmandoLote(false);
      } else {
        setErrosCategoriaLote({});
        setCategoriaLoteAberta(false);
        setConfirmandoLote(false);
      }
      setErro(problema.mensagem);
    } finally {
      loteEmVoo.current = false;
      if (montado.current) setEnviandoLote(false);
    }
  }

  if (!session) return null;

  if (historico) {
    return <HistoricoLancamentoScreen lancamentoId={historico.id}
      descricao={historico.descricao} onVoltar={() => setHistorico(null)} />;
  }

  const linhas = agruparLancamentos(lancamentos);
  const total = linhas.length;
  const indisponivel = acoesBloqueadas || !!erroCarga;
  const resumo = resumoDosFiltros(filtros, contas, categorias);
  const selecionadosItens = lancamentos.filter(item => selecionados.has(item.id));
  const naturezaSelecao = naturezaDaSelecao(selecionadosItens);
  const quantidadeSelecionada = selecionados.size;

  function nomeDaConta(id: number | null): string {
    const conta = contas.find(item => item.id === id) ?? null;
    return conta ? String(conta.nome) : '—';
  }

  function mensagemDaExclusao(alvo: AlvoExclusao | null): string {
    if (!alvo) return '';
    if (alvo.tipo === 'LANCAMENTO') {
      if (alvo.lancamento.tipo === 'AJUSTE') {
        return `O ajuste “${String(alvo.lancamento.descricao)}” será excluído definitivamente. `
          + 'Esta ação não pode ser desfeita.';
      }
      return `“${String(alvo.lancamento.descricao)}” será excluído definitivamente. `
        + 'Esta ação não pode ser desfeita.';
    }
    const transferencia = alvo.transferencia;
    return `A transferência “${String(transferencia.descricao)}” `
      + `(${nomeDaConta(transferencia.contaOrigemId)} → ${nomeDaConta(transferencia.contaDestinoId)}, `
      + `${formatarDataApi(transferencia.data) ?? '—'}) será excluída definitivamente, nas duas contas. `
      + 'Esta ação não pode ser desfeita.';
  }

  function idDaPernaParaHistorico(transferencia: TransferenciaConsolidada): AlvoHistorico | null {
    const id = transferencia.pernaSaidaId ?? transferencia.pernaEntradaId;
    if (id === null) return null;
    return { id, descricao: String(transferencia.descricao) };
  }

  const confirmandoTransferencia = confirmando?.tipo === 'TRANSFERENCIA';
  const confirmandoAjuste = confirmando?.tipo === 'LANCAMENTO'
    && confirmando.lancamento.tipo === 'AJUSTE';
  const tituloExclusao = confirmandoTransferencia
    ? 'Excluir transferência?' : confirmandoAjuste ? 'Excluir ajuste?' : 'Excluir lançamento?';
  const rotuloConfirmar = confirmandoTransferencia
    ? 'Excluir transferência' : confirmandoAjuste ? 'Excluir ajuste' : 'Excluir lançamento';
  const bloqueioFormulario = acoesBloqueadas || selecionando;

  const cabecalho = <View style={{ gap: tokens.space.md }}>
    {formAberto ? <LancamentoFormulario key={formChave} lancamento={editando}
      transferencia={editandoTransferencia}
      contas={contas} categorias={categorias} salvando={salvando}
      bloqueado={bloqueioFormulario} esperaSegundos={esperaSegundos}
      erroGeral={erro} errosCampo={errosCampo}
      onSalvar={dados => { void salvar(dados); }}
      onSalvarTransferencia={dados => { void salvarTransferencia(dados); }}
      onSalvarAjuste={dados => { void salvarAjuste(dados); }}
      onCancelar={fecharFormulario}
      onEditar={limparMensagens} /> : null}

    {resumo.length > 0 ? <PremiumCard style={{ gap: tokens.space.sm }}>
      <Label size="caption" weight="semibold" muted>Filtros aplicados</Label>
      <Row>{resumo.map(parte => <Badge key={parte} title={parte} tone="primary" />)}</Row>
      <Button title="Limpar filtros aplicados" icon="x" variant="ghost" compact
        disabled={indisponivel} onPress={limparFiltros} />
    </PremiumCard> : null}

    {selecionando ? <PremiumCard style={{ gap: tokens.space.sm }} tone="primary">
      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <Label weight="bold" style={{ flex: 1 }}>
          {quantidadeSelecionada === 0 ? 'Selecione lançamentos'
            : quantidadeSelecionada === 1
              ? '1 lançamento selecionado' : `${quantidadeSelecionada} lançamentos selecionados`}
        </Label>
        <Button title="Cancelar seleção" variant="ghost" compact
          style={{ minHeight: tokens.touch }}
          disabled={acoesBloqueadas} onPress={limparSelecao} />
      </Row>
      {avisoSelecao ? <Text accessibilityLiveRegion="polite"
        style={{ color: colors.warning, fontSize: tokens.font.caption }}>{avisoSelecao}</Text> : null}
      <Row>
        <Button title="Selecionar todos" icon="check-square" variant="soft" compact
          style={{ minHeight: tokens.touch }}
          disabled={indisponivel} onPress={selecionarTodosCarregados} />
        <Button title="Marcar pago" icon="check" variant="soft" compact
          style={{ minHeight: tokens.touch }}
          disabled={indisponivel || quantidadeSelecionada === 0}
          onPress={() => { void executarLote('MARCAR_PAGO', { pagoEm: dataHojeApi() }); }} />
        <Button title="Marcar pendente" icon="clock" variant="soft" compact
          style={{ minHeight: tokens.touch }}
          disabled={indisponivel || quantidadeSelecionada === 0}
          onPress={() => { void executarLote('MARCAR_PENDENTE'); }} />
        <Button title="Mudar categoria" icon="tag" variant="soft" compact
          style={{ minHeight: tokens.touch }}
          disabled={indisponivel || quantidadeSelecionada === 0 || naturezaSelecao === null}
          onPress={() => { setErrosCategoriaLote({}); setCategoriaLoteAberta(true); }} />
        <Button title="Excluir selecionados" icon="trash-2" variant="danger" compact
          style={{ minHeight: tokens.touch }}
          disabled={indisponivel || quantidadeSelecionada === 0}
          onPress={() => setConfirmandoLote(true)} />
      </Row>
      <Label muted size="micro">
        Transferências e ajustes não entram na seleção: a transferência é editada/excluída em par e o
        ajuste, pela própria tela.
        {naturezaSelecao === null && quantidadeSelecionada > 0
          ? ' “Mudar categoria” exige uma seleção só de receitas ou só de despesas.' : ''}
      </Label>
    </PremiumCard> : null}

    {total > 0 ? <SectionHeader title="Todos os lançamentos"
      subtitle={`${total} ${total === 1 ? 'lançamento carregado' : 'lançamentos carregados'}`}
      action={<Button title={selecionando ? 'Concluir seleção' : 'Selecionar'}
        icon={selecionando ? 'check' : 'check-square'} variant="ghost" compact
        style={{ minHeight: tokens.touch }}
        disabled={indisponivel}
        onPress={() => {
          if (selecionando) limparSelecao();
          else { setAvisoSelecao(null); setSelecionando(true); }
        }} />} /> : null}
  </View>;

  const vazio = formAberto ? null : carregando
    ? <LoadingSkeleton rows={4} label="Carregando lançamentos" />
    : filtrosAtivos(filtros)
      ? <EmptyState title="Nenhum lançamento com esses filtros"
        detail="Ajuste o período, a conta, a categoria, o status, o tipo ou a busca."
        icon="filter"
        action={<Button title="Limpar filtros" icon="x" variant="soft" compact onPress={limparFiltros} />} />
      : <EmptyState title="Nenhum lançamento por aqui"
        detail="Registre sua primeira receita, despesa, transferência ou ajuste para acompanhar o seu dinheiro."
        icon="list"
        action={<Button title="Criar lançamento" icon="plus" variant="soft" compact
          onPress={abrirNova} />} />;

  const rodape = temMais && !carregando && !erroCarga
    ? <View style={{ gap: tokens.space.sm, paddingTop: tokens.space.sm }}>
      <Button title="Carregar mais lançamentos" icon="chevron-down" variant="secondary"
        loading={carregandoMais} disabled={carregandoMais || esperaSegundos !== null}
        onPress={() => { void carregarMais(); }} />
    </View>
    : null;

  return <Screen title="Lançamentos" eyebrow="FINANÇAS"
    subtitle="Receitas, despesas, transferências e ajustes."
    headerExtra={<ModuloSeletor />} scroll={false}
    action={<Row>
      <Button title="Filtros" icon="filter" variant="soft" compact
        style={{ minHeight: tokens.touch }}
        disabled={acoesBloqueadas || formAberto} onPress={abrirFiltros} />
      <Button title="Novo" icon="plus" compact disabled={indisponivel || selecionando}
        onPress={abrirNova} />
    </Row>}>
    {feedback ? <Text accessibilityLiveRegion="polite"
      style={{ color: colors.success, fontSize: tokens.font.caption }}>{feedback}</Text> : null}
    {!formAberto ? <ErrorState message={erro} /> : null}
    {esperaSegundos !== null && !formAberto ? <Text accessibilityLiveRegion="polite"
      style={{ color: colors.warning, fontSize: tokens.font.caption }}>
      Aguarde {esperaSegundos} segundos antes de tentar novamente.
    </Text> : null}

    {erroCarga ? <View style={{ gap: tokens.space.sm }}>
      <ErrorState message={erroCarga} retry={() => { void recarregarPrimeiraPagina(); }} />
      {/* Saída sempre disponível: um 404/4xx persistente do recorte não pode prender a tela. */}
      {filtrosAtivos(filtros) ? <Button title="Limpar filtros" icon="x" variant="secondary"
        disabled={acoesBloqueadas} onPress={limparFiltros} /> : null}
    </View> : null}

    {!erroCarga ? <FlatList
      testID="lista-lancamentos"
      style={{ flex: 1 }}
      data={linhas}
      keyExtractor={linha => linha.tipo === 'LANCAMENTO'
        ? `lancamento-${linha.lancamento.id}` : `transferencia-${linha.transferencia.chave}`}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={cabecalho}
      ListEmptyComponent={vazio}
      ListFooterComponent={rodape}
      contentContainerStyle={{ gap: tokens.space.sm, paddingBottom: tokens.space.xl }}
      refreshControl={formAberto ? undefined : <RefreshControl
        refreshing={carregando && lancamentos.length > 0}
        onRefresh={() => { void recarregarPrimeiraPagina(); }}
        tintColor={colors.primary} colors={[colors.primary]} />}
      renderItem={({ item }) => item.tipo === 'LANCAMENTO'
        ? <LinhaLancamento lancamento={item.lancamento} contas={contas} categorias={categorias}
          bloqueado={acoesBloqueadas} selecionando={selecionando}
          selecionado={selecionados.has(item.lancamento.id)}
          onSelecionar={alternarSelecao}
          onHistorico={alvo => abrirHistorico(alvo.id, String(alvo.descricao))}
          onEditar={abrirEdicao}
          onExcluir={alvo => {
            if (!acoesBloqueadas && !selecionando) {
              setConfirmando({ tipo: 'LANCAMENTO', lancamento: alvo });
            }
          }} />
        : <LinhaTransferencia transferencia={item.transferencia} contas={contas}
          bloqueado={acoesBloqueadas} selecionando={selecionando} haMaisPaginas={temMais}
          onHistorico={alvo => {
            const perna = idDaPernaParaHistorico(alvo);
            if (perna) abrirHistorico(perna.id, perna.descricao);
          }}
          onEditar={abrirEdicaoTransferencia}
          onExcluir={alvo => {
            if (!acoesBloqueadas && !selecionando && alvo.estado === 'completa' && alvo.grupoId) {
              setConfirmando({ tipo: 'TRANSFERENCIA', transferencia: alvo });
            }
          }} />}
    /> : null}

    <FiltrosLancamentosSheet key={filtrosChave} visible={filtrosAbertos}
      filtros={filtros} contas={contas} categorias={categorias} errosServidor={errosFiltros}
      bloqueado={acoesBloqueadas}
      onAplicar={novos => { void aplicarFiltros(novos); }}
      onLimpar={limparFiltros}
      onFechar={() => setFiltrosAbertos(false)} />

    <CategoriaLoteSheet visible={categoriaLoteAberta} natureza={naturezaSelecao}
      categorias={categorias} erros={errosCategoriaLote} ocupado={enviandoLote}
      onAplicar={categoriaId => { void executarLote('MUDAR_CATEGORIA', { categoriaId }); }}
      onFechar={() => { setCategoriaLoteAberta(false); setErrosCategoriaLote({}); }} />

    <Confirm visible={!!confirmando} title={tituloExclusao} confirmLabel={rotuloConfirmar}
      busy={ocupado}
      message={mensagemDaExclusao(confirmando)}
      onCancel={() => setConfirmando(null)}
      onConfirm={() => {
        const alvo = confirmando;
        if (!alvo) return;
        setConfirmando(null);
        if (alvo.tipo === 'TRANSFERENCIA') {
          void executarExclusaoTransferencia(alvo.transferencia, 'Transferência excluída.');
        } else {
          void executarAcao(alvo.lancamento, alvo.lancamento.tipo === 'AJUSTE'
            ? 'Ajuste excluído.' : 'Lançamento excluído.');
        }
      }} />

    <Confirm visible={confirmandoLote} title="Excluir selecionados?"
      confirmLabel="Confirmar exclusão" busy={enviandoLote}
      message={`${quantidadeSelecionada === 1
        ? '1 lançamento será excluído definitivamente.'
        : `${quantidadeSelecionada} lançamentos serão excluídos definitivamente.`} `
        + 'Esta ação não pode ser desfeita.'}
      onCancel={() => setConfirmandoLote(false)}
      onConfirm={() => { setConfirmandoLote(false); void executarLote('EXCLUIR'); }} />
  </Screen>;
}
