import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, ErrorState, Input, Label, PremiumCard, Row, ToggleRow } from '../../components/ui';
import { dataApiValida, dataHojeApi, formatarDataApi } from '../../domain/financas/data';
import { normalizarMoeda } from '../../domain/financas/dinheiro';
import {
  avisoSaldoInicial, caminhoCategoria, categoriasParaLancamento, contasParaLancamento,
  DESCRICAO_MAXIMA, descricaoLancamentoValida, OBSERVACAO_MAXIMA, observacaoLancamentoValida,
  pagoEmValido, valorLancamentoValido,
} from '../../domain/financas/lancamentos';
import { direcaoAjusteValida, rotuloDaDirecaoAjuste } from '../../domain/financas/ajustes';
import {
  avisoMoedasDiferentes, contasParaTransferencia, TransferenciaConsolidada,
} from '../../domain/financas/transferencias';
import {
  AjusteSaldoCriacao, CategoriaFinanceira, ContaFinanceira, DirecaoAjuste, DIRECOES_AJUSTE,
  LancamentoFinanceiro, LancamentoFinanceiroCriacao, ROTULOS_TIPO_LANCAMENTO, TIPOS_LANCAMENTO,
  TipoLancamentoComum, TransferenciaCriacao,
} from '../../types/financas';
import { tokens, useTheme } from '../../theme/ThemeProvider';
import { CampoData } from './CampoData';
import { CampoDinheiro } from './CampoDinheiro';

/** Modo do formulário: os dois tipos comuns, a transferência (F1-T04) e o ajuste de saldo (F1-T07). */
type ModoFormulario = TipoLancamentoComum | 'TRANSFERENCIA' | 'AJUSTE';

interface LancamentoFormularioProps {
  /** Lançamento comum (ou ajuste) em edição; `null` cria um novo ou edita uma transferência. */
  lancamento: LancamentoFinanceiro | null;
  /** Transferência em edição (pela `grupoId`); `null` cria um novo lançamento/transferência/ajuste. */
  transferencia: TransferenciaConsolidada | null;
  /** Lista completa (com arquivadas): o filtro de seleção é feito aqui, pela natureza e pelo histórico. */
  contas: ContaFinanceira[];
  categorias: CategoriaFinanceira[];
  salvando: boolean;
  bloqueado: boolean;
  /** Segundos do `Retry-After` de um 429; bloqueia novo envio enquanto durar. */
  esperaSegundos: number | null;
  /** Mensagem do Problem Details da última escrita. */
  erroGeral: string | null;
  /** `errors[]` por campo do 400/409/422 do servidor. */
  errosCampo: Record<string, string>;
  onSalvar: (dados: LancamentoFinanceiroCriacao) => void;
  onSalvarTransferencia: (dados: TransferenciaCriacao) => void;
  onSalvarAjuste: (dados: AjusteSaldoCriacao) => void;
  onCancelar: () => void;
  /** Chamado quando o usuário edita algo: limpa a mensagem/erros do servidor. */
  onEditar: () => void;
}

