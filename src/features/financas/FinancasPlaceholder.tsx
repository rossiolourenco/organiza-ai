import React from 'react';
import { useRouter } from 'expo-router';
import { Button, EmptyState, Screen } from '../../components/ui';
import { useModulo } from '../../state/ModuloProvider';
import { ModuloSeletor } from './ModuloSeletor';

/**
 * Casca honesta de Finanças (RF-04): sem dado fictício e sem chamada a `/api/financas/**`.
 * As telas de negócio chegam a partir da Fase 1.
 */
export function FinancasPlaceholder({ title, detail }: { title: string; detail: string }) {
  const router = useRouter();
  const { selecionarModulo } = useModulo();
  return <Screen title={title} eyebrow="FINANÇAS" headerExtra={<ModuloSeletor />}>
    <EmptyState
      title={`${title} chega em breve`}
      detail={detail}
      icon="trending-up"
      action={<Button title="Voltar para Tarefas" icon="arrow-left" variant="secondary"
        onPress={() => { void selecionarModulo('tarefas').then(() => router.replace('/home')).catch(() => undefined); }} />}
    />
  </Screen>;
}
