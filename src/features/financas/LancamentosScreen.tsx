import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import {
  Badge, Button, Confirm, EmptyState, ErrorState, IconButton, Label, LoadingSkeleton, PremiumCard,
  Row, Screen, SectionHeader,
} from '../../components/ui';
import { useAuth } from '../../state/AuthProvider';
import { ApiError, isNetworkError } from '../../services/api';
import {
  atualizarLancamento, atualizarTransferencia, criarLancamento, criarTransferencia,
  excluirLancamento, excluirTransferencia, LancamentoNaoSuportadoError, listarCategorias,
  listarContas, listarLancamentos,
} from '../../services/financas';
import {
  CategoriaFinanceira, ContaFinanceira, LancamentoFinanceiro, LancamentoFinanceiroCriacao,
  ROTULOS_TIPO_LANCAMENTO, TransferenciaCriacao,
} from '../../types/financas';
import { formatarDataApi } from '../../domain/financas/data';
import { caminhoCategoria } from '../../domain/financas/lancamentos';
import {
  agruparLancamentos, TransferenciaConsolidada,
} from '../../domain/financas/transferencias';
import { formatarCentavos, moedaValida } from '../../domain/financas/dinheiro';
import { chaveIdempotencia } from '../../domain/financas/idempotencia';
import { ErroDeFormulario, traduzirErroDeTransporte } from '../../domain/financas/problema-api';
import { tokens, useTheme } from '../../theme/ThemeProvider';
import { LancamentoFormulario } from './LancamentoFormulario';
import { ModuloSeletor } from './ModuloSeletor';

