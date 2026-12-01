import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import {
  Button, ErrorState, Input, Label, PremiumCard, Row, ToggleRow,
} from '../../components/ui';
import { dataApiValida, dataHojeApi } from '../../domain/financas/data';
import { corContaValida, iconeContaValido, nomeContaValido } from '../../domain/financas/contas';
import { formatarCentavos, normalizarMoeda } from '../../domain/financas/dinheiro';
import {
  ContaFinanceira, ContaFinanceiraCriacao, ROTULOS_TIPO, TIPOS_CONTA, TipoConta,
} from '../../types/financas';
import { categoryColors, tokens, useTheme } from '../../theme/ThemeProvider';
import { CampoData } from './CampoData';
import { CampoDinheiro } from './CampoDinheiro';

interface ContaFormularioProps {
  /** Conta em edição; `null` cria uma nova. */
  conta: ContaFinanceira | null;
  /** Moeda da conta/primeira conta/BRL — só exibição (o servidor define a moeda do espaço). */
  moeda: string;
  salvando: boolean;
  bloqueado: boolean;
  /** Segundos do `Retry-After` de um 429; bloqueia novo envio enquanto durar. */
  esperaSegundos: number | null;
  /** Mensagem do Problem Details da última escrita. */
  erroGeral: string | null;
  /** `errors[]` por campo do 400/422 do servidor. */
  errosCampo: Record<string, string>;
  onSalvar: (dados: ContaFinanceiraCriacao) => void;
  onCancelar: () => void;
  /** Chamado quando o usuário edita algo: limpa a mensagem/erros do servidor. */
  onEditar: () => void;
}

/** Ícones oferecidos pela tela; a API aceita qualquer slug e o atual de uma conta é preservado (D34). */
const ICONES: { valor: string; rotulo: string }[] = [
  { valor: 'bank', rotulo: 'Banco' },
  { valor: 'wallet', rotulo: 'Carteira' },
  { valor: 'piggy-bank', rotulo: 'Poupança' },
  { valor: 'chart', rotulo: 'Investimento' },
  { valor: 'cash', rotulo: 'Dinheiro' },
  { valor: 'card', rotulo: 'Cartão' },
];

/** Botão de opção (tipo/ícone) com alvo de toque de 44 px e estado de seleção acessível. */
function Opcao({ rotulo, acessibilidade, selecionado, onPress }: {
  rotulo: string; acessibilidade?: string; selecionado: boolean; onPress: () => void;
}) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="radio" accessibilityLabel={acessibilidade ?? rotulo}
    accessibilityState={{ selected: selecionado }} onPress={onPress}
    style={({ pressed }) => [{ minHeight: 44, paddingHorizontal: 14, paddingVertical: 8,
      borderRadius: tokens.radius.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
      borderColor: selecionado ? colors.primary : colors.border,
      backgroundColor: selecionado ? colors.primarySoft : colors.surface,
      opacity: pressed ? 0.8 : 1 }]}>
    <Text style={{ color: selecionado ? colors.primary : colors.text, fontSize: tokens.font.caption,
      fontWeight: selecionado ? tokens.weight.bold : tokens.weight.medium }}>{rotulo}</Text>
  </Pressable>;
}

/** Amostra de cor: 46×46 com estado selecionado por borda e rótulo acessível. */
function CorOpcao({ valor, rotulo, selecionado, onPress }: {
  valor: string | null; rotulo: string; selecionado: boolean; onPress: () => void;
}) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="radio" accessibilityLabel={rotulo}
    accessibilityState={{ selected: selecionado }} onPress={onPress}
    style={({ pressed }) => [{ width: 46, height: 46, borderRadius: 15, alignItems: 'center',
      justifyContent: 'center', borderWidth: selecionado ? 2 : 1,
      borderColor: selecionado ? colors.text : colors.border, opacity: pressed ? 0.8 : 1 }]}>
    {valor ? <View style={{ width: 28, height: 28, borderRadius: 10, backgroundColor: valor }} />
      : <Feather name="slash" size={16} color={colors.muted} />}
  </Pressable>;
}

function textoDoSaldo(magnitude: number | null, negativo: boolean, moeda: string): string | null {
  if (magnitude === null || !Number.isSafeInteger(magnitude)) return null;
  const assinado = negativo && magnitude > 0 ? -magnitude : magnitude;
  try {
    return formatarCentavos(assinado, moeda);
  } catch {
    return null;
  }
}

