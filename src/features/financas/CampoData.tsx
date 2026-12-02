import React, { useEffect, useRef, useState } from 'react';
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
  /**
   * Notifica o pai quando o texto atual está **incompleto ou inválido** (ex.: `15/11` sem ano), inclusive antes do
   * `blur`. Prop aditiva: telas que não passam o callback mantêm o comportamento anterior. O filtro usa isso para
   * bloquear o "Aplicar" sem transformar uma data parcial em "sem período".
   */
  onValidade?: (invalida: boolean) => void;
  testID?: string;
}

/** Exibição/erro derivados do valor do formulário. `null` = vazio; `AAAA-MM-DD` válida = data; resto = inválido. */
function exibirValor(value: string | null): { texto: string; erro: string | null } {
  if (value === null) return { texto: '', erro: null };
  if (dataApiValida(value)) return { texto: formatarDataApi(value) ?? '', erro: null };
  return { texto: '', erro: 'Data inválida.' };
}

/**
 * Campo de data de negócio (`DATE`, sem fuso).
 *
 * O valor do formulário é a string da API `AAAA-MM-DD` (ou `null`); a exibição é `dd/mm/aaaa`, montada por
 * parsing manual — nunca `new Date("AAAA-MM-DD")`, que deslocaria um dia em fuso negativo.
 */
export function CampoData({
  value, onChange, label = 'Data', erro = null, invalido = false,
  desabilitado = false, accessibilityHint, onBlur, onValidade, testID,
}: CampoDataProps) {
  const { colors } = useTheme();
  const inicial = exibirValor(value);
  const [texto, setTexto] = useState<string>(inicial.texto);
  const [erroInterno, setErroInterno] = useState<string | null>(inicial.erro);
  // Último valor emitido pelo próprio campo: o efeito de sincronização só age em mudança externa de `value`.
  const valorEmitido = useRef<string | null>(value);

  useEffect(() => {
    if (Object.is(value, valorEmitido.current)) return;
    valorEmitido.current = value;
    const { texto: proximo, erro: proximoErro } = exibirValor(value);
    setTexto(proximo);
    setErroInterno(proximoErro);
  }, [value]);

  useEffect(() => {
    // Texto vazio não é inválido (campo opcional); qualquer texto que não fecha uma data completa é.
    onValidade?.(texto !== '' && lerDataApi(texto) === null);
  }, [texto, onValidade]);

  const mensagemErro = erro || erroInterno;
  const mostrarErro = !!mensagemErro;
  const campoInvalido = invalido || mostrarErro;

  function emitir(valor: string | null) {
    valorEmitido.current = valor;
    onChange(valor);
  }

  function aoDigitar(proximo: string) {
    // Entrada com mais de 8 dígitos é rejeitada (sem truncar em silêncio).
    if (proximo.replace(/\D/g, '').length > 8) {
      setTexto(texto);
      setErroInterno('Data inválida.');
      return;
    }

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
      if (digitos.length !== 8) emitir(null);
      else emitir(lerDataApi(mascarado));
      return;
    }

    // Colagem: aceita `AAAA-MM-DD`, `dd/mm/aaaa` e `d/m/aaaa`; inválida não altera o valor.
    const colado = proximo.trim();
    const api = dataApiValida(colado) ? colado : lerDataApi(colado);
    if (!api) { setTexto(texto); return; }
    setErroInterno(null);
    setTexto(formatarDataApi(api) ?? '');
    emitir(api);
  }

  function validar() {
    const digitos = texto.replace(/\D/g, '');
    if (!digitos) {
      setErroInterno(null);
      setTexto('');
      emitir(null);
      return;
    }
    const api = lerDataApi(texto);
    if (api) {
      setErroInterno(null);
      setTexto(formatarDataApi(api) ?? '');
      emitir(api);
    } else {
      setErroInterno('Data inválida.');
      emitir(null);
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
          keyboardType="decimal-pad"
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