/** Converte o erro do transporte no que a tela exibe; `detail`/corpo cru nunca são lidos. */
function problemaDe(erro: unknown): ErroDeFormulario {
  if (erro instanceof LancamentoNaoSuportadoError) {
    // D35/D44: fail closed explícito, sem dado, até a F1-T07-mobile exibir ajustes.
    return {
      mensagem: 'Esta versão do app ainda não exibe ajustes. '
        + 'Atualize o app para ver todos os lançamentos.',
      campos: {},
    };
  }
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
 * Valor do lançamento para exibição: `formatarCentavos` + um prefixo `+`/`-` derivado do tipo
 * (RN-012). O prefixo é sinal de **direção**, não aritmética: nenhuma soma/saldo é calculado aqui.
 */
function valorFormatado(lancamento: LancamentoFinanceiro): string {
  if (!moedaValida(lancamento.moeda)) return '—';
  try {
    return `${lancamento.tipo === 'RECEITA' ? '+' : '-'} `
      + `${formatarCentavos(lancamento.valorCentavos, lancamento.moeda)}`;
  } catch {
    return '—';
  }
}

function LinhaLancamento({ lancamento, contas, categorias, bloqueado, onEditar, onExcluir }: {
  lancamento: LancamentoFinanceiro;
  contas: ContaFinanceira[];
  categorias: CategoriaFinanceira[];
  bloqueado: boolean;
  onEditar: (lancamento: LancamentoFinanceiro) => void;
  onExcluir: (lancamento: LancamentoFinanceiro) => void;
}) {
  const { colors } = useTheme();
  const descricao = String(lancamento.descricao);
  const conta = contas.find(item => item.id === lancamento.contaId) ?? null;
  const categoria = categorias.find(item => item.id === lancamento.categoriaId) ?? null;
  const data = formatarDataApi(lancamento.data) ?? '—';
  const caminho = caminhoCategoria(categorias, lancamento.categoriaId) ?? '—';
  const status = lancamento.pagoEm === null
    ? 'Pendente' : `Pago em ${formatarDataApi(lancamento.pagoEm) ?? lancamento.pagoEm}`;
  return <PremiumCard style={{ gap: tokens.space.sm }}>
    <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap', alignItems: 'flex-start' }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Label size="subtitle" weight="bold" numberOfLines={1}>{descricao}</Label>
        <Label muted size="micro" numberOfLines={1}>
          {data} · {conta ? String(conta.nome) : '—'} · {caminho}
        </Label>
        <Row>
          <Badge title={rotuloDoTipo(lancamento.tipo)}
            tone={lancamento.tipo === 'RECEITA' ? 'success' : 'neutral'} />
          <Badge title={status} tone={lancamento.pagoEm === null ? 'warning' : 'success'} />
          {conta?.arquivada ? <Badge title="Conta arquivada" tone="muted" /> : null}
          {categoria?.arquivada ? <Badge title="Categoria arquivada" tone="muted" /> : null}
        </Row>
      </View>
      <Label weight="bold" style={{ fontVariant: ['tabular-nums'], color: lancamento.tipo === 'RECEITA'
        ? colors.success : colors.text }}>{valorFormatado(lancamento)}</Label>
    </Row>
    <Row>
      <IconButton icon="edit-2" label={`Editar lançamento ${descricao}`} disabled={bloqueado}
        onPress={() => onEditar(lancamento)} />
      <IconButton icon="trash-2" tone="danger" label={`Excluir lançamento ${descricao}`}
        disabled={bloqueado} onPress={() => onExcluir(lancamento)} />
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

/**
 * Linha única de uma transferência (F1-T04/RF-03).
 *
 * Mostra `Origem → Destino`, valor sem sinal e status por `pagoEm`; o par `completa` é editável/excluível
 * e o `parcial`/`divergente` fica somente leitura com o motivo explícito — o cliente nunca escolhe uma
 * perna/versão nem recalcula o valor (D134/D143 do web).
 */
function LinhaTransferencia({ transferencia, contas, bloqueado, onEditar, onExcluir }: {
  transferencia: TransferenciaConsolidada;
  contas: ContaFinanceira[];
  bloqueado: boolean;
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
          Par incompleto: a outra perna não veio na lista. Recarregue a lista e tente de novo; se
          persistir, avise o suporte.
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
        disabled={bloqueado || !completa} onPress={() => onEditar(transferencia)} />
      <IconButton icon="trash-2" tone="danger" label={`Excluir transferência ${rotulo}`}
        disabled={bloqueado || !completa} onPress={() => onExcluir(transferencia)} />
    </Row>
  </PremiumCard>;
}

/**
 * Lançamentos financeiros no app (F1-T03/F1-T04, contrato §8).
 *
 * Carrega em conjunto lançamentos + contas + categorias (com `incluirArquivadas=true`), lista na
 * **ordem do servidor** (`data desc`, `id desc`) sem reordenar/filtrar/somar, consolida as duas pernas de
 * uma transferência em **uma linha neutra**, cria lançamento comum ou transferência com
 * `Idempotency-Key` por envio (RN-100), edita com a `versao` lida (RN-103) e exclui pela unidade
 * (`grupoId` na transferência). É a aba existente da barra (ADR-0003: cinco abas fixas); a consulta
 * filtrada/paginada é da F1-T06 e não é usada aqui. Nenhum valor financeiro é calculado ou persistido
 * no aparelho.
 */
export default function LancamentosScreen() {
  const { session, expire } = useAuth();
  const { colors } = useTheme();

  const server = session?.server;
  const token = session?.token;

  const [lancamentos, setLancamentos] = useState<LancamentoFinanceiro[]>([]);
  const [contas, setContas] = useState<ContaFinanceira[]>([]);
  const [categorias, setCategorias] = useState<CategoriaFinanceira[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [formAberto, setFormAberto] = useState(false);
  const [formChave, setFormChave] = useState(0);
  const [editando, setEditando] = useState<LancamentoFinanceiro | null>(null);
  const [editandoTransferencia, setEditandoTransferencia] =
    useState<TransferenciaConsolidada | null>(null);
  const [confirmando, setConfirmando] = useState<AlvoExclusao | null>(null);
  const [esperaSegundos, setEsperaSegundos] = useState<number | null>(null);

  const geracao = useRef(0);
  const montado = useRef(true);
  const timerEspera = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Trava síncrona do envio: dois toques no mesmo frame não disparam duas criações. */
  const enviando = useRef(false);
  /** Trava síncrona das ações da lista (excluir) contra duplo toque. */
  const acaoEmVoo = useRef(false);
  /** Chave pendente do envio: reusa na retentativa do mesmo payload e renova ao mudar os dados. */
  const chavePendente = useRef<{ chave: string; impressao: string } | null>(null);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      if (timerEspera.current) clearTimeout(timerEspera.current);
    };
  }, []);

  const carregar = useCallback(async (preservarMensagem = false) => {
    if (!server || !token) { setCarregando(false); return; }
    const atual = ++geracao.current;
    setCarregando(true);
    if (!preservarMensagem) { setErro(null); setErroCarga(null); }
    try {
      // Carga conjunta (D108 do web): sem uma das listas o formulário não teria os selects completos;
      // qualquer falha vira um único erro com "Tentar novamente".
      const [lista, listaContas, listaCategorias] = await Promise.all([
        listarLancamentos(server, token),
        listarContas(server, token, true),
        listarCategorias(server, token, true),
      ]);
      if (atual !== geracao.current || !montado.current) return;
      setLancamentos(lista);
      setContas(listaContas);
      setCategorias(listaCategorias);
      setErroCarga(null);
    } catch (e) {
      if (atual !== geracao.current || !montado.current) return;
      setErroCarga(problemaDe(e).mensagem);
      if (statusDe(e) === 401) expire(token);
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
    if (timerEspera.current) {
      clearTimeout(timerEspera.current);
      timerEspera.current = null;
    }
    setConfirmando(null);
    setEsperaSegundos(null);
    setLancamentos([]);
    setContas([]);
    setCategorias([]);
    setFormAberto(false);
    setEditando(null);
    setEditandoTransferencia(null);
    setErro(null);
    setErroCarga(null);
    setFeedback(null);
    void carregar();
  }, [carregar]);

  const acoesBloqueadas = salvando || ocupado || carregando || esperaSegundos !== null;

  function limparMensagens() {
    setErro(null);
    setErrosCampo({});
    setFeedback(null);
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
    if (acoesBloqueadas || erroCarga) return;
    chavePendente.current = null;
    limparMensagens();
    setEditandoTransferencia(null);
    setEditando(lancamento);
    setFormAberto(true);
    setFormChave(chave => chave + 1);
  }

  function abrirEdicaoTransferencia(transferencia: TransferenciaConsolidada) {
    if (acoesBloqueadas || erroCarga) return;
    // Só o par canônico e com grupo conhecido é editável; os demais já vêm com a ação desabilitada.
    if (transferencia.estado !== 'completa' || !transferencia.grupoId) return;
    chavePendente.current = null;
    limparMensagens();
    setEditando(null);
    setEditandoTransferencia(transferencia);
    setFormAberto(true);
    setFormChave(chave => chave + 1);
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

  function chaveDoEnvio(dados: LancamentoFinanceiroCriacao | TransferenciaCriacao): string {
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
      void carregar(true);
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
      void carregar(true);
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
      void carregar(true);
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
      await carregar();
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
      await carregar();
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
      await excluirLancamento(server, token, lancamento.id);
      setFeedback(mensagem);
      removerEdicaoSeFor(lancamento.id);
      await carregar(true);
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
      await carregar(true);
    } catch (e) {
      tratarErroDeAcaoTransferencia(e, grupoId);
    } finally {
      acaoEmVoo.current = false;
      if (montado.current) setOcupado(false);
    }
  }

  if (!session) return null;

  const linhas = agruparLancamentos(lancamentos);
  const total = linhas.length;
  const indisponivel = acoesBloqueadas || !!erroCarga;

  function nomeDaConta(id: number | null): string {
    const conta = contas.find(item => item.id === id) ?? null;
    return conta ? String(conta.nome) : '—';
  }

  function mensagemDaExclusao(alvo: AlvoExclusao | null): string {
    if (!alvo) return '';
    if (alvo.tipo === 'LANCAMENTO') {
      return `“${String(alvo.lancamento.descricao)}” será excluído definitivamente. `
        + 'Esta ação não pode ser desfeita.';
    }
    const transferencia = alvo.transferencia;
    return `A transferência “${String(transferencia.descricao)}” `
      + `(${nomeDaConta(transferencia.contaOrigemId)} → ${nomeDaConta(transferencia.contaDestinoId)}, `
      + `${formatarDataApi(transferencia.data) ?? '—'}) será excluída definitivamente, nas duas contas. `
      + 'Esta ação não pode ser desfeita.';
  }

  const confirmandoTransferencia = confirmando?.tipo === 'TRANSFERENCIA';
  const tituloExclusao = confirmandoTransferencia ? 'Excluir transferência?' : 'Excluir lançamento?';
  const rotuloConfirmar = confirmandoTransferencia ? 'Excluir transferência' : 'Excluir lançamento';

  return <Screen title="Lançamentos" eyebrow="FINANÇAS" subtitle="Receitas, despesas e transferências."
    headerExtra={<ModuloSeletor />}
    refreshing={!formAberto && carregando && lancamentos.length > 0}
    onRefresh={formAberto ? undefined : () => { void carregar(); }}
    action={<Button title="Novo" icon="plus" compact disabled={indisponivel} onPress={abrirNova} />}>
    {feedback ? <Text accessibilityLiveRegion="polite"
      style={{ color: colors.success, fontSize: tokens.font.caption }}>{feedback}</Text> : null}
    {!formAberto ? <ErrorState message={erro} /> : null}
    {esperaSegundos !== null && !formAberto ? <Text accessibilityLiveRegion="polite"
      style={{ color: colors.warning, fontSize: tokens.font.caption }}>
      Aguarde {esperaSegundos} segundos antes de tentar novamente.
    </Text> : null}

    {erroCarga ? <ErrorState message={erroCarga} retry={() => { void carregar(); }} /> : <>
      {formAberto ? <LancamentoFormulario key={formChave} lancamento={editando}
        transferencia={editandoTransferencia}
        contas={contas} categorias={categorias} salvando={salvando}
        bloqueado={acoesBloqueadas} esperaSegundos={esperaSegundos}
        erroGeral={erro} errosCampo={errosCampo}
        onSalvar={dados => { void salvar(dados); }}
        onSalvarTransferencia={dados => { void salvarTransferencia(dados); }}
        onCancelar={fecharFormulario}
        onEditar={limparMensagens} /> : null}

      {carregando && lancamentos.length === 0
        ? <LoadingSkeleton rows={4} label="Carregando lançamentos" /> : null}

      {!carregando && lancamentos.length === 0 && !formAberto ? <EmptyState
        title="Nenhum lançamento por aqui"
        detail="Registre sua primeira receita, despesa ou transferência para acompanhar o seu dinheiro."
        icon="list"
        action={<Button title="Criar lançamento" icon="plus" variant="soft" compact
          onPress={abrirNova} />} /> : null}

      {total > 0 ? <SectionHeader title="Todos os lançamentos"
        subtitle={`${total} ${total === 1 ? 'lançamento' : 'lançamentos'}`} /> : null}

      {linhas.map(linha => linha.tipo === 'LANCAMENTO'
        ? <LinhaLancamento key={`lancamento-${linha.lancamento.id}`} lancamento={linha.lancamento}
          contas={contas} categorias={categorias} bloqueado={acoesBloqueadas}
          onEditar={abrirEdicao}
          onExcluir={alvo => {
            if (!acoesBloqueadas) setConfirmando({ tipo: 'LANCAMENTO', lancamento: alvo });
          }} />
        : <LinhaTransferencia key={`transferencia-${linha.transferencia.chave}`}
          transferencia={linha.transferencia} contas={contas} bloqueado={acoesBloqueadas}
          onEditar={abrirEdicaoTransferencia}
          onExcluir={alvo => {
            if (!acoesBloqueadas && alvo.estado === 'completa' && alvo.grupoId) {
              setConfirmando({ tipo: 'TRANSFERENCIA', transferencia: alvo });
            }
          }} />)}
    </>}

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
          void executarAcao(alvo.lancamento, 'Lançamento excluído.');
        }
      }} />
  </Screen>;
}
