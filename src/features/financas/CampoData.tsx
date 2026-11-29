import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { dataApiValida, formatarDataApi, lerDataApi, mascararData } from '../../domain/financas/data';
import { tokens, useTheme } from '../../theme/ThemeProvider';

interface CampoDataProps {
  /** Valor do formulário: string da API `AAAA-MM-DD` ou `null`. */
  value: string | null;
  onChange: (value: string | null) => void;
  /** Nome acessível do campo (`accessibilityLabel`). */
  label?: string;
  /** Mensagem de erro dirigida pelo formulário. */
  erro?: string | null;
  /** Estado inválido dirigido pelo formulário. */
  invalido?: boolean;
  desabilitado?: boolean;
  accessibilityHint?: string;
  /** Chamado no `blur` e no `Enter`, para o formulário marcar o toque. */
  onBlur?: () => void;
  testID?: string;
}

/**
 * Campo de data de negócio (`DATE`, sem fuso).
 *
 * O valor do formulário é a string da API `AAAA-MM-DD` (ou `null`); a exibição é `dd/mm/aaaa`, montada por
 * parsing manual — nunca `new Date("AAAA-MM-DD")`, que deslocaria um dia em fuso negativo.
 */
export function CampoData({
  value, onChange, label = 'Data', erro = null, invalido = false,
  desabilitado = false, accessibilityHint, onBlur, testID,
}: CampoDataProps) {
  const { colors } = useTheme();
  const [texto, setTexto] = useState<string>(() => (
    typeof value === 'string' && dataApiValida(value) ? (formatarDataApi(value) ?? '') : ''
  ));
  const [erroInterno, setErroInterno] = useState<string | null>(null);

  // writeValue: exibe `AAAA-MM-DD` válida; valor fora do contrato é descartado em vez de exibido em formato ambíguo.
  useEffect(() => {
    setTexto(typeof value === 'string' && dataApiValida(value) ? (formatarDataApi(value) ?? '') : '');
    setErroInterno(null);
  }, [value]);

  const mensagemErro = erro || erroInterno;
  const mostrarErro = !!mensagemErro;
  const campoInvalido = invalido || mostrarErro;

  function aoDigitar(proximo: string) {
    const digitado = proximo === `${texto}${proximo.slice(texto.length)}`
      && proximo.length === texto.length + 1
      && /\d/.test(proximo[proximo.length - 1]);
    const apagado = proximo === texto.slice(0, -1) && proximo.length === texto.length - 1;
    // Dígitos puros (sem separador) são sempre digitação/máscara, mesmo que cheguem em lote (ex.: colar "31122026").
    const soDigitos = /^\d*$/.test(proximo.trim());

    if (digitado || apagado || soDigitos) {
      const mascarado = mascararData(proximo);
      setErroInterno(null);
      setTexto(mascarado);
      const digitos = mascarado.replace(/\D/g, '');
      if (digitos.length !== 8) onChange(null);
      else onChange(lerDataApi(mascarado));
      return;
    }

    // Colagem: aceita `AAAA-MM-DD`, `dd/mm/aaaa` e `d/m/aaaa`; inválida não altera o valor.
    const colado = proximo.trim();
    const api = dataApiValida(colado) ? colado : lerDataApi(colado);
    if (!api) { setTexto(texto); return; }
    setErroInterno(null);
    setTexto(formatarDataApi(api) ?? '');
    onChange(api);
  }

  function validar() {
    const digitos = texto.replace(/\D/g, '');
    if (!digitos) {
      setErroInterno(null);
      setTexto('');
      onChange(null);
      return;
    }
    const api = lerDataApi(texto);
    if (api) {
      setErroInterno(null);
      setTexto(formatarDataApi(api) ?? '');
      onChange(api);
    } else {
      setErroInterno('Data inválida.');
      onChange(null);
    }
  }

  function aoSair() { validar(); onBlur?.(); }

  function aoConfirmar() { validar(); onBlur?.(); }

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
          maxLength={10}
          placeholder="dd/mm/aaaa"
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
    fontVariant: ['tabular-nums'],
  },
});
