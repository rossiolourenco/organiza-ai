import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  Button, ErrorState, Input, Label, LoadingSkeleton, PremiumCard, Row, Screen, ToggleRow,
} from '../../components/ui';
import { useAuth } from '../../state/AuthProvider';
import { ApiError, isNetworkError } from '../../services/api';
import { criarLancamento, listarCategorias, listarContas } from '../../services/financas';
import {
  CategoriaFinanceira, ContaFinanceira, LancamentoFinanceiroCriacao, ROTULOS_TIPO_LANCAMENTO,
  TIPOS_LANCAMENTO, TipoLancamentoComum,
} from '../../types/financas';
import { dataApiValida, dataHojeApi, formatarDataApi } from '../../domain/financas/data';
import { normalizarMoeda } from '../../domain/financas/dinheiro';
import {
  caminhoCategoria, categoriasParaLancamento, contasParaLancamento, DESCRICAO_MAXIMA,
  descricaoLancamentoValida, pagoEmValido, valorLancamentoValido,
} from '../../domain/financas/lancamentos';
import { chaveIdempotencia } from '../../domain/financas/idempotencia';
import {
  categoriaPadraoLancamentoRapido, contaPadraoLancamentoRapido, iniciarMemoriaLancamentoRapido,
  lembrarPadroesLancamentoRapido, limparMemoriaLancamentoRapido, solicitarFormularioCompleto,
} from '../../domain/financas/lancamento-rapido';
import { marcarFinancasAlteradas } from '../../domain/financas/revalidacao';
import {
  ErroDeFormulario, traduzirErroDeTransporte,
} from '../../domain/financas/problema-api';
import { tokens, useTheme } from '../../theme/ThemeProvider';
import { CampoData } from './CampoData';
import { CampoDinheiro } from './CampoDinheiro';
import { ErroDoCampo } from './ErroDoCampo';
import { ModuloSeletor } from './ModuloSeletor';
import { OpcaoCampo } from './OpcaoCampo';

/** Converte o erro do transporte no que a tela exibe; `detail`/corpo cru nunca são lidos. */
function problemaDe(erro: unknown): ErroDeFormulario {
  if (erro instanceof ApiError) return traduzirErroDeTransporte(erro);
  if (isNetworkError(erro)) return traduzirErroDeTransporte({ status: 0 });
  return { mensagem: 'Não foi possível concluir a ação. Tente novamente.', campos: {} };
}

function statusDe(erro: unknown): number {
  return erro instanceof ApiError ? erro.status : 0;
}

/**
 * **Lançamento rápido** na aba "+" de Finanças (F1-T09-mobile, spec §9/§12).
 *
 * O caminho é o do dia a dia: despesa, data de hoje (`dataHojeApi`, o mesmo padrão do formulário completo),
 * **pendente** (`pagoEm` nulo) e a conta/categoria da última criação simples bem-sucedida — lembradas **somente em
 * memória**, por usuário, e validadas contra as listas ativas do servidor (fallback para a única conta ativa).
 * Enquanto o rápido está ativo o seletor de tipo oferece só Despesa/Receita; "Usar formulário completo" leva à
 * aba Lançamentos para transferência/ajuste. A escrita é a mesma da F1-T03 (`POST /financas/lancamentos`, sem
 * `moeda`/`versao`), com `Idempotency-Key` por sessão do formulário, trava de duplo envio e o tratamento de
 * 401/409/404/422/429/413. Nenhum valor é calculado, arredondado ou convertido aqui; nada vai para
 * `AsyncStorage`/`SecureStore`/URL/log (W4/RA8).
 */
