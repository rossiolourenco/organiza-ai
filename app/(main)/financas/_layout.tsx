import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { Loading, Screen } from '../../../src/components/ui';
import { useModulo } from '../../../src/state/ModuloProvider';
import { useTheme } from '../../../src/theme/ThemeProvider';

export const unstable_settings = { initialRouteName: 'resumo' };

type FinTab = {
  name: string; title: string;
  icon: React.ComponentProps<typeof Feather>['name']; accessibilityLabel?: string;
};

export default function FinancasLayout() {
  const { colors, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const { financasHabilitado, carregado } = useModulo();

  // Guard (RC-04): flag desligada ou falha fechada volta para Tarefas, sem revelar o módulo.
  if (!carregado) return <Screen title="Preparando seu espaço"><Loading /></Screen>;
  if (!financasHabilitado) return <Redirect href="/home" />;

  const screens: FinTab[] = [
    { name: 'resumo', title: 'Resumo', icon: 'pie-chart' },
    { name: 'lancamentos', title: 'Lançamentos', icon: 'list' },
    { name: 'novoLancamento', title: '+', icon: 'plus', accessibilityLabel: 'Lançamento rápido — aba' },
    { name: 'planejar', title: 'Planejar', icon: 'calendar' },
    { name: 'perfil', title: 'Perfil', icon: 'user' },
  ];
  return <Tabs initialRouteName="resumo" screenOptions={{ headerShown: false,
    tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.muted,
    tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, borderTopWidth: 1,
      height: 64 + insets.bottom, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 8),
      ...(dark ? {} : { shadowColor: colors.shadow, shadowOpacity: 0.08, shadowRadius: 16,
        shadowOffset: { width: 0, height: -4 } }) },
    tabBarItemStyle: { paddingVertical: 2 },
    tabBarLabelStyle: { fontSize: 11, fontWeight: '600' } }}>
    {screens.map(screen => <Tabs.Screen key={screen.name} name={screen.name}
      options={{ title: screen.title,
        tabBarAccessibilityLabel: screen.accessibilityLabel ?? `${screen.title} — aba`,
        tabBarIcon: ({ color, focused }) => <Feather accessible={false} name={screen.icon} color={color}
          size={focused ? 23 : 21} /> }} />)}
    {/* Rota de Contas existe e é alcançada pelo Planejar, mas não entra na barra (ADR-0003: 5 abas fixas). */}
    <Tabs.Screen name="contas" options={{ href: null }} />
    {/* Categorias segue a mesma regra: rota oculta, sem sexta aba. */}
    <Tabs.Screen name="categorias" options={{ href: null }} />
  </Tabs>;
}
