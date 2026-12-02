import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import {
  Badge, Button, Confirm, Divider, EmptyState, ErrorState, IconButton, Label, LoadingSkeleton,
  PremiumCard, Row, Screen, SectionHeader, ToggleRow,
} from '../../components/ui';
import { useAuth } from '../../state/AuthProvider';
import { ApiError, isNetworkError } from '../../services/api';
import {
  arquivarCategoria, atualizarCategoria, criarCategoria, desarquivarCategoria, excluirCategoria,
  listarCategorias,
} from '../../services/financas';
import {
  CategoriaFinanceira, CategoriaFinanceiraAtualizacao, CategoriaFinanceiraCriacao,
  NaturezaCategoria,
} from '../../types/financas';
import {
  agruparCategorias, arquivadaComMesmoNome, corCategoriaValida, NivelCategoria, RamoCategoria,
  resumoSubcategorias,
} from '../../domain/financas/categorias';
import { chaveIdempotencia } from '../../domain/financas/idempotencia';
import { ErroDeFormulario, traduzirErroDeTransporte } from '../../domain/financas/problema-api';
import { tokens, useTheme } from '../../theme/ThemeProvider';
import { CategoriaFormulario } from './CategoriaFormulario';
import { iconeDaCategoria } from './iconesCategoria';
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

/**
 * Texto do erro de escrita.
 *
 * O servidor manda a mensagem pt-BR (ADR-0007). A tela só acrescenta contexto ao 409
 * `CATEGORIA_DUPLICADA` quando existe uma categoria **arquivada** com o mesmo nome no mesmo nível:
 * a unicidade não libera o nome ao arquivar e, como o toggle mostra as arquivadas, o usuário
 * entende por que o nome está reservado (D22, mesma decisão D64 do web). A comparação é só de
 * exibição — quem decide unicidade continua sendo o servidor.
 */
function mensagemDoErro(
  erro: unknown,
  categorias: readonly CategoriaFinanceira[],
  nivel: NivelCategoria,
  nome: string,
): string {
  const problema = problemaDe(erro);
  if (!(erro instanceof ApiError) || erro.code !== 'CATEGORIA_DUPLICADA') return problema.mensagem;
  if (!arquivadaComMesmoNome(categorias, nivel, nome)) return problema.mensagem;
  const base = problema.campos.nome ?? problema.mensagem;
  return `${base} O nome está reservado por uma categoria arquivada neste nível: `
    + 'desarquive-a ou use outro nome.';
}

/** Marcador da categoria: ícone do slug quando conhecido, senão a cor (D24). */
function MarcaCategoria({ categoria, tamanho = 36 }: {
  categoria: CategoriaFinanceira; tamanho?: number;
}) {
  const { colors } = useTheme();
  const cor = categoria.cor && corCategoriaValida(categoria.cor) ? categoria.cor : null;
  const icone = iconeDaCategoria(categoria.icone);
  return <View accessible={false} style={{ width: tamanho, height: tamanho, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSecondary }}>
    {icone
      ? <Feather name={icone} size={17} color={cor ?? colors.muted} />
      : <View style={{ width: 12, height: 12, borderRadius: 6,
        backgroundColor: cor ?? colors.border }} />}
  </View>;
}

interface AcoesCategoria {
  bloqueado: boolean;
  onEditar: (categoria: CategoriaFinanceira) => void;
  onSubcategoria: (raiz: CategoriaFinanceira) => void;
  onArquivar: (categoria: CategoriaFinanceira) => void;
  onDesarquivar: (categoria: CategoriaFinanceira) => void;
  onExcluir: (categoria: CategoriaFinanceira) => void;
}

