import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthProvider';
import { ApiError } from '../services/api';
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
  const { session, expire } = useAuth();
  // Depende de valores primitivos estáveis: `updateProfile` muda nome/e-mail, não server/id/token,
  // então a leitura única de /api/modulos não é refeita quando só o perfil muda (RC-03).
  const server = session?.server;
  const token = session?.token;
  const sessionId = session?.id;

  const [financasHabilitado, setFinancasHabilitado] = useState(false);
  const [carregado, setCarregado] = useState(false);
  const [preferencia, setPreferencia] = useState<Modulo>('tarefas');
  // Marca uma escolha explícita do usuário, para que a resolução tardia do AsyncStorage não a sobrescreva.
  const escolheu = useRef(false);

  useEffect(() => {
    if (!server || !token || sessionId == null) {
      setFinancasHabilitado(false);
      setCarregado(true);
      return;
    }
    let mounted = true;
    modulos(server, token)
      .then(resultado => { if (mounted) setFinancasHabilitado(resultado.financas); })
      .catch(error => {
        if (!mounted) return;
        setFinancasHabilitado(false); // falha fechada
        // 401 encerra a sessão como as demais chamadas, sem deixar de falhar fechado.
        if (error instanceof ApiError && error.status === 401) expire(token);
      })
      .finally(() => { if (mounted) setCarregado(true); });
    return () => { mounted = false; };
  }, [server, token, sessionId, expire]);

  // Preferência local (uma vez por montagem do provider). Resolução tardia não sobrescreve escolha explícita.
  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(MODULO_STORAGE_KEY)
      .then(raw => {
        if (mounted && !escolheu.current) setPreferencia(raw === 'financas' ? 'financas' : 'tarefas');
      })
      .catch(() => { if (mounted && !escolheu.current) setPreferencia('tarefas'); });
    return () => { mounted = false; };
  }, []);

  const selecionarModulo = useCallback(async (modulo: Modulo) => {
    escolheu.current = true;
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
