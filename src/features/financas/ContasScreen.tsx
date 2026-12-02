import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Button, Confirm, EmptyState, ErrorState, IconButton, Label, LoadingSkeleton, PremiumCard, Row, Screen,
  SectionHeader,
} from '../../components/ui';
import { useAuth } from '../../state/AuthProvider';
import { ApiError, isNetworkError } from '../../services/api';
import {
  arquivar, atualizarConta, criarConta, desarquivar, excluirConta, listarContas, saldos as buscarSaldos,
} from '../../services/financas';
import {
  ContaFinanceira, ContaFinanceiraCriacao, ContaSaldo, ROTULOS_TIPO, SaldosDoEspaco,
} from '../../types/financas';
import { formatarDataApi } from '../../domain/financas/data';
import { corContaValida } from '../../domain/financas/contas';
import { formatarCentavos, moedaValida, normalizarMoeda } from '../../domain/financas/dinheiro';
import { formatarValorSaldo } from '../../domain/financas/saldos';
import { chaveIdempotencia } from '../../domain/financas/idempotencia';
import { ErroDeFormulario, traduzirErroDeTransporte } from '../../domain/financas/problema-api';
import { tokens, useTheme } from '../../theme/ThemeProvider';
import { ContaFormulario } from './ContaFormulario';
import { ModuloSeletor } from './ModuloSeletor';
import { SaldosCard } from './SaldosCard';

/** Converte o erro do transporte no que o formulário exibe; `detail`/corpo cru nunca são lidos. */
function problemaDe(erro: unknown): ErroDeFormulario {
  if (erro instanceof ApiError) return traduzirErroDeTransporte(erro);
  // Sem `ApiError`, não repassa `Error.message` cru (pode vir de qualquer camada): falha de rede usa
  // o texto padrão do transporte; o resto cai no genérico. Corpo fora do contrato também cai aqui.
  if (isNetworkError(erro)) return traduzirErroDeTransporte({ status: 0 });
  return { mensagem: 'Não foi possível concluir a ação. Tente novamente.', campos: {} };
}

/** Rótulo do tipo sem herdar protótipo: `tipo` desconhecido do servidor nunca vira objeto/`toString`. */
function rotuloDoTipo(tipo: string): string {
  return Object.prototype.hasOwnProperty.call(ROTULOS_TIPO, tipo)
    ? ROTULOS_TIPO[tipo as ContaFinanceira['tipo']] : String(tipo);
}

function statusDe(erro: unknown): number {
  return erro instanceof ApiError ? erro.status : 0;
}

/** Formata centavos + moeda do servidor; valor não seguro ou moeda inválida vira `—` (sem fallback BRL). */
function saldoFormatado(conta: ContaFinanceira): string {
  if (!moedaValida(conta.moeda)) return '—';
  try {
    return formatarCentavos(conta.saldoInicialCentavos, conta.moeda);
  } catch {
    return '—';
  }
}

function dataFormatada(conta: ContaFinanceira): string {
  return formatarDataApi(conta.dataSaldoInicial) ?? String(conta.dataSaldoInicial ?? '—');
}

/** Realizado/previsto da conta na data do card, exatamente como o servidor devolveu (sem soma). */
function textoSaldoDaConta(saldo: ContaSaldo): string {
  return `Realizado ${formatarValorSaldo(saldo.saldoRealizadoCentavos, saldo.moeda)}`
    + ` · Previsto ${formatarValorSaldo(saldo.saldoPrevistoCentavos, saldo.moeda)}`;
}

