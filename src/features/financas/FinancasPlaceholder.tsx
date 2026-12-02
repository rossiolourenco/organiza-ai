import React from 'react';
import { useRouter } from 'expo-router';
import { Button, EmptyState, Screen } from '../../components/ui';
import { useModulo } from '../../state/ModuloProvider';
import { ModuloSeletor } from './ModuloSeletor';

/**
 * LEGADO (F1-T09): a última tela que usava este placeholder (a aba "+") foi preenchida pelo lançamento rápido e
 * não há mais imports deste componente (`grep`). A remoção física do arquivo não é permitida no ambiente do
 * executor; a limpeza fica como pendência da F1-T10. **Nenhum uso novo.**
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
