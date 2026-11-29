import React from 'react';
import { useRouter } from 'expo-router';
import { Segmented } from '../../components/ui';
import { Modulo, useModulo } from '../../state/ModuloProvider';

/**
 * Seletor "Tarefas | Finanças" (ADR-0003). Renderiza somente com `financas=true`;
 * trocar de módulo grava a preferência local e navega para o Início do módulo.
 */
export function ModuloSeletor() {
  const { financasHabilitado, moduloAtivo, selecionarModulo } = useModulo();
  const router = useRouter();
  if (!financasHabilitado) return null;
  const trocar = (modulo: Modulo) => {
    void selecionarModulo(modulo).then(() => {
      router.replace(modulo === 'financas' ? '/financas' : '/home');
    });
  };
  const options: { value: Modulo; label: string; icon: 'check-square' | 'trending-up' }[] = [
    { value: 'tarefas', label: 'Tarefas', icon: 'check-square' },
    { value: 'financas', label: 'Finanças', icon: 'trending-up' },
  ];
  return <Segmented value={moduloAtivo} onChange={trocar} options={options} />;
}
