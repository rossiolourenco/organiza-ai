import React from 'react';
import { usePathname, useRouter } from 'expo-router';
import { Segmented } from '../../components/ui';
import { Modulo, useModulo } from '../../state/ModuloProvider';

/**
 * Seletor "Tarefas | Finanças" (ADR-0003). Renderiza somente com `financas=true`; o estado selecionado
 * é derivado da rota (deep link/restauração), e trocar de módulo grava a preferência local e navega.
 */
export function ModuloSeletor() {
  const { financasHabilitado, selecionarModulo } = useModulo();
  const router = useRouter();
  const pathname = usePathname();
  if (!financasHabilitado) return null;

  const selecionado: Modulo = pathname.startsWith('/financas') ? 'financas' : 'tarefas';
  const trocar = (modulo: Modulo) => {
    // Grava a preferência sempre (mesmo ao tocar no módulo já selecionado, ex.: deep link),
    // e navega apenas quando há troca efetiva de módulo.
    void selecionarModulo(modulo)
      .then(() => {
        if (modulo !== selecionado) router.replace(modulo === 'financas' ? '/financas' : '/home');
      })
      .catch(() => undefined);
  };
  const options: { value: Modulo; label: string; icon: 'check-square' | 'trending-up' }[] = [
    { value: 'tarefas', label: 'Tarefas', icon: 'check-square' },
    { value: 'financas', label: 'Finanças', icon: 'trending-up' },
  ];
  return <Segmented value={selecionado} onChange={trocar} options={options}
    accessibilityLabel="Seletor de módulo: Tarefas ou Finanças" />;
}
