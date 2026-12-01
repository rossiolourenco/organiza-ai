import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import {
  Badge, Button, Confirm, EmptyState, ErrorState, IconButton, Label, LoadingSkeleton, PremiumCard,
  Row, Screen, SectionHeader,
} from '../../components/ui';
import { useAuth } from '../../state/AuthProvider';
import { ApiError, isNetworkError } from '../../services/api';
import {
  atualizarLancamento, criarLancamento, excluirLancamento, LancamentoNaoSuportadoError,
  listarCategorias, listarContas, listarLancamentos,
} from '../../services/financas';
import {
  CategoriaFinanceira, ContaFinanceira, LancamentoFinanceiro, LancamentoFinanceiroCriacao,
  ROTULOS_TIPO_LANCAMENTO,
} from '../../types/financas';
import { formatarDataApi } from '../../domain/financas/data';
import { caminhoCategoria } from '../../domain/financas/lancamentos';
import { formatarCentavos, moedaValida } from '../../domain/financas/dinheiro';
import { chaveIdempotencia } from '../../domain/financas/idempotencia';
import { ErroDeFormulario, traduzirErroDeTransporte } from '../../domain/financas/problema-api';
import { tokens, useTheme } from '../../theme/ThemeProvider';
import { LancamentoFormulario } from './LancamentoFormulario';
import { ModuloSeletor } from './ModuloSeletor';

/** Converte o erro do transporte no que a tela exibe; `detail`/corpo cru nunca são lidos. */
function problemaDe(erro: unknown): ErroDeFormulario {
  if (erro instanceof LancamentoNaoSuportadoError) {
    // D35: fail closed explícito, sem dado, até a F1-T04/T07-mobile exibirem transferência/ajuste.
    return {
      mensagem: 'Esta versão do app ainda não exibe transferências ou ajustes. '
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
 * Lançamentos financeiros no app (F1-T03-mobile, contrato §8).
 *
 * Carrega em conjunto lançamentos + contas + categorias (com `incluirArquivadas=true`), lista na
 * **ordem do servidor** (`data desc`, `id desc`) sem reordenar/filtrar/somar, cria com
 * `Idempotency-Key` por envio (RN-100), edita com a `versao` lida (RN-103) e exclui. É a aba
 * existente da barra (ADR-0003: cinco abas fixas); a consulta filtrada/paginada é da F1-T06 e não
 * é usada aqui. Nenhum valor financeiro é calculado ou persistido no aparelho.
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
  const [confirmando, setConfirmando] = useState<LancamentoFinanceiro | null>(null);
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
    setLancamentos([]);
    setContas([]);
    setCategorias([]);
    setFormAberto(false);
    setEditando(null);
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
    setFormAberto(true);
    setFormChave(chave => chave + 1);
  }

  function abrirEdicao(lancamento: LancamentoFinanceiro) {
    if (acoesBloqueadas || erroCarga) return;
    chavePendente.current = null;
    limparMensagens();
    setEditando(lancamento);
    setFormAberto(true);
    setFormChave(chave => chave + 1);
  }

  function fecharFormulario() {
    // A chave vale só para a sessão do formulário aberta: fechar/abrir de novo renova o envio, mesmo
    // com payload idêntico (D42). A retentativa sem fechar continua reusando a mesma chave.
    chavePendente.current = null;
    setEditando(null);
    setFormAberto(false);
    setFormChave(chave => chave + 1);
  }

  function chaveDoEnvio(dados: LancamentoFinanceiroCriacao): string {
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

  if (!session) return null;

  const total = lancamentos.length;
  const indisponivel = acoesBloqueadas || !!erroCarga;

  return <Screen title="Lançamentos" eyebrow="FINANÇAS" subtitle="Receitas e despesas do seu dia a dia."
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
        contas={contas} categorias={categorias} salvando={salvando}
        bloqueado={acoesBloqueadas} esperaSegundos={esperaSegundos}
        erroGeral={erro} errosCampo={errosCampo}
        onSalvar={dados => { void salvar(dados); }}
        onCancelar={fecharFormulario}
        onEditar={limparMensagens} /> : null}

      {carregando && lancamentos.length === 0
        ? <LoadingSkeleton rows={4} label="Carregando lançamentos" /> : null}

      {!carregando && lancamentos.length === 0 && !formAberto ? <EmptyState
        title="Nenhum lançamento por aqui"
        detail="Registre sua primeira receita ou despesa para acompanhar o seu dinheiro."
        icon="list"
        action={<Button title="Criar lançamento" icon="plus" variant="soft" compact
          onPress={abrirNova} />} /> : null}

      {total > 0 ? <SectionHeader title="Todos os lançamentos"
        subtitle={`${total} ${total === 1 ? 'lançamento' : 'lançamentos'}`} /> : null}

      {lancamentos.map(lancamento => <LinhaLancamento key={lancamento.id} lancamento={lancamento}
        contas={contas} categorias={categorias} bloqueado={acoesBloqueadas}
        onEditar={abrirEdicao}
        onExcluir={alvo => { if (!acoesBloqueadas) setConfirmando(alvo); }} />)}
    </>}

    <Confirm visible={!!confirmando} title="Excluir lançamento?" confirmLabel="Excluir lançamento"
      busy={ocupado}
      message={confirmando
        ? `“${String(confirmando.descricao)}” será excluído definitivamente. Esta ação não pode ser desfeita.`
        : ''}
      onCancel={() => setConfirmando(null)}
      onConfirm={() => {
        const alvo = confirmando;
        if (!alvo) return;
        setConfirmando(null);
        void executarAcao(alvo, 'Lançamento excluído.');
      }} />
  </Screen>;
}