/**
 * Formulário de criação/edição de conta (F1-T01, contrato §8.2).
 *
 * O `CampoDinheiro` coleta a **magnitude** em centavos e o sinal é um controle explícito (D31): o saldo
 * inicial pode ser negativo (RN-010) e nenhum cálculo é feito aqui além da aplicação do sinal. A
 * validação local espelha a borda (RC-03/RC-04); a autoridade continua sendo o servidor, cujos
 * `errors[]` chegam por `errosCampo`.
 */
export function ContaFormulario({
  conta, moeda, salvando, bloqueado, esperaSegundos, erroGeral, errosCampo,
  onSalvar, onCancelar, onEditar,
}: ContaFormularioProps) {
  const { colors } = useTheme();
  const moedaEfetiva = normalizarMoeda(moeda);

  const [nome, setNome] = useState(conta?.nome ?? '');
  const [tipo, setTipo] = useState<TipoConta>(conta?.tipo ?? 'CORRENTE');
  const [magnitude, setMagnitude] = useState<number | null>(
    conta ? Math.abs(conta.saldoInicialCentavos) : null);
  const [negativo, setNegativo] = useState(conta ? conta.saldoInicialCentavos < 0 : false);
  const [data, setData] = useState<string | null>(conta?.dataSaldoInicial ?? dataHojeApi());
  const [cor, setCor] = useState<string | null>(
    conta && corContaValida(conta.cor) ? conta.cor : null);
  const [icone, setIcone] = useState<string | null>(
    conta && iconeContaValido(conta.icone) ? conta.icone || null : null);
  const [tocados, setTocados] = useState<Record<string, boolean>>({});
  const [mensagem, setMensagem] = useState<string | null>(null);

  const cores = conta?.cor && corContaValida(conta.cor) && !categoryColors.includes(conta.cor)
    ? [...categoryColors, conta.cor] : categoryColors;
  const icones = icone && !ICONES.some(opcao => opcao.valor === icone)
    ? [...ICONES, { valor: icone, rotulo: `Atual (${icone})` }] : ICONES;

  function validarCampos(): Record<string, string> {
    const erros: Record<string, string> = {};
    if (!nome.trim()) erros.nome = 'Informe o nome da conta.';
    else if (nome.trim().length > 80) erros.nome = 'O nome deve ter até 80 caracteres.';
    else if (!nomeContaValido(nome)) {
      erros.nome = "Use ao menos uma letra ou número e não use caracteres invisíveis, de controle, '<' ou '>'.";
    }
    if (magnitude === null) erros.saldoInicialCentavos = 'Informe o saldo inicial.';
    else if (!Number.isInteger(magnitude)) {
      erros.saldoInicialCentavos = 'Informe o valor em centavos inteiros.';
    } else if (!Number.isSafeInteger(magnitude)) {
      erros.saldoInicialCentavos =
        'Saldo acima do limite suportado pelo app. Informe um valor menor para continuar.';
    }
    if (data === null) erros.dataSaldoInicial = 'Informe a data do saldo inicial.';
    else if (!dataApiValida(data)) erros.dataSaldoInicial = 'Data inválida.';
    if (!corContaValida(cor)) erros.cor = 'Escolha uma cor válida.';
    if (!iconeContaValido(icone)) erros.icone = 'Escolha um ícone válido.';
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

  const previa = textoDoSaldo(magnitude, negativo, moedaEfetiva);

  function enviar() {
    if (salvando || bloqueado || esperaSegundos !== null) return;
    setTocados({ nome: true, saldoInicialCentavos: true, dataSaldoInicial: true, cor: true, icone: true });
    setMensagem(null);
    if (Object.keys(locais).length > 0) {
      setMensagem('Confira os campos destacados.');
      return;
    }
    if (magnitude === null || data === null) return;
    // O campo de valor coleta a magnitude; o sinal vem do controle explícito (D31).
    const saldo = negativo && magnitude > 0 ? -magnitude : magnitude;
    onSalvar({
      nome: nome.trim(),
      tipo,
      saldoInicialCentavos: saldo,
      dataSaldoInicial: data,
      cor,
      icone: icone || null,
    });
  }

  return <PremiumCard style={{ gap: tokens.space.md }}>
    <Label size="subtitle" weight="bold">{conta ? 'Editar conta' : 'Nova conta'}</Label>
    <Label muted size="caption">
      {conta ? 'A edição substitui os dados atuais da conta.' : 'O saldo inicial pode ser negativo (ex.: cheque especial).'}
    </Label>
    <ErrorState message={erroGeral} />
    {esperaSegundos !== null ? <Label muted size="caption">
      Aguarde {esperaSegundos} segundos antes de tentar novamente.
    </Label> : null}

    <View style={{ gap: 6 }}>
      <Input label="Nome da conta" value={nome}
        onChangeText={texto => { setNome(texto); limparErrosDoServidor(); }}
        onBlur={() => tocar('nome')} maxLength={80} autoCapitalize="sentences"
        invalid={!!erroDoCampo('nome')} placeholder="Conta corrente, carteira…" />
      {erroDoCampo('nome') ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
        style={{ color: colors.danger, fontSize: tokens.font.caption }}>{erroDoCampo('nome')}</Text> : null}
    </View>

    <View accessibilityRole="radiogroup" accessibilityLabel="Tipo da conta" style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Tipo da conta</Label>
      <Row>
        {TIPOS_CONTA.map(valor => <Opcao key={valor} rotulo={ROTULOS_TIPO[valor]}
          acessibilidade={`Tipo ${ROTULOS_TIPO[valor]}`} selecionado={tipo === valor}
          onPress={() => { setTipo(valor); limparErrosDoServidor(); }} />)}
      </Row>
      {erroDoCampo('tipo') ? <Text accessibilityRole="alert" style={{ color: colors.danger,
        fontSize: tokens.font.caption }}>{erroDoCampo('tipo')}</Text> : null}
    </View>

    <View style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Saldo inicial</Label>
      <CampoDinheiro value={magnitude}
        onChange={valor => { setMagnitude(valor); limparErrosDoServidor(); }}
        label="Saldo inicial" moeda={moedaEfetiva}
        erro={erroDoCampo('saldoInicialCentavos')} invalido={!!erroDoCampo('saldoInicialCentavos')}
        onBlur={() => tocar('saldoInicialCentavos')}
        accessibilityHint="Digite o valor sem sinal; o sinal é escolhido abaixo." />
      <ToggleRow label="Saldo inicial negativo"
        description="Marque para contas com saldo devedor (ex.: cheque especial)."
        value={negativo} onChange={valor => { setNegativo(valor); limparErrosDoServidor(); }} />
      {previa ? <Label muted size="caption">Saldo informado: {previa}</Label> : null}
    </View>

    <View style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Data do saldo inicial</Label>
      <CampoData value={data}
        onChange={valor => { setData(valor); limparErrosDoServidor(); }}
        label="Data do saldo inicial"
        erro={erroDoCampo('dataSaldoInicial')} invalido={!!erroDoCampo('dataSaldoInicial')}
        onBlur={() => tocar('dataSaldoInicial')} />
    </View>

    <View accessibilityRole="radiogroup" accessibilityLabel="Cor da conta" style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Cor (opcional)</Label>
      <Row>
        <CorOpcao valor={null} rotulo="Sem cor" selecionado={cor === null}
          onPress={() => { setCor(null); limparErrosDoServidor(); }} />
        {cores.map(valor => <CorOpcao key={valor} valor={valor} rotulo={`Cor ${valor}`}
          selecionado={cor === valor} onPress={() => { setCor(valor); limparErrosDoServidor(); }} />)}
      </Row>
      {erroDoCampo('cor') ? <Text accessibilityRole="alert" style={{ color: colors.danger,
        fontSize: tokens.font.caption }}>{erroDoCampo('cor')}</Text> : null}
    </View>

    <View accessibilityRole="radiogroup" accessibilityLabel="Ícone da conta" style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Ícone (opcional)</Label>
      <Row>
        <Opcao rotulo="Sem ícone" acessibilidade="Ícone Sem ícone" selecionado={icone === null}
          onPress={() => { setIcone(null); limparErrosDoServidor(); }} />
        {icones.map(opcao => <Opcao key={opcao.valor} rotulo={opcao.rotulo}
          acessibilidade={`Ícone ${opcao.rotulo}`} selecionado={icone === opcao.valor}
          onPress={() => { setIcone(opcao.valor); limparErrosDoServidor(); }} />)}
      </Row>
      {erroDoCampo('icone') ? <Text accessibilityRole="alert" style={{ color: colors.danger,
        fontSize: tokens.font.caption }}>{erroDoCampo('icone')}</Text> : null}
    </View>

    {mensagem ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={{ color: colors.danger, fontSize: tokens.font.caption }}>{mensagem}</Text> : null}
    <Button title={conta ? 'Salvar alterações' : 'Criar conta'} icon="check" loading={salvando}
      disabled={bloqueado || esperaSegundos !== null} onPress={enviar} />
    <Button title="Cancelar" variant="secondary" disabled={salvando} onPress={onCancelar} />
  </PremiumCard>;
}