/** Botões de uma categoria (raiz ou filha); rótulos acessíveis nomeiam o nível e o pai. */
function AcoesDaCategoria({ categoria, filhaDe, bloqueado, onEditar, onSubcategoria, onArquivar,
  onDesarquivar, onExcluir }: AcoesCategoria & {
  categoria: CategoriaFinanceira; filhaDe: CategoriaFinanceira | null;
}) {
  const nome = String(categoria.nome);
  const descricao = filhaDe ? `subcategoria ${nome} de ${String(filhaDe.nome)}` : `categoria ${nome}`;
  return <Row>
    {categoria.arquivada ? null : <IconButton icon="edit-2" label={`Editar ${descricao}`}
      disabled={bloqueado} onPress={() => onEditar(categoria)} />}
    {!filhaDe && !categoria.arquivada ? <IconButton icon="plus"
      label={`Adicionar subcategoria em ${nome}`} disabled={bloqueado}
      onPress={() => onSubcategoria(categoria)} /> : null}
    {categoria.arquivada
      ? <IconButton icon="rotate-ccw" label={`Desarquivar ${descricao}`}
        disabled={bloqueado} onPress={() => onDesarquivar(categoria)} />
      : <IconButton icon="archive" label={`Arquivar ${descricao}`}
        disabled={bloqueado} onPress={() => onArquivar(categoria)} />}
    <IconButton icon="trash-2" tone="danger" label={`Excluir ${descricao}`}
      disabled={bloqueado} onPress={() => onExcluir(categoria)} />
  </Row>;
}

/** Filha indentada abaixo da raiz, com o vínculo pai/filha explícito. */
function LinhaFilha({ filha, raiz, ...acoes }: AcoesCategoria & {
  filha: CategoriaFinanceira; raiz: CategoriaFinanceira;
}) {
  const { colors } = useTheme();
  return <View style={{ marginLeft: tokens.space.md, paddingLeft: tokens.space.md,
    borderLeftWidth: 2, borderLeftColor: colors.border, gap: tokens.space.xs }}>
    <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
      <Row style={{ flexWrap: 'nowrap', flex: 1 }}>
        <MarcaCategoria categoria={filha} tamanho={28} />
        <View style={{ flex: 1, gap: 1 }}>
          <Label weight="semibold" numberOfLines={1}>{String(filha.nome)}</Label>
          <Label muted size="micro">Subcategoria de {String(raiz.nome)}</Label>
        </View>
      </Row>
      {filha.arquivada ? <Badge title="Arquivada" tone="muted" /> : null}
    </Row>
    <AcoesDaCategoria categoria={filha} filhaDe={raiz} {...acoes} />
  </View>;
}

/** Raiz da árvore com as subcategorias; a contagem inclui as arquivadas (motivo de um 409). */
function CartaoRaiz({ ramo, ...acoes }: AcoesCategoria & { ramo: RamoCategoria }) {
  const raiz = ramo.raiz;
  return <PremiumCard style={{ gap: tokens.space.sm }}>
    <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
      <Row style={{ flexWrap: 'nowrap', flex: 1 }}>
        <MarcaCategoria categoria={raiz} />
        <View style={{ flex: 1, gap: 2 }}>
          <Row style={{ flexWrap: 'nowrap' }}>
            <Label size="subtitle" weight="bold" numberOfLines={1}
              style={{ flexShrink: 1 }}>{String(raiz.nome)}</Label>
            {raiz.arquivada ? <Badge title="Arquivada" tone="muted" /> : null}
          </Row>
          <Label muted size="micro">
            Categoria principal · {resumoSubcategorias(ramo)}
          </Label>
        </View>
      </Row>
    </Row>
    <AcoesDaCategoria categoria={raiz} filhaDe={null} {...acoes} />
    {ramo.filhas.length > 0 ? <>
      <Divider />
      {ramo.filhas.map(filha => <LinhaFilha key={filha.id} filha={filha} raiz={raiz} {...acoes} />)}
    </> : null}
  </PremiumCard>;
}

/** Título da seção por natureza (o rótulo do contrato no plural). */
function tituloDaSecao(natureza: NaturezaCategoria): string {
  return natureza === 'DESPESA' ? 'Despesas' : 'Receitas';
}

/**
 * Categorias financeiras no app (F1-T02-mobile, contrato §8).
 *
 * Lista a lista plana da API em **dois níveis** agrupados por natureza (despesa → receita), com
 * "Mostrar arquivadas" ligado por padrão (o nome continua reservado — D22/D64 do web), cria raiz ou
 * subcategoria com `Idempotency-Key` por envio (RN-100), edita nome/cor/ícone com a `versao` lida
 * (RN-103) e arquiva/desarquiva/exclui. Natureza, hierarquia e unicidade são decididas no servidor;
 * a tela espelha só para explicar o erro. Nenhum valor financeiro é calculado nem persistido.
 */
