import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { Label, PremiumCard, Row, Screen } from '../../components/ui';
import { tokens, useTheme } from '../../theme/ThemeProvider';
import { ModuloSeletor } from './ModuloSeletor';

/**
 * Hub do Planejar (F1): a primeira tela real de Finanças foi Contas e agora Categorias entra pelo
 * mesmo lugar. A navegação usa as rotas ocultas `app/(main)/financas/{contas,categorias}.tsx`, sem
 * adicionar aba à barra (ADR-0003).
 */
export default function PlanejarScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  return <Screen title="Planejar" eyebrow="FINANÇAS" subtitle="Organize as bases do seu dinheiro."
    headerExtra={<ModuloSeletor />}>
    <PremiumCard onPress={() => router.push('/financas/contas')}
      accessibilityLabel="Contas financeiras — abrir">
      <Row style={{ flexWrap: 'nowrap', justifyContent: 'space-between' }}>
        <Row style={{ flexWrap: 'nowrap', flex: 1 }}>
          <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primarySoft,
            alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="credit-card" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Label size="subtitle" weight="bold">Contas</Label>
            <Label muted size="caption">Cadastre contas, saldos iniciais, arquive as antigas e edite com segurança.</Label>
          </View>
        </Row>
        <Feather name="chevron-right" size={20} color={colors.muted} />
      </Row>
    </PremiumCard>

    <PremiumCard onPress={() => router.push('/financas/categorias')}
      accessibilityLabel="Categorias financeiras — abrir">
      <Row style={{ flexWrap: 'nowrap', justifyContent: 'space-between' }}>
        <Row style={{ flexWrap: 'nowrap', flex: 1 }}>
          <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primarySoft,
            alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="tag" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Label size="subtitle" weight="bold">Categorias</Label>
            <Label muted size="caption">Organize despesas e receitas em até dois níveis, com subcategorias.</Label>
          </View>
        </Row>
        <Feather name="chevron-right" size={20} color={colors.muted} />
      </Row>
    </PremiumCard>

    <Row style={{ justifyContent: 'center', marginTop: tokens.space.sm }}>
      <Feather name="info" size={12} color={colors.muted} />
      <Label muted size="micro">Os valores são calculados pelo servidor; o app só formata.</Label>
    </Row>
  </Screen>;
}
