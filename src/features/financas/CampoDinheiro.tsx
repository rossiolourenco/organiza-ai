import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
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
  if (typeof value === 'number' && Number.isInteger(value) && Number.isSafeInteger(value)) {
    try {
      return formatarCentavos(value, moeda);
    } catch {
      return '';
    }
  }
  return '';
}

function valorInvalido(value: number | null | undefined): boolean {
  return value !== null && value !== undefined
    && !(typeof value === 'number' && Number.isInteger(value) && Number.isSafeInteger(value));
}

/**
 * Campo de valor monetário com máscara em centavos (digitação entra pela direita, como em um caixa).
 *
 * O valor do formulário é **inteiro de centavos** (`number`) ou `null` quando vazio, igual ao contrato JSON da API
 * (`valorCentavos + moeda`, ADR-0003). O cliente só coleta e exibe: nenhum arredondamento acontece aqui (ADR-0009).
 */
export function CampoDinheiro({
  value, onChange, label = 'Valor', moeda = 'BRL', erro = null, invalido = false,
  desabilitado = false, accessibilityHint, onBlur, testID,
}: CampoDinheiroProps) {
  const { colors } = useTheme();
  const moedaEfetiva = normalizarMoeda(moeda);
  const [texto, setTexto] = useState<string>(() => textoDoValor(value, moedaEfetiva));
  const [erroInterno, setErroInterno] = useState<string | null>(() => (valorInvalido(value) ? 'Valor inválido.' : null));

  // writeValue: rederiva a exibição quando o valor/moeda mudam de fora (ex.: reset do formulário).
  useEffect(() => {
    setTexto(textoDoValor(value, moedaEfetiva));
    setErroInterno(valorInvalido(value) ? 'Valor inválido.' : null);
  }, [value, moedaEfetiva]);

  const mensagemErro = erro || erroInterno;
  const mostrarErro = !!mensagemErro;
  const campoInvalido = invalido || mostrarErro;

  function aplicar(novo: number | null) {
    setTexto(novo === null ? '' : textoDoValor(novo, moedaEfetiva));
    setErroInterno(null);
    onChange(novo);
  }

  function aoDigitar(proximo: string) {
    if (!proximo) { aplicar(null); return; }

    const digitado = proximo === `${texto}${proximo.slice(texto.length)}`
      && proximo.length === texto.length + 1
      && /\d/.test(proximo[proximo.length - 1]);
    const apagado = proximo === texto.slice(0, -1) && proximo.length === texto.length - 1;

    if (digitado || apagado) {
      const digitos = proximo.replace(/\D/g, '');
      if (!digitos) { aplicar(null); return; }
      const semZeros = digitos.replace(/^0+(?=\d)/, '');
      if (semZeros.length > MAX_DIGITOS) { setTexto(texto); return; }
      const centavos = Number(semZeros);
      if (!Number.isSafeInteger(centavos)) { setTexto(texto); return; }
      aplicar(centavos);
      return;
    }

    // Colagem: interpreta o texto como um valor (diferente de digitar, que entra em centavos).
    const centavos = lerCentavos(proximo, moedaEfetiva);
    if (centavos === null || String(centavos).length > MAX_DIGITOS) { setTexto(texto); return; }
    aplicar(centavos);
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
          onBlur={aoSair}
          onSubmitEditing={aoConfirmar}
          editable={!desabilitado}
          keyboardType="number-pad"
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