export default function CategoriasScreen() {
  const { session, expire } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();

  const server = session?.server;
  const token = session?.token;

  const [categorias, setCategorias] = useState<CategoriaFinanceira[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mostrarArquivadas, setMostrarArquivadas] = useState(true);
  const [formAberto, setFormAberto] = useState(false);
  const [formChave, setFormChave] = useState(0);
  const [editando, setEditando] = useState<CategoriaFinanceira | null>(null);
  const [paiPadrao, setPaiPadrao] = useState<CategoriaFinanceira | null>(null);
  const [confirmando, setConfirmando] = useState<CategoriaFinanceira | null>(null);
  const [esperaSegundos, setEsperaSegundos] = useState<number | null>(null);

  const geracao = useRef(0);
  const montado = useRef(true);
  const timerEspera = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Trava síncrona do envio: dois toques no mesmo frame não disparam duas criações. */
  const enviando = useRef(false);
  /** Trava síncrona das ações da lista (arquivar/desarquivar/excluir) contra duplo toque. */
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
      const lista = await listarCategorias(server, token, true);
      if (atual !== geracao.current || !montado.current) return;
      setCategorias(lista);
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
    setCategorias([]);
    setFormAberto(false);
    setEditando(null);
    setPaiPadrao(null);
    setErro(null);
    setErroCarga(null);
    setFeedback(null);
    setMostrarArquivadas(true);
    void carregar();
  }, [carregar]);

  const acoesBloqueadas = salvando || ocupado || carregando || esperaSegundos !== null;

  const secoes = useMemo(
    () => agruparCategorias(categorias, mostrarArquivadas),
    [categorias, mostrarArquivadas],
  );
  const totalVisiveis = secoes.reduce(
    (total, secao) => total + secao.ramos.reduce((soma, ramo) => soma + 1 + ramo.filhas.length, 0),
    0,
  );
  const paisDisponiveis = useMemo(
    () => categorias.filter(categoria => categoria.categoriaPaiId === null && !categoria.arquivada),
    [categorias],
  );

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
    setPaiPadrao(null);
    setFormAberto(true);
    setFormChave(chave => chave + 1);
  }

  function abrirSubcategoria(raiz: CategoriaFinanceira) {
    if (acoesBloqueadas || raiz.arquivada) return;
    chavePendente.current = null;
    limparMensagens();
    setEditando(null);
    setPaiPadrao(raiz);
    setFormAberto(true);
    setFormChave(chave => chave + 1);
  }

  function abrirEdicao(categoria: CategoriaFinanceira) {
    if (acoesBloqueadas || categoria.arquivada) return;
    chavePendente.current = null;
    limparMensagens();
    setEditando(categoria);
    setPaiPadrao(null);
    setFormAberto(true);
    setFormChave(chave => chave + 1);
  }

  function fecharFormulario() {
    // A chave vale só para a sessão do formulário aberta: fechar/abrir de novo renova o envio,
    // mesmo com payload idêntico (D42). A retentativa sem fechar continua reusando a mesma chave.
    chavePendente.current = null;
    setEditando(null);
    setPaiPadrao(null);
    setFormAberto(false);
    setFormChave(chave => chave + 1);
  }

  function chaveDoEnvio(dados: CategoriaFinanceiraCriacao): string {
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

  function removerEdicaoSeFor(categoriaId: number) {
    if (editando?.id !== categoriaId) return;
    chavePendente.current = null;
    setEditando(null);
    setPaiPadrao(null);
    setFormAberto(false);
    setFormChave(chave => chave + 1);
  }

  function tratarErroDeEscrita(
    e: unknown,
    ehEdicao: boolean,
    nivel: NivelCategoria,
    nome: string,
  ) {
    const problema = problemaDe(e);
    const status = statusDe(e);

    // 401: a sessão já caiu; não deixa dado financeiro digitado nem a chave presa em memória.
    if (status === 401) {
      chavePendente.current = null;
      fecharFormulario();
      if (token) expire(token);
    }

    // Versão vencida, categoria arquivada ou excluída em outra sessão: a edição não continua com
    // estado velho; recarrega a lista e encerra o formulário. Na criação (POST), formulário e chave
    // são preservados para a retentativa.
    if (ehEdicao && (status === 409 || status === 404)) {
      fecharFormulario();
      void carregar(true);
    }

    if (status === 429 && e instanceof ApiError && e.retryAfterSegundos !== null) {
      iniciarEspera(e.retryAfterSegundos);
    }

    // 422 de chave já usada com outro conteúdo: a chave pendente não serve para a retentativa
    // (5xx/rede/429 a preservam de propósito).
    if (e instanceof ApiError && e.code === 'CHAVE_IDEMPOTENCIA_REUTILIZADA') {
      chavePendente.current = null;
    }

    // Gravado depois do reset/recarga para a mensagem da escrita não ser sobrescrita por erro de carga.
    setErro(mensagemDoErro(e, categorias, nivel, nome));
    setErrosCampo(problema.campos);
  }

  function tratarErroDeAcao(e: unknown, alvo: CategoriaFinanceira) {
    const status = statusDe(e);
    setConfirmando(null);

    if (status === 401) {
      chavePendente.current = null;
      fecharFormulario();
      if (token) expire(token);
    }
    if (status === 409 || status === 404) {
      removerEdicaoSeFor(alvo.id);
      void carregar(true);
    }
    if (status === 429 && e instanceof ApiError && e.retryAfterSegundos !== null) {
      iniciarEspera(e.retryAfterSegundos);
    }
    setErro(mensagemDoErro(e, categorias,
      { natureza: alvo.natureza, categoriaPaiId: alvo.categoriaPaiId }, alvo.nome));
  }

  async function executarEscrita(
    executar: () => Promise<unknown>,
    mensagem: string,
    ehEdicao: boolean,
    nivel: NivelCategoria,
    nome: string,
  ) {
    if (!server || !token || enviando.current || acoesBloqueadas) return;
    enviando.current = true;
    limparMensagens();
    setSalvando(true);
    try {
      await executar();
      setFeedback(mensagem);
      chavePendente.current = null;
      fecharFormulario();
      await carregar();
    } catch (e) {
      tratarErroDeEscrita(e, ehEdicao, nivel, nome);
    } finally {
      enviando.current = false;
      if (montado.current) setSalvando(false);
    }
  }

  function salvarCriacao(dados: CategoriaFinanceiraCriacao) {
    if (!server || !token || enviando.current || acoesBloqueadas) return;
    const chave = chaveDoEnvio(dados);
    void executarEscrita(
      () => criarCategoria(server, token, dados, chave),
      'Categoria criada.',
      false,
      { natureza: dados.natureza, categoriaPaiId: dados.categoriaPaiId },
      dados.nome,
    );
  }

  function salvarEdicao(dados: CategoriaFinanceiraAtualizacao) {
    const edicao = editando;
    if (!server || !token || !edicao || enviando.current || acoesBloqueadas) return;
    void executarEscrita(
      () => atualizarCategoria(server, token, edicao.id, dados),
      'Categoria atualizada.',
      true,
      { natureza: edicao.natureza, categoriaPaiId: edicao.categoriaPaiId },
      dados.nome,
    );
  }

  async function executarAcao(
    alvo: CategoriaFinanceira,
    mensagem: string,
    acao: (server: string, token: string, id: number) => Promise<unknown>,
  ) {
    if (!server || !token || acoesBloqueadas || acaoEmVoo.current) return;
    acaoEmVoo.current = true;
    limparMensagens();
    setOcupado(true);
    try {
      await acao(server, token, alvo.id);
      setFeedback(mensagem);
      removerEdicaoSeFor(alvo.id);
      await carregar(true);
    } catch (e) {
      tratarErroDeAcao(e, alvo);
    } finally {
      acaoEmVoo.current = false;
      if (montado.current) setOcupado(false);
    }
  }

  if (!session) return null;

  const editandoPai = editando && editando.categoriaPaiId !== null
    ? categorias.find(categoria => categoria.id === editando.categoriaPaiId) ?? null : null;
  const paiPadraoAtual = paiPadrao
    ? categorias.find(categoria => categoria.id === paiPadrao.id) ?? paiPadrao : null;

  return <Screen title="Categorias" eyebrow="FINANÇAS"
    subtitle="Classifique despesas e receitas em dois níveis."
    headerExtra={<ModuloSeletor />}
    onBack={() => (router.canGoBack() ? router.back() : router.replace('/financas/planejar'))}
    refreshing={carregando && categorias.length > 0}
    onRefresh={() => { void carregar(); }}
    action={<Button title="Nova" icon="plus" compact disabled={acoesBloqueadas} onPress={abrirNova} />}>
    {feedback ? <Text accessibilityLiveRegion="polite"
      style={{ color: colors.success, fontSize: tokens.font.caption }}>{feedback}</Text> : null}
    {!formAberto ? <ErrorState message={erro} /> : null}
    {esperaSegundos !== null && !formAberto ? <Text accessibilityLiveRegion="polite"
      style={{ color: colors.warning, fontSize: tokens.font.caption }}>
      Aguarde {esperaSegundos} segundos antes de tentar novamente.
    </Text> : null}

    {formAberto ? <CategoriaFormulario key={formChave} categoria={editando} paiAtual={editandoPai}
      paiPadrao={paiPadraoAtual} paisDisponiveis={paisDisponiveis} salvando={salvando}
      bloqueado={acoesBloqueadas && !salvando} esperaSegundos={esperaSegundos}
      erroGeral={erro} errosCampo={errosCampo}
      onSalvarCriacao={salvarCriacao} onSalvarEdicao={salvarEdicao}
      onCancelar={fecharFormulario} onEditar={limparMensagens} /> : null}

    {erroCarga ? <ErrorState message={erroCarga} retry={() => { void carregar(); }} /> : null}

    {carregando && categorias.length === 0
      ? <LoadingSkeleton rows={4} label="Carregando categorias" /> : null}

    {!carregando && categorias.length === 0 && !erroCarga && !formAberto ? <EmptyState
      title="Nenhuma categoria por aqui"
      detail="Crie categorias de despesa e receita (e subcategorias) para classificar seus lançamentos."
      icon="tag"
      action={<Button title="Criar categoria" icon="plus" variant="soft" compact
        onPress={abrirNova} />} /> : null}

    {categorias.length > 0 ? <ToggleRow label="Mostrar arquivadas"
      description="As categorias arquivadas continuam reservando o nome."
      value={mostrarArquivadas} onChange={setMostrarArquivadas} /> : null}

    {categorias.length > 0 && totalVisiveis === 0 ? <Label muted size="caption">
      Nenhuma categoria ativa com o filtro atual.
    </Label> : null}

    {secoes.map(secao => {
      const contagem = secao.ramos.reduce((soma, ramo) => soma + 1 + ramo.filhas.length, 0);
      return <React.Fragment key={secao.natureza}>
        <SectionHeader title={tituloDaSecao(secao.natureza)}
          subtitle={`${contagem} ${contagem === 1 ? 'categoria' : 'categorias'}`} />
        {secao.ramos.map(ramo => <CartaoRaiz key={ramo.raiz.id} ramo={ramo}
          bloqueado={acoesBloqueadas}
          onEditar={abrirEdicao} onSubcategoria={abrirSubcategoria}
          onArquivar={alvo => { void executarAcao(alvo, 'Categoria arquivada.', arquivarCategoria); }}
          onDesarquivar={alvo => {
            void executarAcao(alvo, 'Categoria desarquivada.', desarquivarCategoria);
          }}
          onExcluir={alvo => { if (!acoesBloqueadas) setConfirmando(alvo); }} />)}
      </React.Fragment>;
    })}

    <Confirm visible={!!confirmando} title="Excluir categoria?" confirmLabel="Excluir categoria"
      busy={ocupado}
      message={confirmando
        ? `“${String(confirmando.nome)}” será excluída definitivamente. Exclua as subcategorias antes — arquivá-las não libera a exclusão da principal. Para manter o histórico, arquive a categoria principal.`
        : ''}
      onCancel={() => setConfirmando(null)}
      onConfirm={() => {
        const alvo = confirmando;
        if (!alvo) return;
        setConfirmando(null);
        void executarAcao(alvo, 'Categoria excluída.', excluirCategoria);
      }} />
  </Screen>;
}
