import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Session } from '../types/models';
import { sessionStorage } from '../services/sessionStorage';
import { request } from '../services/api';
import { API_ORIGIN } from '../services/config';
import { limparMemoriaLancamentoRapido } from '../domain/financas/lancamento-rapido';

interface Auth {
  session: Session | null; ready: boolean; error: string | null;
  login: (email: string, senha: string) => Promise<void>;
  logout: () => Promise<void>;
  clear: () => Promise<void>;
  changePassword: (senhaAtual: string, novaSenha: string) => Promise<void>;
  updateProfile: (nome: string) => Promise<void>;
  deleteAccount: (senha: string) => Promise<void>;
  expire: (token: string) => void;
}
const Context = createContext<Auth>(null!);

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const current = useRef<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    sessionStorage.read()
      .then(async value => {
        if (!value) return;
        // A API é centralizada; sessões antigas com host local são migradas.
        const normalized = { ...value, server: API_ORIGIN };
        if (value.server !== API_ORIGIN) await sessionStorage.write(normalized);
        current.current = normalized; setSession(normalized);
      })
      .catch(() => setError('Não foi possível recuperar a sessão. Entre novamente.'))
      .finally(() => setReady(true));
  }, []);

  const expire = useCallback((token: string) => {
    if (current.current?.token !== token) return;
    limparMemoriaLancamentoRapido();
    current.current = null; setSession(null); setError('Sua sessão expirou. Entre novamente.');
    void sessionStorage.write(null).catch(() => setError('Falha ao limpar a sessão local. Tente sair novamente.'));
  }, []);

  const login = async (email: string, senha: string) => {
    const user = await request<Omit<Session, 'server'>>(API_ORIGIN, '/usuarios/login',
      { method: 'POST', body: JSON.stringify({ email: email.trim(), senha }) });
    if (!user.token) throw new Error('Atualize o backend para a versão com sessões seguras.');
    const value = { ...user, server: API_ORIGIN };
    await sessionStorage.write(value); current.current = value; setError(null); setSession(value);
  };

  /** Limpa a sessão local sem chamar o servidor (usado após troca de senha). */
  const clear = async () => {
    limparMemoriaLancamentoRapido();
    await sessionStorage.write(null);
    current.current = null; setSession(null); setError(null);
  };

  const logout = async () => {
    // Se estiver sem rede, logout continua local; token remoto expira em sete dias.
    let revoked = true;
    if (session) await request(session.server, '/usuarios/logout', { method: 'POST' }, session.token)
      .catch(() => { revoked = false; });
    await clear();
    if (!revoked) setError('Você saiu deste aparelho. Sem conexão para revogar a sessão no servidor.');
  };

  /** O backend revoga todas as sessões; a tela deve chamar clear() após o sucesso. */
  const changePassword = async (senhaAtual: string, novaSenha: string) => {
    if (!current.current) throw new Error('Sessão expirada. Entre novamente.');
    await request(current.current.server, '/usuarios/senha',
      { method: 'PUT', body: JSON.stringify({ senhaAtual, novaSenha }) }, current.current.token);
  };

  /** Exclui a conta e os dados no servidor; limpa a sessão local em seguida. */
  const deleteAccount = async (senha: string) => {
    if (!current.current) throw new Error('Sessão expirada. Entre novamente.');
    await request(current.current.server, '/usuarios/conta',
      { method: 'DELETE', body: JSON.stringify({ senha }) }, current.current.token);
    await clear();
  };

  const updateProfile = async (nome: string) => {
    if (!current.current) throw new Error('Sessão expirada. Entre novamente.');
    const value = await request<Pick<Session, 'id' | 'nome' | 'email'>>(current.current.server,
      '/usuarios/perfil', { method: 'PUT', body: JSON.stringify({ nome }) }, current.current.token);
    const updated = { ...current.current, nome: value.nome, email: value.email };
    await sessionStorage.write(updated);
    current.current = updated; setSession(updated); setError(null);
  };

  return <Context.Provider value={{
    session, ready, error, login, logout, clear, changePassword, updateProfile, deleteAccount, expire,
  }}>{children}</Context.Provider>;
}
export const useAuth = () => useContext(Context);
