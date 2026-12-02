import React from 'react';
import { Pressable, Text } from 'react-native';
import { tokens, useTheme } from '../../theme/ThemeProvider';

/**
 * Botão de opção (tipo/conta/categoria/natureza) com alvo de toque de 44 px e estado de seleção acessível.
 *
 * Extraído do `LancamentoFormulario` na F1-T09 para o lançamento rápido usar o mesmo controle, com os mesmos
 * rótulos/estados — sem duplicar comportamento nem mudar as telas existentes.
 */
export function OpcaoCampo({ rotulo, acessibilidade, selecionado, desabilitado = false, onPress }: {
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