function LinhaConta({
  conta, saldo, bloqueado, onEditar, onArquivar, onDesarquivar, onExcluir,
}: {
  conta: ContaFinanceira;
  /** Saldo da conta na última leitura (RN-015); `null` quando ela ficou fora da resposta. */
  saldo: ContaSaldo | null;
  bloqueado: boolean;
  onEditar: (conta: ContaFinanceira) => void;
  onArquivar: (conta: ContaFinanceira) => void;
  onDesarquivar: (conta: ContaFinanceira) => void;
  onExcluir: (conta: ContaFinanceira) => void;
}) {
  const { colors } = useTheme();
  const cor = conta.cor && corContaValida(conta.cor) ? conta.cor : null;
  const nome = String(conta.nome);
  return <PremiumCard style={{ gap: tokens.space.sm }}>
    <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap', alignItems: 'flex-start' }}>
      <Row style={{ flexWrap: 'nowrap', flex: 1 }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, marginTop: 5,
          backgroundColor: cor ?? colors.border }} />
        <View style={{ flex: 1, gap: 2 }}>
          <Label size="subtitle" weight="bold" numberOfLines={1}>{nome}</Label>
          <Label muted size="micro">
            {rotuloDoTipo(conta.tipo)} · {dataFormatada(conta)}
          </Label>
          {saldo ? <Label muted size="micro" numberOfLines={1}>{textoSaldoDaConta(saldo)}</Label> : null}
        </View>
      </Row>
      <View style={{ alignItems: 'flex-end', gap: 1 }}>
        <Label muted size="micro">Saldo inicial</Label>
        <Label weight="bold" style={{ fontVariant: ['tabular-nums'] }}>{saldoFormatado(conta)}</Label>
      </View>
    </Row>
    <Row>
      {conta.arquivada ? null : <IconButton icon="edit-2" label={`Editar conta ${nome}`}
        disabled={bloqueado} onPress={() => onEditar(conta)} />}
      {conta.arquivada
        ? <IconButton icon="rotate-ccw" label={`Desarquivar conta ${nome}`}
          disabled={bloqueado} onPress={() => onDesarquivar(conta)} />
        : <IconButton icon="archive" label={`Arquivar conta ${nome}`}
          disabled={bloqueado} onPress={() => onArquivar(conta)} />}
      <IconButton icon="trash-2" tone="danger" label={`Excluir conta ${nome}`}
        disabled={bloqueado} onPress={() => onExcluir(conta)} />
    </Row>
  </PremiumCard>;
}

/**
 * Contas financeiras no app (F1-T01-mobile, contrato §8): lista ativas/arquivadas, cria com
 * `Idempotency-Key` por envio, edita com a `versao` lida, arquiva/desarquiva e exclui.
 *
 * Nenhum cálculo financeiro acontece aqui (RN-010 é do servidor): só formatação de centavos + moeda e
 * data `dd/mm/aaaa`. A rota fica oculta na barra de abas (ADR-0003: as cinco abas são fixas) e é
 * alcançada pelo hub da aba Planejar.
 */
