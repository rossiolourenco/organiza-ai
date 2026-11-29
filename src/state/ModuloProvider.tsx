import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthProvider';
import { modulos } from '../services/financas';

export type Modulo = 'tarefas' | 'financas';
export const MODULO_STORAGE_KEY = 'organiza-modulo-ativo';

interface ModuloValue {
  /** Finanças habilitado pelo servidor (falha fechada: false). */
  financasHabilitado: boolean;
  /** A leitura única de GET /api/modulos já terminou (true após a primeira resolução da sessão). */
  carregado: boolean;
  /** Módulo ativo, derivado da preferência local + flag (indisponível → tarefas). */
  moduloAtivo: Modulo;
  /** Troca o módulo ativo e persiste a preferência por aparelho. */
  selecionarModulo: (modulo: Modulo) => Promise<void>;
}
const Context = createContext<ModuloValue>(null!);

export function ModuloProvider({ children }: React.PropsWithChildren) {
  const { session } = useAuth();
  const [financasHabilitado, setFinancasHabilitado] = useState(false);
  const [carregado, setCarregado] = useState(false);
  const [preferencia, setPreferencia] = useState<Modulo>('tarefas');

  useEffect(() => {
    if (!session) { setFinancasHabilitado(false); setCarregado(true); return; }
    let mounted = true;
    // Leitura única por sessão/montagem; falha fechada (erro/5xx/401/timeout/corpo inválido → false).
    modulos(session.server, session.token)
      .then(resultado => { if (mounted) setFinancasHabilitado(resultado.financas); })
      .catch(() => { if (mounted) setFinancasHabilitado(false); })
      .finally(() => { if (mounted) setCarregado(true); });

    // Preferência local do último módulo; inválido/indisponível → tarefas.
    AsyncStorage.getItem(MODULO_STORAGE_KEY)
      .then(raw => { if (mounted) setPreferencia(raw === 'financas' ? 'financas' : 'tarefas'); })
      .catch(() => { if (mounted) setPreferencia('tarefas'); });

    return () => { mounted = false; };
  }, [session]);

  const selecionarModulo = useCallback(async (modulo: Modulo) => {
    setPreferencia(modulo);
    try {
      await AsyncStorage.setItem(MODULO_STORAGE_KEY, modulo);
    } catch {
      // Sem gravação local, o módulo continua em memória até a próxima sessão.
    }
  }, []);

  const moduloAtivo: Modulo = preferencia === 'financas' && financasHabilitado ? 'financas' : 'tarefas';
  const value = useMemo(() => ({
    financasHabilitado, carregado, moduloAtivo, selecionarModulo,
  }), [financasHabilitado, carregado, moduloAtivo, selecionarModulo]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useModulo = () => useContext(Context);
