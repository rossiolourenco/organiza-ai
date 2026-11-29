import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, TextInputSelectionChangeEvent, View } from 'react-native';
import { formatarCentavos, lerCentavos, normalizarMoeda } from '../../domain/financas/dinheiro';
import { tokens, useTheme } from '../../theme/ThemeProvider';

/** Limite de dígitos para o valor não sair do intervalo seguro de `number` (R$ 9.999.999.999.999,99). */
const MAX_DIGITOS = 15;

interface CampoDinheiroProps {
  /** Valor do formulário: inteiro de centavos ou `null` (vazio). */
  value: number | null;
  onChange: (value: number | null) => void;
  /** Nome acessível do campo (`accessibilityLabel`). */
  label?: string;
  /** Moeda ISO 4217 usada na exibição/leitura; acompanha o valor da API. Ausente/inválida cai em `BRL`. */
  moeda?: string | null;
  /** Mensagem de erro dirigida pelo formulário. */
  erro?: string | null;
  /** Estado inválido dirigido pelo formulário (ex.: `controle.invalid && controle.touched`). */
  invalido?: boolean;
  desabilitado?: boolean;
  accessibilityHint?: string;
  /** Chamado no `blur` e no `Enter`, para o formulário marcar o toque. */
  onBlur?: () => void;
  testID?: string;
}

function textoDoValor(value: number | null | undefined, moeda: string): string {
  if (typeof value === 'number' && Number.isInteger(value) && Number.isSafeInteger(value) && value >= 0) {
    try {
      return formatarCentavos(value, moeda);
    } catch {
      return '';
    }
  }
  return '';
}

function valorInvalido(value: number | null | undefined): boolean {
  // RC-03: o campo coleta valor >= 0; negativos são apenas exibição via `formatarCentavos`.
  return value !== null && value !== undefined
    && !(typeof value === 'number' && Number.isInteger(value) && Number.isSafeInteger(value) && value >= 0);
}

/** Reconstrói o texto inserido substituindo a seleção `[start, end)` em `prev`, para distinguir digitar de colar. */
function textoInserido(prev: string, sel: { start: number; end: number }, next: string): string {
  const antes = prev.slice(0, sel.start);
  const depois = prev.slice(sel.end);
  if (next.startsWith(antes) && next.endsWith(depois) && next.length >= antes.length + depois.length) {
    return next.slice(antes.length, next.length - depois.length);
  }
  return next;
}

/** Devolve o caractere inserido quando `next` é `prev` com exatamente um caractere a mais; caso contrário, `null`. */
function caractereInserido(prev: string, next: string): string | null {
  if (next.length !== prev.length + 1) return null;
  let i = 0;
  while (i < prev.length && prev[i] === next[i]) i += 1;
  if (next.slice(i + 1) !== prev.slice(i)) return null;
  return next[i];
}

/** `true` quando `next` é `prev` com exatamente um caractere removido (backspace/delete de 1 char). */
function removeUmCaractere(prev: string, next: string): boolean {
  if (next.length !== prev.length - 1) return false;
  let i = 0;
  while (i < next.length && prev[i] === next[i]) i += 1;
  return prev.slice(i + 1) === next.slice(i);
}

/**
 * Campo de valor monetário com máscara em centavos (digitação entra pela direita, como em um caixa).
 *
 * O valor do formulário é **inteiro de centavos** (`number`) ou `null` quando vazio, igual ao contrato JSON da API
 * (`valorCentavos + moeda`, ADR-0003). O cliente só coleta e exibe: nenhum arredondamento acontece aqui (ADR-0009).
 *
 * Digitar × colar (RN não tem `onPaste`): um dígito digitado — inclusive sobre seleção total/substituição — entra em
 * centavos; `lerCentavos` só é usado em colagem real (inserção de múltiplos caracteres/símbolo/separador). A
 * ambiguidade residual (colar um único dígito) é resolvida como digitação (centavos), documentada em D50.
 */
