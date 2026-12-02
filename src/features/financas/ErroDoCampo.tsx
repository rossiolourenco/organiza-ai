import React from 'react';
import { Text } from 'react-native';
import { tokens, useTheme } from '../../theme/ThemeProvider';

/** Erro de campo anunciado (o `Input` compartilhado não tem `role="alert"` no texto). Compartilhado pelas telas
 * de lançamento (F1-T03/F1-T09). */
export function ErroDoCampo({ texto }: { texto: string | null }) {
  const { colors } = useTheme();
  if (!texto) return null;
  return <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
    style={{ color: colors.danger, fontSize: tokens.font.caption }}>{texto}</Text>;
}