/** Botão de opção (tipo/conta/categoria) com alvo de toque de 44 px e estado de seleção acessível. */
function Opcao({ rotulo, acessibilidade, selecionado, desabilitado = false, onPress }: {
  rotulo: string; acessibilidade: string; selecionado: boolean; desabilitado?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="radio" accessibilityLabel={acessibilidade}
    accessibilityState={{ selected: selecionado, disabled: desabilitado }} disabled={desabilitado}
    onPress={onPress}
    style={({ pressed }) => [{ minHeight: 44, paddingHorizontal: 14, paddingVertical: 8,
      borderRadius: tokens.radius.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
      borderColor: selecionado ? colors.primary : colors.border,
      backgroundColor: selecionado ? colors.primarySoft : colors.surface,
      opacity: desabilitado ? 0.5 : pressed ? 0.8 : 1 }]}>
    <Text style={{ color: selecionado ? colors.primary : colors.text, fontSize: tokens.font.caption,
      fontWeight: selecionado ? tokens.weight.bold : tokens.weight.medium }}>{rotulo}</Text>
  </Pressable>;
}

/** Erro de campo anunciado (o `Input` compartilhado não tem `role="alert"` no texto). */
function ErroDoCampo({ texto }: { texto: string | null }) {
  const { colors } = useTheme();
  if (!texto) return null;
  return <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
    style={{ color: colors.danger, fontSize: tokens.font.caption }}>{texto}</Text>;
}

/** Opções do seletor de tipo: criação oferece transferência/ajuste; edição fica no tipo do registro (D136). */
function tiposDoFormulario(
  lancamento: LancamentoFinanceiro | null,
  transferencia: TransferenciaConsolidada | null,
): readonly ModoFormulario[] {
  if (transferencia) return ['TRANSFERENCIA'];
  if (lancamento?.tipo === 'AJUSTE') return ['AJUSTE'];
  if (lancamento) return TIPOS_LANCAMENTO;
  return [...TIPOS_LANCAMENTO, 'TRANSFERENCIA', 'AJUSTE'];
}

/**
 * Formulário de criação/edição de lançamento comum, de transferência e de ajuste de saldo (F1-T03/F1-T04/F1-T07).
 *
 * No modo comum coleta tipo, descrição, valor (`CampoDinheiro`, centavos positivos), data (`CampoData`,
 * sem fuso), conta, categoria **filtrada pela natureza do tipo** e observação. No modo transferência
 * coleta origem, destino, valor, data, descrição e "Já foi pago" — **sem** categoria/observação —,
 * recusa origem = destino no cliente (o 422 `TRANSFERENCIA_MESMA_CONTA` do servidor marca o
 * `contaDestinoId`) e avisa quando as contas usam moedas diferentes (a API é a autoridade). No modo
 * **ajuste** coleta a direção (`POSITIVO` = entrada/soma, `NEGATIVO` = saída/subtrai), valor, data, conta,
 * descrição, observação e "Já foi pago" — **sem** categoria/moeda (o ajuste é correção de saldo, não
 * receita/despesa; a moeda vem da conta). "Já foi pago" é traduzido em `pagoEm`: ligado usa a data de hoje
 * (na edição, preserva a data lida enquanto o status não muda) e desligado envia `null` (pendente) — o corpo
 * não tem booleano `pago`. Conta/categoria arquivada só aparece quando é a que o registro em edição já usa
 * (RF-09/D77); trocar para uma arquivada continua sendo 409 do servidor. Nenhum valor é somado, convertido ou
 * arredondado aqui.
 */
export function LancamentoFormulario({
  lancamento, transferencia, contas, categorias, salvando, bloqueado, esperaSegundos, erroGeral,
  errosCampo, onSalvar, onSalvarTransferencia, onSalvarAjuste, onCancelar, onEditar,
}: LancamentoFormularioProps) {
  const { colors } = useTheme();

  const contasIniciais = contasParaLancamento(contas, lancamento?.contaId ?? null);
  const [modo, setModo] = useState<ModoFormulario>(() => {
    if (transferencia) return 'TRANSFERENCIA';
    return lancamento && lancamento.tipo !== 'TRANSFERENCIA' ? lancamento.tipo : 'DESPESA';
  });
  const [direcao, setDirecao] = useState<DirecaoAjuste>(() =>
    (lancamento?.tipo === 'AJUSTE' ? lancamento.direcaoAjuste : null) ?? 'POSITIVO');
  const [descricao, setDescricao] = useState(
    transferencia?.descricao ?? lancamento?.descricao ?? '');
  const [valor, setValor] = useState<number | null>(
    transferencia?.valorCentavos ?? lancamento?.valorCentavos ?? null);
  const [data, setData] = useState<string | null>(
    transferencia?.data ?? lancamento?.data ?? dataHojeApi());
  const [contaId, setContaId] = useState<number | null>(
    lancamento?.contaId ?? contasIniciais[0]?.id ?? null);
  const [categoriaId, setCategoriaId] = useState<number | null>(lancamento?.categoriaId ?? null);
  const [observacao, setObservacao] = useState(lancamento?.observacao ?? '');
  const [pagoEm, setPagoEm] = useState<string | null>(
    transferencia?.pagoEm ?? lancamento?.pagoEm ?? null);
  const [origemId, setOrigemId] = useState<number | null>(transferencia?.contaOrigemId ?? null);
  const [destinoId, setDestinoId] = useState<number | null>(transferencia?.contaDestinoId ?? null);
  const [tocados, setTocados] = useState<Record<string, boolean>>({});
  const [mensagem, setMensagem] = useState<string | null>(null);

  const modoTransferencia = modo === 'TRANSFERENCIA';
  const modoAjuste = modo === 'AJUSTE';
  const tipos = tiposDoFormulario(lancamento, transferencia);
  const tiposTravados = !!lancamento || !!transferencia;
  const contasDisponiveis = contasParaLancamento(contas, lancamento?.contaId ?? null);
  const contasDaTransferencia = contasParaTransferencia(
    contas, transferencia?.contaOrigemId ?? null, transferencia?.contaDestinoId ?? null);
  const contasDestinoDisponiveis = contasDaTransferencia.filter(conta => conta.id !== origemId);
  const categoriasDisponiveis = categoriasParaLancamento(
    categorias,
    modo === 'TRANSFERENCIA' || modo === 'AJUSTE' ? 'DESPESA' : modo,
    lancamento?.categoriaId ?? null,
  );
  const contaSelecionada = contas.find(conta => conta.id === contaId) ?? null;
  const contaOrigem = contas.find(conta => conta.id === origemId) ?? null;
  const contaDestino = contas.find(conta => conta.id === destinoId) ?? null;
  const moedaEfetiva = normalizarMoeda(
    (modoTransferencia ? contaOrigem?.moeda : contaSelecionada?.moeda)
      ?? contas[0]?.moeda ?? 'BRL');
  const pago = pagoEm !== null;
  /** Envio em voo, bloqueio da tela ou espera do 429: nenhum campo aceita edição (D41). */
  const camposBloqueados = bloqueado || salvando || esperaSegundos !== null;
  const aviso = !modoTransferencia && contaSelecionada
    ? avisoSaldoInicial(contaSelecionada.dataSaldoInicial, data) : null;
  const avisoMoeda = modoTransferencia
    ? avisoMoedasDiferentes(contaOrigem, contaDestino) : null;
  const rotuloNatureza = modo === 'DESPESA' ? 'despesa' : 'receita';
  const rotuloRegistro = modoTransferencia ? 'da transferência' : modoAjuste ? 'do ajuste'
    : 'do lançamento';

  function validarCampos(): Record<string, string> {
    const erros: Record<string, string> = {};
    if (!descricao.trim()) {
      erros.descricao = modoTransferencia
        ? 'Informe a descrição da transferência.' : 'Informe a descrição do lançamento.';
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
    if (data === null) {
      erros.data = modoTransferencia
        ? 'Informe a data da transferência.' : modoAjuste
          ? 'Informe a data do ajuste.' : 'Informe a data do lançamento.';
    } else if (!dataApiValida(data)) erros.data = 'Data inválida.';
    if (!pagoEmValido(pagoEm)) erros.pagoEm = 'Data de pagamento inválida.';
    if (modoAjuste && !direcaoAjusteValida(direcao)) {
      erros.direcao = 'Escolha a direção do ajuste.';
    }

    if (modoTransferencia) {
      if (origemId === null) erros.contaOrigemId = 'Escolha a conta de origem.';
      else if (!contasDaTransferencia.some(conta => conta.id === origemId)) {
        erros.contaOrigemId = 'Escolha uma conta disponível.';
      }
      if (destinoId === null) erros.contaDestinoId = 'Escolha a conta de destino.';
      else if (origemId !== null && destinoId === origemId) {
        erros.contaDestinoId = 'Escolha contas diferentes.';
      } else if (!contasDestinoDisponiveis.some(conta => conta.id === destinoId)) {
        erros.contaDestinoId = 'Escolha uma conta disponível.';
      }
      return erros;
    }

    if (contaId === null) {
      erros.contaId = modoAjuste ? 'Escolha a conta do ajuste.' : 'Escolha a conta do lançamento.';
    } else if (!contasDisponiveis.some(conta => conta.id === contaId)) {
      erros.contaId = 'Escolha uma conta disponível.';
    }
    if (!modoAjuste) {
      if (categoriaId === null) erros.categoriaId = 'Escolha a categoria do lançamento.';
      else if (!categoriasDisponiveis.some(categoria => categoria.id === categoriaId)) {
        erros.categoriaId = `Escolha uma categoria de ${rotuloNatureza}.`;
      }
    }
    if (!observacaoLancamentoValida(observacao)) {
      erros.observacao = `A observação deve ter até ${OBSERVACAO_MAXIMA} caracteres e não pode `
        + "ter caracteres invisíveis, de controle, '<' ou '>'.";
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

  function limparErrosDoServidor() {
    setMensagem(null);
    onEditar();
  }

  function escolherModo(novo: ModoFormulario) {
    setModo(novo);
    if (novo === 'TRANSFERENCIA') {
      // Contas padrão da criação: a primeira ativa e a primeira diferente dela (D137).
      const proximaOrigem = origemId ?? contasDaTransferencia[0]?.id ?? null;
      setOrigemId(proximaOrigem);
      setDestinoId(destinoId
        ?? contasDaTransferencia.find(conta => conta.id !== proximaOrigem)?.id ?? null);
    } else if (novo !== 'AJUSTE') {
      // RN-070/RN-071: a categoria de outra natureza é limpa; a arquivada do próprio lançamento em
      // edição continua válida enquanto for da natureza escolhida (RF-09). O ajuste não tem categoria.
      const disponiveis = categoriasParaLancamento(
        categorias, novo, lancamento?.categoriaId ?? null);
      if (categoriaId !== null && !disponiveis.some(categoria => categoria.id === categoriaId)) {
        setCategoriaId(null);
      }
    }
    limparErrosDoServidor();
  }

  function alternarPago(novo: boolean) {
    // Ligado: hoje; na edição de um registro já pago, a data lida é preservada até desmarcar.
    setPagoEm(novo ? (pagoEm ?? dataHojeApi()) : null);
    limparErrosDoServidor();
  }

  function enviar() {
    if (salvando || bloqueado || esperaSegundos !== null) return;
    setTocados(modoTransferencia
      ? {
        descricao: true, valorCentavos: true, data: true, pagoEm: true,
        contaOrigemId: true, contaDestinoId: true,
      }
      : modoAjuste
        ? {
          direcao: true, descricao: true, valorCentavos: true, data: true, contaId: true,
          pagoEm: true, observacao: true,
        }
        : {
          descricao: true, valorCentavos: true, data: true, contaId: true,
          categoriaId: true, pagoEm: true, observacao: true,
        });
    setMensagem(null);
    if (Object.keys(locais).length > 0) {
      setMensagem('Confira os campos destacados.');
      return;
    }
    if (valor === null || data === null) return;

    if (modoTransferencia) {
      if (origemId === null || destinoId === null) return;
      onSalvarTransferencia({
        contaOrigemId: origemId,
        contaDestinoId: destinoId,
        valorCentavos: valor,
        data,
        pagoEm,
        descricao: descricao.trim(),
      });
      return;
    }

    if (contaId === null) return;

    if (modoAjuste) {
      onSalvarAjuste({
        direcao,
        descricao: descricao.trim(),
        valorCentavos: valor,
        data,
        pagoEm,
        contaId,
        observacao: observacao.trim() ? observacao.trim() : null,
      });
      return;
    }

    if (categoriaId === null) return;
    onSalvar({
      tipo: modo,
      descricao: descricao.trim(),
      valorCentavos: valor,
      data,
      pagoEm,
      contaId,
      categoriaId,
      observacao: observacao.trim() ? observacao.trim() : null,
    });
  }

  return <PremiumCard style={{ gap: tokens.space.md }}>
    <Label size="subtitle" weight="bold">
      {transferencia ? 'Editar transferência' : modoTransferencia ? 'Nova transferência'
        : modoAjuste ? (lancamento ? 'Editar ajuste' : 'Novo ajuste')
          : lancamento ? 'Editar lançamento' : 'Novo lançamento'}
    </Label>
    <Label muted size="caption">
      {transferencia || modoTransferencia
        ? 'A transferência move o valor entre duas contas e não entra nas receitas nem nas despesas do mês.'
        : modoAjuste
          ? 'O ajuste corrige o saldo da conta para cima (entrada) ou para baixo (saída). '
            + 'Ele não tem categoria e não entra nas receitas nem nas despesas.'
          : lancamento
            ? 'A edição substitui os dados atuais do lançamento.'
            : 'Registre uma despesa ou receita; o sinal vem do tipo e o saldo é calculado pelo servidor.'}
    </Label>
    <ErrorState message={erroGeral} />
    {esperaSegundos !== null ? <Label muted size="caption">
      Aguarde {esperaSegundos} segundos antes de tentar novamente.
    </Label> : null}

    <View accessibilityRole="radiogroup" accessibilityLabel="Tipo do lançamento" style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Tipo</Label>
      <Row>
        {tipos.map(valorTipo => <Opcao key={valorTipo}
          rotulo={ROTULOS_TIPO_LANCAMENTO[valorTipo]}
          acessibilidade={`Tipo ${ROTULOS_TIPO_LANCAMENTO[valorTipo]}`} selecionado={modo === valorTipo}
          desabilitado={camposBloqueados || tiposTravados}
          onPress={() => escolherModo(valorTipo)} />)}
      </Row>
      <ErroDoCampo texto={erroDoCampo('tipo')} />
    </View>

    {modoAjuste ? <View accessibilityRole="radiogroup" accessibilityLabel="Direção do ajuste"
      style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Direção</Label>
      <Row>
        {DIRECOES_AJUSTE.map(valorDirecao => <Opcao key={valorDirecao}
          rotulo={valorDirecao === 'POSITIVO' ? 'Entrada (soma ao saldo)' : 'Saída (subtrai do saldo)'}
          acessibilidade={`Direção ${rotuloDaDirecaoAjuste(valorDirecao)}`}
          selecionado={direcao === valorDirecao} desabilitado={camposBloqueados}
          onPress={() => { setDirecao(valorDirecao); limparErrosDoServidor(); }} />)}
      </Row>
      <Label muted size="micro">
        A magnitude é sempre positiva; a direção define o sinal no saldo.
      </Label>
      <ErroDoCampo texto={erroDoCampo('direcao')} />
    </View> : null}

    <View style={{ gap: 6 }}>
      <Input label="Descrição" value={descricao}
        onChangeText={texto => { setDescricao(texto); limparErrosDoServidor(); }}
        onBlur={() => tocar('descricao')} maxLength={DESCRICAO_MAXIMA} autoCapitalize="sentences"
        editable={!camposBloqueados}
        invalid={!!erroDoCampo('descricao')}
        placeholder={modoTransferencia ? 'Transferência para poupança'
          : modoAjuste ? 'Correção do saldo inicial' : 'Almoço, salário…'} />
      <ErroDoCampo texto={erroDoCampo('descricao')} />
    </View>

    <View style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Valor</Label>
      <CampoDinheiro value={valor}
        onChange={novo => { setValor(novo); limparErrosDoServidor(); }}
        label={`Valor ${rotuloRegistro}`} moeda={moedaEfetiva}
        erro={erroDoCampo('valorCentavos')} invalido={!!erroDoCampo('valorCentavos')}
        desabilitado={camposBloqueados}
        onBlur={() => tocar('valorCentavos')}
        accessibilityHint={modoTransferencia
          ? 'Digite o valor em reais; a transferência não tem sinal e não soma receitas ou despesas.'
          : modoAjuste
            ? 'Digite o valor em reais; a direção escolhida define o sinal no saldo.'
            : 'Digite o valor em reais; o sinal vem do tipo escolhido.'} />
    </View>

    <View style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Data</Label>
      <CampoData value={data}
        onChange={novo => { setData(novo); limparErrosDoServidor(); }}
        label={`Data ${rotuloRegistro}`}
        erro={erroDoCampo('data')} invalido={!!erroDoCampo('data')}
        desabilitado={camposBloqueados}
        onBlur={() => tocar('data')} />
      {aviso ? <Text accessibilityLiveRegion="polite"
        style={{ color: colors.warning, fontSize: tokens.font.caption }}>{aviso}</Text> : null}
    </View>

    {modoTransferencia ? <>
      <View accessibilityRole="radiogroup" accessibilityLabel="Conta de origem" style={{ gap: 6 }}>
        <Label size="caption" weight="semibold" muted>Conta de origem</Label>
        <Row>
          {contasDaTransferencia.map(conta => <Opcao key={conta.id}
            rotulo={`${conta.nome}${conta.arquivada ? ' (arquivada)' : ''}`}
            acessibilidade={`Origem ${conta.nome}${conta.arquivada ? ' (arquivada)' : ''}`}
            selecionado={origemId === conta.id} desabilitado={camposBloqueados}
            onPress={() => { setOrigemId(conta.id); limparErrosDoServidor(); }} />)}
        </Row>
        {contasDaTransferencia.length < 2 ? <Label muted size="micro">
          Você precisa de ao menos duas contas ativas para transferir. Em Planejar › Contas, crie ou
          desarquive uma conta.
        </Label> : null}
        <ErroDoCampo texto={erroDoCampo('contaOrigemId')} />
      </View>

      <View accessibilityRole="radiogroup" accessibilityLabel="Conta de destino" style={{ gap: 6 }}>
        <Label size="caption" weight="semibold" muted>Conta de destino</Label>
        <Row>
          {contasDestinoDisponiveis.map(conta => <Opcao key={conta.id}
            rotulo={`${conta.nome}${conta.arquivada ? ' (arquivada)' : ''}`}
            acessibilidade={`Destino ${conta.nome}${conta.arquivada ? ' (arquivada)' : ''}`}
            selecionado={destinoId === conta.id} desabilitado={camposBloqueados}
            onPress={() => { setDestinoId(conta.id); limparErrosDoServidor(); }} />)}
        </Row>
        <ErroDoCampo texto={erroDoCampo('contaDestinoId')} />
        {avisoMoeda ? <Text accessibilityLiveRegion="polite"
          style={{ color: colors.warning, fontSize: tokens.font.caption }}>{avisoMoeda}</Text> : null}
      </View>
    </> : <>
      <View accessibilityRole="radiogroup"
        accessibilityLabel={modoAjuste ? 'Conta do ajuste' : 'Conta do lançamento'} style={{ gap: 6 }}>
        <Label size="caption" weight="semibold" muted>Conta</Label>
        <Row>
          {contasDisponiveis.map(conta => <Opcao key={conta.id}
            rotulo={`${conta.nome}${conta.arquivada ? ' (arquivada)' : ''}`}
            acessibilidade={`Conta ${conta.nome}${conta.arquivada ? ' (arquivada)' : ''}`}
            selecionado={contaId === conta.id} desabilitado={camposBloqueados}
            onPress={() => { setContaId(conta.id); limparErrosDoServidor(); }} />)}
        </Row>
        {contasDisponiveis.length === 0 ? <Label muted size="micro">
          Nenhuma conta ativa. Crie ou desarquive uma conta em Planejar › Contas.
        </Label> : null}
        <ErroDoCampo texto={erroDoCampo('contaId')} />
      </View>

      {!modoAjuste ? <View accessibilityRole="radiogroup"
        accessibilityLabel="Categoria do lançamento" style={{ gap: 6 }}>
        <Label size="caption" weight="semibold" muted>Categoria</Label>
        <Row>
          {categoriasDisponiveis.map(categoria => {
            const caminho = caminhoCategoria(categorias, categoria.id) ?? categoria.nome;
            return <Opcao key={categoria.id}
              rotulo={`${caminho}${categoria.arquivada ? ' (arquivada)' : ''}`}
              acessibilidade={`Categoria ${caminho}${categoria.arquivada ? ' (arquivada)' : ''}`}
              selecionado={categoriaId === categoria.id} desabilitado={camposBloqueados}
              onPress={() => { setCategoriaId(categoria.id); limparErrosDoServidor(); }} />;
          })}
        </Row>
        {categoriasDisponiveis.length === 0 ? <Label muted size="micro">
          Nenhuma categoria de {rotuloNatureza} ativa. Crie uma em Planejar › Categorias.
        </Label> : null}
        <ErroDoCampo texto={erroDoCampo('categoriaId')} />
      </View> : <Label muted size="micro">
        O ajuste não tem categoria: ele corrige o saldo e não entra nos relatórios por categoria.
      </Label>}

      <View style={{ gap: 6 }}>
        <Input label="Observação (opcional)" value={observacao}
          onChangeText={texto => { setObservacao(texto); limparErrosDoServidor(); }}
          onBlur={() => tocar('observacao')} maxLength={OBSERVACAO_MAXIMA} multiline
          editable={!camposBloqueados}
          invalid={!!erroDoCampo('observacao')} placeholder="Um detalhe para lembrar depois" />
        <ErroDoCampo texto={erroDoCampo('observacao')} />
      </View>
    </>}

    <ToggleRow label="Já foi pago"
      description={pago
        ? 'O registro fica pago na data de pagamento abaixo.'
        : 'Sem data de pagamento, o registro fica pendente.'}
      value={pago} onChange={alternarPago} disabled={camposBloqueados} />
    {pagoEm ? <View testID="lancamento-pago-em">
      <Label muted size="caption">Pago em {formatarDataApi(pagoEm) ?? pagoEm}</Label>
    </View> : null}
    <ErroDoCampo texto={erroDoCampo('pagoEm')} />

    {mensagem ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={{ color: colors.danger, fontSize: tokens.font.caption }}>{mensagem}</Text> : null}
    <Button title={transferencia ? 'Salvar transferência' : modoTransferencia ? 'Transferir'
      : modoAjuste ? (lancamento ? 'Salvar alterações' : 'Criar ajuste')
        : lancamento ? 'Salvar alterações' : 'Criar lançamento'} icon="check"
      loading={salvando} disabled={bloqueado || esperaSegundos !== null} onPress={enviar} />
    <Button title="Cancelar" variant="secondary" disabled={salvando} onPress={onCancelar} />
  </PremiumCard>;
}