export function CampoDinheiro({
  value, onChange, label = 'Valor', moeda = 'BRL', erro = null, invalido = false,
  desabilitado = false, accessibilityHint, onBlur, testID,
}: CampoDinheiroProps) {
  const { colors } = useTheme();
  const moedaEfetiva = normalizarMoeda(moeda);
  const [texto, setTexto] = useState<string>(() => textoDoValor(value, moedaEfetiva));
  const [erroInterno, setErroInterno] = useState<string | null>(() => (valorInvalido(value) ? 'Valor inválido.' : null));
  const selecao = useRef({ start: 0, end: 0 });

  // writeValue: rederiva a exibição quando o valor/moeda mudam de fora (ex.: reset do formulário).
  useEffect(() => {
    setTexto(textoDoValor(value, moedaEfetiva));
    setErroInterno(valorInvalido(value) ? 'Valor inválido.' : null);
  }, [value, moedaEfetiva]);

  const mensagemErro = erro || erroInterno;
  const mostrarErro = !!mensagemErro;
  const campoInvalido = invalido || mostrarErro;

  function aplicar(novo: number | null) {
    const novoTexto = novo === null ? '' : textoDoValor(novo, moedaEfetiva);
    setTexto(novoTexto);
    setErroInterno(null);
    selecao.current = { start: novoTexto.length, end: novoTexto.length };
    onChange(novo);
  }

  function aoDigitar(proximo: string) {
    if (!proximo) { aplicar(null); return; }
    const prev = texto;
    const sel = {
      start: Math.max(0, Math.min(selecao.current.start, prev.length)),
      end: Math.max(0, Math.min(selecao.current.end, prev.length)),
    };
    const tinhaSelecao = sel.end > sel.start;

    // Classifica a mudança: um único dígito digitado (ou seleção substituída por 1 dígito) = digitação;
    // backspace/apagar = digitação; separador digitado = ignorado; o resto é colagem.
    let acao: 'digito' | 'separador' | 'apagar' | 'colar';
    if (tinhaSelecao) {
      const inserido = textoInserido(prev, sel, proximo);
      if (inserido.length === 0) acao = 'apagar';
      else if (inserido.length === 1 && /^\d$/.test(inserido)) acao = 'digito';
      else if (inserido.length === 1) acao = 'separador';
      else acao = 'colar';
    } else {
      const inserido = caractereInserido(prev, proximo);
      if (inserido !== null) acao = /^\d$/.test(inserido) ? 'digito' : 'separador';
      else if (removeUmCaractere(prev, proximo)) acao = 'apagar';
      else acao = 'colar';
    }

    if (acao === 'digito' || acao === 'apagar') {
      const digitos = proximo.replace(/\D/g, '');
      if (!digitos) { aplicar(null); return; }
      const semZeros = digitos.replace(/^0+(?=\d)/, '');
      if (semZeros.length > MAX_DIGITOS) { setTexto(prev); return; }
      const centavos = Number(semZeros);
      if (!Number.isSafeInteger(centavos)) { setTexto(prev); return; }
      aplicar(centavos);
      return;
    }

    if (acao === 'separador') {
      // Separador/símbolo digitado (ex.: vírgula/ponto do `decimal-pad`): ignora sem alterar o valor.
      setTexto(prev);
      selecao.current = { start: prev.length, end: prev.length };
      return;
    }

    // Colagem: interpreta o texto completo (símbolo/separador incluídos) como um valor.
    const centavos = lerCentavos(proximo, moedaEfetiva);
    if (centavos === null || String(centavos).length > MAX_DIGITOS) {
      setTexto(prev);
      selecao.current = { start: prev.length, end: prev.length };
      return;
    }
    aplicar(centavos);
  }

  function aoSelecionar(evento: TextInputSelectionChangeEvent) {
    const { start, end } = evento.nativeEvent.selection;
    selecao.current = { start, end };
  }

  function aoSair() {
    onBlur?.();
  }

  function aoConfirmar() {
    onBlur?.();
  }

  return (
    <View style={{ gap: 6 }}>
      <View style={[styles.input, {
        backgroundColor: colors.surfaceSecondary,
        borderColor: campoInvalido ? colors.danger : colors.border,
      }]}>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={accessibilityHint}
          accessibilityState={{ disabled: desabilitado }}
          value={texto}
          onChangeText={aoDigitar}
          onSelectionChange={aoSelecionar}
          onBlur={aoSair}
          onSubmitEditing={aoConfirmar}
          editable={!desabilitado}
          keyboardType="decimal-pad"
          placeholderTextColor={colors.muted}
          testID={testID}
          style={[styles.texto, { color: colors.text }]}
        />
      </View>
      {mostrarErro ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
          style={{ color: colors.danger, fontSize: tokens.font.caption }}>{mensagemErro}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: tokens.radius.sm,
    paddingHorizontal: 14,
  },
  texto: {
    flex: 1,
    fontSize: tokens.font.body,
    paddingVertical: 12,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
});