export default function LancamentoRapidoScreen() {
  const { session, expire } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();

  const server = session?.server;
  const token = session?.token;
  const usuarioId = session?.id ?? null;

  const [contas, setContas] = useState<ContaFinanceira[]>([]);
  const [categorias, setCategorias] = useState<CategoriaFinanceira[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);

  const [tipo, setTipo] = useState<TipoLancamentoComum>('DESPESA');
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState<number | null>(null);
  const [data, setData] = useState<string | null>(() => dataHojeApi());
  const [pagoEm, setPagoEm] = useState<string | null>(null);
  const [contaId, setContaId] = useState<number | null>(null);
  const [categoriaId, setCategoriaId] = useState<number | null>(null);
  const [tocados, setTocados] = useState<Record<string, boolean>>({});
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [esperaSegundos, setEsperaSegundos] = useState<number | null>(null);
  /** Recarga no foco em andamento (o formulário/rascunho continua na tela). */
  const [atualizando, setAtualizando] = useState(false);
  /** Pedido de refoco na descrição: só age depois que o envio terminou (campo volta a ser editável). */
  const [refocoPedido, setRefocoPedido] = useState(false);
  /** Versão do campo de descrição: o refoco remonta o `Input` com `autoFocus` no render seguinte. */
  const [descricaoVersao, setDescricaoVersao] = useState(0);

  const geracao = useRef(0);
  const montado = useRef(true);
  const timerEspera = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Trava síncrona do envio: dois toques no mesmo frame não disparam duas criações. */
  const enviando = useRef(false);
  /** Chave pendente: reusa na retentativa do mesmo payload e renova ao mudar os dados. */
  const chavePendente = useRef<{ chave: string; impressao: string } | null>(null);
  const descricaoRef = useRef<TextInput | null>(null);
  /** Primeiro foco coincide com a carga inicial; os seguintes revalidam as listas. */
  const focoInicial = useRef(true);
  const tipoRef = useRef(tipo);
  const contasRef = useRef(contas);
  const categoriasRef = useRef(categorias);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      if (timerEspera.current) clearTimeout(timerEspera.current);
    };
  }, []);

  useEffect(() => { tipoRef.current = tipo; });
  useEffect(() => { contasRef.current = contas; }, [contas]);
  useEffect(() => { categoriasRef.current = categorias; }, [categorias]);

  useEffect(() => {
    // Refoco só depois de o envio terminar: enquanto `salvando` o campo ainda está `editable={false}`. O campo é
    // remontado com `autoFocus` no render seguinte (o `focus()` cobre o caso de o ref já estar montado).
    if (!refocoPedido || salvando) return;
    setRefocoPedido(false);
    setDescricaoVersao(versao => versao + 1);
    descricaoRef.current?.focus();
  }, [refocoPedido, salvando]);

  const carregar = useCallback(async () => {
    if (!server || !token) { setCarregando(false); return; }
    // A memória de conta/categoria é por usuário: o primeiro acesso (ou outro usuário) começa vazio.
    iniciarMemoriaLancamentoRapido(usuarioId);
    const atual = ++geracao.current;
    setAtualizando(false);
    setCarregando(true);
    setErroCarga(null);
    setErro(null);
    setErrosCampo({});
    setMensagem(null);
    try {
      // Só as ativas: o rápido nunca oferece conta/categoria arquivada (RF-090.4/5).
      const [listaContas, listaCategorias] = await Promise.all([
        listarContas(server, token),
        listarCategorias(server, token),
      ]);
      if (atual !== geracao.current || !montado.current) return;
      setContas(listaContas);
      setCategorias(listaCategorias);
      setContaId(contaPadraoLancamentoRapido(listaContas));
      setCategoriaId(categoriaPadraoLancamentoRapido(listaCategorias, 'DESPESA'));
      setCarregando(false);
    } catch (e) {
      if (atual !== geracao.current || !montado.current) return;
      const problema = problemaDe(e);
      setErroCarga(problema.mensagem);
      setCarregando(false);
      if (statusDe(e) === 401) {
        limparMemoriaLancamentoRapido();
        if (token) expire(token);
      }
    }
  }, [server, token, usuarioId, expire]);

  /**
   * Recarrega contas/categorias ao voltar o foco (ex.: a primeira conta foi criada em Planejar) **sem** tocar no
   * rascunho: descrição/valor/data ficam como estão; conta/categoria continuam selecionadas se ainda existirem e
   * forem válidas, e só caem nos padrões quando ficaram inválidas (excluídas/arquivadas).
   */
  const revalidarNoFoco = useCallback(async () => {
    if (!server || !token) return;
    const atual = ++geracao.current;
    setAtualizando(true);
    try {
      const [listaContas, listaCategorias] = await Promise.all([
        listarContas(server, token),
        listarCategorias(server, token),
      ]);
      if (atual !== geracao.current || !montado.current) return;
      setContas(listaContas);
      setCategorias(listaCategorias);
      setCarregando(false);
      setErroCarga(null);
      setContaId(anterior => (anterior !== null
        && listaContas.some(conta => !conta.arquivada && conta.id === anterior))
        ? anterior : contaPadraoLancamentoRapido(listaContas));
      setCategoriaId(anterior => (anterior !== null
        && listaCategorias.some(categoria => !categoria.arquivada
          && categoria.natureza === tipoRef.current && categoria.id === anterior))
        ? anterior : categoriaPadraoLancamentoRapido(listaCategorias, tipoRef.current));
    } catch (e) {
      if (atual !== geracao.current || !montado.current) return;
      if (statusDe(e) === 401) {
        limparMemoriaLancamentoRapido();
        if (token) expire(token);
        return;
      }
      const problema = problemaDe(e);
      if (contasRef.current.length === 0 && categoriasRef.current.length === 0) {
        setErroCarga(problema.mensagem);
      } else {
        setErro(problema.mensagem);
      }
    } finally {
      if (atual === geracao.current && montado.current) setAtualizando(false);
    }
  }, [server, token, expire]);

  useEffect(() => {
    // Troca/expiração de sessão: descarta rascunho, chave, espera e resposta em voo da sessão anterior (W4).
    geracao.current += 1;
    chavePendente.current = null;
    enviando.current = false;
    if (timerEspera.current) {
      clearTimeout(timerEspera.current);
      timerEspera.current = null;
    }
    setContas([]);
    setCategorias([]);
    setTipo('DESPESA');
    setDescricao('');
    setValor(null);
    setData(dataHojeApi());
    setPagoEm(null);
    setContaId(null);
    setCategoriaId(null);
    setTocados({});
    setMensagem(null);
    setErro(null);
    setErrosCampo({});
    setFeedback(null);
    setSalvando(false);
    setEsperaSegundos(null);
    setAtualizando(false);
    setRefocoPedido(false);
    // A carga da nova sessão já cobre as listas; o primeiro foco depois dela não precisa revalidar de novo.
    focoInicial.current = true;
    void carregar();
  }, [carregar]);

  useFocusEffect(useCallback(() => {
    // O primeiro foco acontece junto da carga inicial; os seguintes revalidam as listas sem apagar o rascunho.
    if (focoInicial.current) {
      focoInicial.current = false;
      return;
    }
    void revalidarNoFoco();
  }, [revalidarNoFoco]));

  const contasDisponiveis = contasParaLancamento(contas, null);
  const categoriasDisponiveis = categoriasParaLancamento(categorias, tipo, null);
  const contaSelecionada = contas.find(conta => conta.id === contaId) ?? null;
  const moedaEfetiva = normalizarMoeda(contaSelecionada?.moeda ?? contas[0]?.moeda ?? 'BRL');
  const pago = pagoEm !== null;
  const camposBloqueados = salvando || esperaSegundos !== null;
  const rotuloNatureza = tipo === 'DESPESA' ? 'despesa' : 'receita';

  function validarCampos(): Record<string, string> {
    const erros: Record<string, string> = {};
    if (!descricao.trim()) {
      erros.descricao = 'Informe a descrição do lançamento.';
    } else if (descricao.trim().length > DESCRICAO_MAXIMA) {
      erros.descricao = `A descrição deve ter até ${DESCRICAO_MAXIMA} caracteres.`;
    } else if (!descricaoLancamentoValida(descricao)) {
      erros.descricao = "Use ao menos uma letra ou número e não use caracteres invisíveis, "
        + "de controle, '<' ou '>'.";
    }
    if (valor === null) erros.valorCentavos = 'Informe o valor.';
    else if (!Number.isInteger(valor)) {
      erros.valorCentavos = 'Informe o valor em centavos inteiros.';
    } else if (!Number.isSafeInteger(valor)) {
      erros.valorCentavos =
        'Valor acima do limite suportado pelo app. Informe um valor menor para continuar.';
    } else if (valor <= 0) {
      erros.valorCentavos = 'O valor deve ser maior que zero.';
    } else if (!valorLancamentoValido(valor)) {
      erros.valorCentavos = 'O valor deve ser de no máximo R$ 100.000.000.000,00.';
    }
    if (data === null) erros.data = 'Informe a data do lançamento.';
    else if (!dataApiValida(data)) erros.data = 'Data inválida.';
    if (!pagoEmValido(pagoEm)) erros.pagoEm = 'Data de pagamento inválida.';
    if (contaId === null) {
      erros.contaId = 'Escolha a conta do lançamento.';
    } else if (!contasDisponiveis.some(conta => conta.id === contaId)) {
      erros.contaId = 'Escolha uma conta disponível.';
    }
    if (categoriaId === null) {
      erros.categoriaId = 'Escolha a categoria do lançamento.';
    } else if (!categoriasDisponiveis.some(categoria => categoria.id === categoriaId)) {
      erros.categoriaId = `Escolha uma categoria de ${rotuloNatureza}.`;
    }
    return erros;
  }

  const locais = validarCampos();

  function erroDoCampo(campo: string): string | null {
    if (Object.prototype.hasOwnProperty.call(errosCampo, campo)) return errosCampo[campo];
    return tocados[campo] ? locais[campo] ?? null : null;
  }

  function tocar(campo: string) {
    setTocados(atual => (atual[campo] ? atual : { ...atual, [campo]: true }));
  }

  function limparMensagens() {
    setMensagem(null);
    setErro(null);
    setErrosCampo({});
    setFeedback(null);
  }

  function escolherTipo(novo: TipoLancamentoComum) {
    if (camposBloqueados) return;
    setTipo(novo);
    // RN-070/RN-071: a categoria da outra natureza não vale. No rápido, o campo vazio recebe a categoria
    // lembrada da nova natureza (D269 do web); sem lembrança válida, fica vazio.
    const validas = categoriasParaLancamento(categorias, novo, null);
    if (categoriaId === null || !validas.some(categoria => categoria.id === categoriaId)) {
      setCategoriaId(categoriaPadraoLancamentoRapido(categorias, novo));
    }
    limparMensagens();
  }

  function alternarPago(novo: boolean) {
    // Ligado: hoje (o rápido nunca chegou a ter outra data de pagamento). Desligado: pendente.
    setPagoEm(novo ? dataHojeApi() : null);
    limparMensagens();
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

  function limparApos401() {
    chavePendente.current = null;
    limparMemoriaLancamentoRapido();
    setDescricao('');
    setValor(null);
    setData(dataHojeApi());
    setPagoEm(null);
    setContaId(null);
    setCategoriaId(null);
    setTocados({});
    setMensagem(null);
    setErro(null);
    setErrosCampo({});
    setFeedback(null);
  }

  async function salvar() {
    if (!server || !token || enviando.current || camposBloqueados) return;
    setTocados({
      descricao: true, valorCentavos: true, data: true, contaId: true,
      categoriaId: true, pagoEm: true,
    });
    setMensagem(null);
    if (Object.keys(locais).length > 0) {
      setMensagem('Confira os campos destacados.');
      return;
    }
    if (valor === null || data === null || contaId === null || categoriaId === null) return;

    const dados: LancamentoFinanceiroCriacao = {
      tipo,
      descricao: descricao.trim(),
      valorCentavos: valor,
      data,
      pagoEm,
      contaId,
      categoriaId,
      observacao: null,
    };

    enviando.current = true;
    setErro(null);
    setErrosCampo({});
    setFeedback(null);
    setSalvando(true);
    try {
      await criarLancamento(server, token, dados, chaveDoEnvio(dados));
      chavePendente.current = null;
      // Só uma criação simples bem-sucedida atualiza a memória de conta/categoria (W4).
      lembrarPadroesLancamentoRapido(dados.contaId, dados.tipo, dados.categoriaId);
      // Lista/resumo recarregam no próximo foco, sem cache (mesmo padrão da recarga pós-escrita).
      marcarFinancasAlteradas();
      setFeedback('Lançamento criado.');
      setDescricao('');
      setValor(null);
      setData(dataHojeApi());
      setPagoEm(null);
      setTipo('DESPESA');
      setContaId(dados.contaId);
      setCategoriaId(categoriaPadraoLancamentoRapido(categorias, 'DESPESA'));
      setTocados({});
      setMensagem(null);
      setRefocoPedido(true);
    } catch (e) {
      const problema = problemaDe(e);
      const status = statusDe(e);

      if (status === 401) {
        limparApos401();
        if (token) expire(token);
      }
      if (status === 429 && e instanceof ApiError && e.retryAfterSegundos !== null) {
        iniciarEspera(e.retryAfterSegundos);
      }
      if (e instanceof ApiError && e.code === 'CHAVE_IDEMPOTENCIA_REUTILIZADA') {
        chavePendente.current = null;
      }

      // Na criação o formulário e a chave são preservados para a retentativa; o erro fica visível.
      setErro(problema.mensagem);
      setErrosCampo(problema.campos);
    } finally {
      enviando.current = false;
      if (montado.current) setSalvando(false);
    }
  }

  function abrirLancamentos() {
    // Nenhum parâmetro/estado financeiro vai na navegação (W4): a lista recarrega pelo foco quando marcada.
    router.push('/financas/lancamentos');
  }

  function usarFormularioCompleto() {
    // Só a intenção de UI vai na memória (ligada ao usuário); o rascunho não é transferido nem persistido.
    solicitarFormularioCompleto(usuarioId);
    router.push('/financas/lancamentos');
  }

  if (!session) return null;

  return <Screen title="Lançamento rápido" eyebrow="FINANÇAS"
    subtitle="Registre uma despesa ou receita em poucos segundos."
    headerExtra={<ModuloSeletor />}>
    {feedback ? <PremiumCard tone="primary" style={{ gap: tokens.space.sm }}>
      <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
        style={{ color: colors.success, fontSize: tokens.font.body, fontWeight: tokens.weight.semibold }}>
        {feedback}
      </Text>
      <Button title="Ver lançamentos" icon="list" variant="soft"
        style={{ minHeight: tokens.touch }} onPress={abrirLancamentos} />
    </PremiumCard> : null}

    <ErrorState message={erroCarga} retry={() => { void carregar(); }} />
    {carregando ? <LoadingSkeleton rows={3} label="Carregando contas e categorias" /> : null}

    {!carregando && !erroCarga ? <PremiumCard style={{ gap: tokens.space.md }}>
      <Label size="subtitle" weight="bold">Novo lançamento</Label>
      <View accessibilityLiveRegion="polite">
        <Label muted size="caption">
          Despesa, data de hoje e pendente já preenchidos. Digite a descrição e o valor — a conta e a
          categoria ficam lembradas nesta sessão.
        </Label>
      </View>
      <ErrorState message={erro} />
      {esperaSegundos !== null ? <Label muted size="caption">
        Aguarde {esperaSegundos} segundos antes de tentar novamente.
      </Label> : null}
      {atualizando ? <View accessibilityLiveRegion="polite">
        <Label muted size="micro">Atualizando contas e categorias…</Label>
      </View> : null}

      <View accessibilityRole="radiogroup" accessibilityLabel="Tipo do lançamento" style={{ gap: 6 }}>
        <Label size="caption" weight="semibold" muted>Tipo</Label>
        <Row>
          {TIPOS_LANCAMENTO.map(valorTipo => <OpcaoCampo key={valorTipo}
            rotulo={ROTULOS_TIPO_LANCAMENTO[valorTipo]}
            acessibilidade={`Tipo ${ROTULOS_TIPO_LANCAMENTO[valorTipo]}`}
            selecionado={tipo === valorTipo} desabilitado={camposBloqueados}
            onPress={() => escolherTipo(valorTipo)} />)}
        </Row>
        <ErroDoCampo texto={erroDoCampo('tipo')} />
      </View>

      <View style={{ gap: 6 }}>
        <Input label="Descrição" key={`descricao-${descricaoVersao}`} value={descricao} autoFocus
          inputRef={descricaoRef}
          onChangeText={texto => { setDescricao(texto); limparMensagens(); }}
          onBlur={() => tocar('descricao')} maxLength={DESCRICAO_MAXIMA}
          autoCapitalize="sentences" editable={!camposBloqueados}
          invalid={!!erroDoCampo('descricao')} placeholder="Almoço, salário…" />
        <ErroDoCampo texto={erroDoCampo('descricao')} />
      </View>

      <View style={{ gap: 6 }}>
        <Label size="caption" weight="semibold" muted>Valor</Label>
        <CampoDinheiro value={valor}
          onChange={novo => { setValor(novo); limparMensagens(); }}
          label="Valor do lançamento" moeda={moedaEfetiva}
          erro={erroDoCampo('valorCentavos')} invalido={!!erroDoCampo('valorCentavos')}
          desabilitado={camposBloqueados} onBlur={() => tocar('valorCentavos')}
          accessibilityHint="Digite o valor em reais; o sinal vem do tipo escolhido." />
      </View>

      <View style={{ gap: 6 }}>
        <Label size="caption" weight="semibold" muted>Data</Label>
        <CampoData value={data}
          onChange={novo => { setData(novo); limparMensagens(); }}
          label="Data do lançamento"
          erro={erroDoCampo('data')} invalido={!!erroDoCampo('data')}
          desabilitado={camposBloqueados} onBlur={() => tocar('data')} />
        <Label muted size="micro">
          {`Padrão: hoje (${formatarDataApi(dataHojeApi()) ?? '—'}). A data é editável.`}
        </Label>
      </View>

      <View accessibilityRole="radiogroup" accessibilityLabel="Conta do lançamento" style={{ gap: 6 }}>
        <Label size="caption" weight="semibold" muted>Conta</Label>
        <Row>
          {contasDisponiveis.map(conta => <OpcaoCampo key={conta.id} rotulo={conta.nome}
            acessibilidade={`Conta ${conta.nome}`} selecionado={contaId === conta.id}
            desabilitado={camposBloqueados}
            onPress={() => { setContaId(conta.id); limparMensagens(); }} />)}
        </Row>
        {contasDisponiveis.length === 0 ? <Label muted size="micro">
          Nenhuma conta ativa. Crie ou desarquive uma conta em Planejar › Contas.
        </Label> : null}
        <ErroDoCampo texto={erroDoCampo('contaId')} />
      </View>

      <View accessibilityRole="radiogroup" accessibilityLabel="Categoria do lançamento" style={{ gap: 6 }}>
        <Label size="caption" weight="semibold" muted>Categoria</Label>
        <Row>
          {categoriasDisponiveis.map(categoria => {
            const caminho = caminhoCategoria(categorias, categoria.id) ?? categoria.nome;
            return <OpcaoCampo key={categoria.id} rotulo={caminho}
              acessibilidade={`Categoria ${caminho}`} selecionado={categoriaId === categoria.id}
              desabilitado={camposBloqueados}
              onPress={() => { setCategoriaId(categoria.id); limparMensagens(); }} />;
          })}
        </Row>
        {categoriasDisponiveis.length === 0 ? <Label muted size="micro">
          Nenhuma categoria de {rotuloNatureza} ativa. Crie uma em Planejar › Categorias.
        </Label> : null}
        <ErroDoCampo texto={erroDoCampo('categoriaId')} />
      </View>

      <ToggleRow label="Já foi pago"
        description={pago
          ? 'O lançamento fica pago na data de hoje.'
          : 'Sem data de pagamento, o lançamento fica pendente.'}
        value={pago} onChange={alternarPago} disabled={camposBloqueados} />
      {pagoEm ? <View testID="lancamento-rapido-pago-em">
        <Label muted size="caption">Pago em {formatarDataApi(pagoEm) ?? pagoEm}</Label>
      </View> : null}
      <ErroDoCampo texto={erroDoCampo('pagoEm')} />

      {mensagem ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
        style={{ color: colors.danger, fontSize: tokens.font.caption }}>{mensagem}</Text> : null}

      <Button title="Salvar lançamento" icon="check" loading={salvando}
        disabled={esperaSegundos !== null} onPress={() => { void salvar(); }} />
      <Button title="Usar formulário completo" icon="edit-3" variant="secondary"
        disabled={salvando} onPress={usarFormularioCompleto} />
      <Label muted size="micro">
        Abre a criação em branco na aba Lançamentos, onde também ficam a transferência e o ajuste de
        saldo. O que você digitou continua nesta aba e não é enviado para a outra tela.
      </Label>
    </PremiumCard> : null}
  </Screen>;
}