export default function ContasScreen() {
  const { session, expire } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();

  const server = session?.server;
  const token = session?.token;

  const [contas, setContas] = useState<ContaFinanceira[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [formAberto, setFormAberto] = useState(false);
  const [formChave, setFormChave] = useState(0);
  const [editando, setEditando] = useState<ContaFinanceira | null>(null);
  const [confirmando, setConfirmando] = useState<ContaFinanceira | null>(null);
  const [esperaSegundos, setEsperaSegundos] = useState<number | null>(null);
  const [saldos, setSaldos] = useState<SaldosDoEspaco | null>(null);
  const [saldosCarregando, setSaldosCarregando] = useState(true);
  const [erroSaldos, setErroSaldos] = useState<string | null>(null);
  const [erroSaldosCampo, setErroSaldosCampo] = useState<string | null>(null);
  const [dataReferencia, setDataReferencia] = useState<string | null>(null);
  const [incluirArquivadas, setIncluirArquivadas] = useState(false);

  const geracao = useRef(0);
  const geracaoSaldos = useRef(0);
  const montado = useRef(true);
  const timerEspera = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Trava síncrona do envio: dois toques no mesmo frame não disparam duas criações (D3). */
  const enviando = useRef(false);
  /** Chave pendente do envio: reusa na retentativa do mesmo payload e renova ao mudar os dados (D29). */
  const chavePendente = useRef<{ chave: string; impressao: string } | null>(null);
  /** Última data pedida aos saldos (`null` = "hoje" do servidor); usada por retry, toggle e recargas (D174). */
  const dataSolicitada = useRef<string | null>(null);
  /** `incluirArquivadas` em ref: a consulta não muda de identidade quando o toggle muda (efeito de sessão). */
  const incluirArquivadasRef = useRef(false);
  /** Primeira resposta de saldos preenche o campo só se o usuário não tocou nele (D174). */
  const primeiraCargaSaldos = useRef(true);
  /** Marca que o usuário tocou no campo da data — inclusive com valor parcial (`null`) ou vazio. */
  const dataTocada = useRef(false);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      if (timerEspera.current) clearTimeout(timerEspera.current);
    };
  }, []);

  const carregarSaldos = useCallback(async (data: string | null, atualizarCampo = false) => {
    if (!server || !token) { setSaldosCarregando(false); return; }
    const atual = ++geracaoSaldos.current;
    // Gravada antes do request: o retry/recarga repete o que foi pedido, não a última resposta (D174).
    dataSolicitada.current = data;
    setSaldosCarregando(true);
    setErroSaldos(null);
    setErroSaldosCampo(null);
    try {
      const resposta = await buscarSaldos(server, token, {
        data,
        incluirArquivadas: incluirArquivadasRef.current,
      });
      if (atual !== geracaoSaldos.current || !montado.current) return;
      setSaldos(resposta);
      // "Hoje" continua pedindo o hoje do servidor nas próximas recargas; uma data digitada é mantida
      // (a aplicada pode diferir da pedida, então repetimos o que o servidor usou — D174).
      if (data !== null) dataSolicitada.current = resposta.data;
      if (primeiraCargaSaldos.current) {
        primeiraCargaSaldos.current = false;
        // Só preenche o campo se o usuário não tocou nele — data parcial também emite `null` (D65).
        atualizarCampo = !dataTocada.current;
      }
      if (atualizarCampo) {
        setDataReferencia(resposta.data);
      }
      setSaldosCarregando(false);
    } catch (e) {
      if (atual !== geracaoSaldos.current || !montado.current) return;
      // Independe da lista: o card mostra o problema e a lista de contas continua utilizável (D170).
      const problema = problemaDe(e);
      const mensagemCampo = problema.campos.data ?? null;
      setSaldos(null);
      // Com `errors[data]`, a frase específica fica só no campo; o card mostra o contexto genérico (D67).
      setErroSaldos(mensagemCampo ? 'Não foi possível carregar os saldos.' : problema.mensagem);
      setErroSaldosCampo(mensagemCampo);
      setSaldosCarregando(false);
      if (statusDe(e) === 401) expire(token);
    }
  }, [server, token, expire]);

  const carregar = useCallback(async (preservarMensagem = false) => {
    if (!server || !token) { setCarregando(false); setSaldosCarregando(false); return; }
    const atual = ++geracao.current;
    setCarregando(true);
    if (!preservarMensagem) { setErro(null); setErroCarga(null); }
    // Escritas na conta (criar/editar/arquivar/desarquivar/excluir) e "Atualizar" mudam os saldos:
    // relê com a última data pedida (D171).
    void carregarSaldos(dataSolicitada.current);
    try {
      const lista = await listarContas(server, token, true);
      if (atual !== geracao.current || !montado.current) return;
      setContas(lista);
      setErroCarga(null);
    } catch (e) {
      if (atual !== geracao.current || !montado.current) return;
      setErroCarga(problemaDe(e).mensagem);
      if (statusDe(e) === 401) expire(token);
    } finally {
      if (atual === geracao.current && montado.current) setCarregando(false);
    }
  }, [server, token, expire, carregarSaldos]);

  useEffect(() => {
    // Troca de sessão: zera também o estado dos saldos e a data pedida antes de recarregar.
    geracaoSaldos.current += 1;
    dataSolicitada.current = null;
    incluirArquivadasRef.current = false;
    primeiraCargaSaldos.current = true;
    dataTocada.current = false;
    setSaldos(null);
    setSaldosCarregando(true);
    setErroSaldos(null);
    setErroSaldosCampo(null);
    setDataReferencia(null);
    setIncluirArquivadas(false);
    setContas([]);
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
    if (acoesBloqueadas) return;
    chavePendente.current = null;
    limparMensagens();
    setEditando(null);
    setFormAberto(true);
    setFormChave(chave => chave + 1);
  }

  function abrirEdicao(conta: ContaFinanceira) {
    if (acoesBloqueadas || conta.arquivada) return;
    chavePendente.current = null;
    limparMensagens();
    setEditando(conta);
    setFormAberto(true);
    setFormChave(chave => chave + 1);
  }

  function fecharFormulario() {
    // A chave vale só para a sessão do formulário aberta: fechar/abrir de novo renova o envio,
    // mesmo com payload idêntico (D42). A retentativa sem fechar continua reusando a mesma chave.
    chavePendente.current = null;
    setEditando(null);
    setFormAberto(false);
    setFormChave(chave => chave + 1);
  }

  function chaveDoEnvio(dados: ContaFinanceiraCriacao): string {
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

  function alterarDataReferencia(valor: string | null) {
    // Toque marcado independentemente do valor: data parcial/vazia também emite `null` (D65).
    dataTocada.current = true;
    setDataReferencia(valor);
    // A mensagem de `errors[data]` vale para a tentativa anterior; digitar de novo limpa o campo.
    setErroSaldosCampo(null);
  }

  /** Aplica a data digitada; vazio/incompleta não chama a API (o servidor decide o "hoje" só no "Hoje"). */
  function consultarSaldos() {
    if (saldosCarregando) return;
    if (dataReferencia === null) {
      setErroSaldosCampo('Informe a data de referência ou use Hoje.');
      return;
    }
    setErroSaldosCampo(null);
    void carregarSaldos(dataReferencia, true);
  }

  /** Reconsulta **sem** `data`: o servidor decide o "hoje" do fuso do espaço (RN-080). */
  function verHoje() {
    if (saldosCarregando) return;
    setErroSaldosCampo(null);
    void carregarSaldos(null, true);
  }

  /** "Tentar novamente os saldos": repete a data pedida (ou hoje, se nunca houve consulta). */
  function recarregarSaldos() {
    if (saldosCarregando) return;
    void carregarSaldos(dataSolicitada.current);
  }

  function alternarArquivadas(valor: boolean) {
    incluirArquivadasRef.current = valor;
    setIncluirArquivadas(valor);
    void carregarSaldos(dataSolicitada.current);
  }

  function removerEdicaoSeFor(contaId: number) {
    if (editando?.id !== contaId) return;
    chavePendente.current = null;
    setEditando(null);
    setFormAberto(false);
    setFormChave(chave => chave + 1);
  }

  function tratarErroDeEscrita(e: unknown, ehEdicao: boolean) {
    const problema = problemaDe(e);
    const status = statusDe(e);

    // 401: a sessão já caiu; não deixa dado financeiro digitado nem a chave presa em memória.
    // O fluxo de sessão existente (`expire`) é quem remove a sessão e leva ao login.
    if (status === 401) {
      chavePendente.current = null;
      fecharFormulario();
      if (token) expire(token);
    }

    // Versão vencida, conta arquivada ou excluída em outra sessão: a edição não continua com estado
    // velho (D32); recarrega a lista e encerra o formulário. Na criação (POST) o formulário e a chave
    // são preservados para a retentativa (D38).
    if (ehEdicao && (status === 409 || status === 404)) {
      fecharFormulario();
      void carregar(true);
    }

    if (status === 429 && e instanceof ApiError && e.retryAfterSegundos !== null) {
      iniciarEspera(e.retryAfterSegundos);
    }

    // 422 de chave já usada com outro conteúdo: a chave pendente não serve para a retentativa. Renova na
    // próxima tentativa (a de 5xx/rede/429 é preservada de propósito, D3).
    if (e instanceof ApiError && e.code === 'CHAVE_IDEMPOTENCIA_REUTILIZADA') {
      chavePendente.current = null;
    }

    // Gravado depois do reset/recarga para a mensagem da escrita não ser sobrescrita por erro de carga.
    setErro(problema.mensagem);
    setErrosCampo(problema.campos);
  }

  function tratarErroDeAcao(e: unknown, contaId: number) {
    const problema = problemaDe(e);
    const status = statusDe(e);
    setConfirmando(null);

    if (status === 401) {
      chavePendente.current = null;
      fecharFormulario();
      if (token) expire(token);
    }
    if (status === 409 || status === 404) {
      removerEdicaoSeFor(contaId);
      void carregar(true);
    }
    if (status === 429 && e instanceof ApiError && e.retryAfterSegundos !== null) {
      iniciarEspera(e.retryAfterSegundos);
    }
    setErro(problema.mensagem);
  }

  async function salvar(dados: ContaFinanceiraCriacao) {
    if (!server || !token || enviando.current || acoesBloqueadas) return;
    enviando.current = true;
    limparMensagens();
    setSalvando(true);
    const edicao = editando;
    try {
      if (edicao) {
        await atualizarConta(server, token, edicao.id, { ...dados, versao: edicao.versao });
        setFeedback('Conta atualizada.');
      } else {
        await criarConta(server, token, dados, chaveDoEnvio(dados));
        setFeedback('Conta criada.');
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

  async function executarAcao(conta: ContaFinanceira, mensagem: string,
    acao: (server: string, token: string, id: number) => Promise<unknown>) {
    if (!server || !token || acoesBloqueadas) return;
    limparMensagens();
    setOcupado(true);
    try {
      await acao(server, token, conta.id);
      setFeedback(mensagem);
      removerEdicaoSeFor(conta.id);
      await carregar(true);
    } catch (e) {
      tratarErroDeAcao(e, conta.id);
    } finally {
      if (montado.current) setOcupado(false);
    }
  }

  if (!session) return null;

  const ativas = contas.filter(conta => !conta.arquivada);
  const arquivadas = contas.filter(conta => conta.arquivada);
  const moeda = normalizarMoeda(editando?.moeda ?? contas[0]?.moeda ?? 'BRL');
  // Enquanto uma nova consulta corre, não mostra o valor da data anterior na linha da conta (D68): os
  // totais já somem no card e a linha seguiria com um número de outro período.
  const saldosPorConta = new Map<number, ContaSaldo>(
    (!saldosCarregando && saldos ? saldos.contas : []).map(item => [item.contaId, item]));

  return <Screen title="Contas" eyebrow="FINANÇAS" subtitle="Onde o seu dinheiro fica."
    headerExtra={<ModuloSeletor />}
    onBack={() => (router.canGoBack() ? router.back() : router.replace('/financas/planejar'))}
    refreshing={carregando && contas.length > 0}
    onRefresh={() => { void carregar(); }}
    action={<Button title="Nova" icon="plus" compact disabled={acoesBloqueadas} onPress={abrirNova} />}>
    {feedback ? <Text accessibilityLiveRegion="polite"
      style={{ color: colors.success, fontSize: tokens.font.caption }}>{feedback}</Text> : null}
    {!formAberto ? <ErrorState message={erro} /> : null}
    {esperaSegundos !== null && !formAberto ? <Text accessibilityLiveRegion="polite"
      style={{ color: colors.warning, fontSize: tokens.font.caption }}>
      Aguarde {esperaSegundos} segundos antes de tentar novamente.
    </Text> : null}

    {formAberto ? <ContaFormulario key={formChave} conta={editando} moeda={moeda} salvando={salvando}
      bloqueado={acoesBloqueadas && !salvando} esperaSegundos={esperaSegundos}
      erroGeral={erro} errosCampo={errosCampo}
      onSalvar={dados => { void salvar(dados); }}
      onCancelar={fecharFormulario}
      onEditar={limparMensagens} /> : null}

    <SaldosCard saldos={saldos} carregando={saldosCarregando} erro={erroSaldos}
      erroCampo={erroSaldosCampo} dataReferencia={dataReferencia}
      incluirArquivadas={incluirArquivadas}
      atualizando={salvando || ocupado || carregando}
      onDataChange={alterarDataReferencia}
      onConsultar={consultarSaldos}
      onHoje={verHoje}
      onAlternarArquivadas={alternarArquivadas}
      onTentarNovamente={recarregarSaldos}
      onAtualizar={() => { void carregar(); }} />

    {erroCarga ? <ErrorState message={erroCarga} retry={() => { void carregar(); }} /> : null}

    {carregando && contas.length === 0 ? <LoadingSkeleton rows={4} label="Carregando contas" /> : null}
    {!carregando && contas.length === 0 && !erroCarga && !formAberto ? <EmptyState
      title="Sua primeira conta começa aqui"
      detail="Cadastre onde o seu dinheiro fica para começar a organizar as finanças."
      icon="credit-card"
      action={<Button title="Criar conta" icon="plus" variant="soft" compact onPress={abrirNova} />} /> : null}

    {ativas.length > 0 ? <>
      <SectionHeader title="Ativas"
        subtitle={`${ativas.length} ${ativas.length === 1 ? 'conta ativa' : 'contas ativas'}`} />
      {ativas.map(conta => <LinhaConta key={conta.id} conta={conta}
        saldo={saldosPorConta.get(conta.id) ?? null} bloqueado={acoesBloqueadas}
        onEditar={abrirEdicao} onArquivar={alvo => { void executarAcao(alvo, 'Conta arquivada.', arquivar); }}
        onDesarquivar={alvo => { void executarAcao(alvo, 'Conta desarquivada.', desarquivar); }}
        onExcluir={alvo => { if (!acoesBloqueadas) setConfirmando(alvo); }} />)}
    </> : null}

    {arquivadas.length > 0 ? <>
      <SectionHeader title="Arquivadas" subtitle="Mantêm o histórico e podem ser desarquivadas." />
      {arquivadas.map(conta => <LinhaConta key={conta.id} conta={conta}
        saldo={saldosPorConta.get(conta.id) ?? null} bloqueado={acoesBloqueadas}
        onEditar={abrirEdicao} onArquivar={alvo => { void executarAcao(alvo, 'Conta arquivada.', arquivar); }}
        onDesarquivar={alvo => { void executarAcao(alvo, 'Conta desarquivada.', desarquivar); }}
        onExcluir={alvo => { if (!acoesBloqueadas) setConfirmando(alvo); }} />)}
    </> : null}

    <Confirm visible={!!confirmando} title="Excluir conta?" confirmLabel="Excluir conta" busy={ocupado}
      message={confirmando
        ? `“${confirmando.nome}” será excluída definitivamente. Esta ação não pode ser desfeita.` : ''}
      onCancel={() => setConfirmando(null)}
      onConfirm={() => {
        const alvo = confirmando;
        if (!alvo) return;
        setConfirmando(null);
        void executarAcao(alvo, 'Conta excluída.', excluirConta);
      }} />
  </Screen>;
}
