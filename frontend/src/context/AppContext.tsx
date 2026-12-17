import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, getToken, setToken, type User } from '../lib/api';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

interface Toast { id: number; kind: 'success' | 'error'; text: string }
interface AppState {
  user: User | null; authLoading: boolean; unread: number; refreshUnread: () => void;
  setUser: (u: User | null) => void;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string, jobTitle?: string) => Promise<User>;
  logout: () => void;
  toast: (text: string, kind?: 'success' | 'error') => void;
}
const Ctx = createContext<AppState | null>(null);
export const useApp = () => { const v = useContext(Ctx); if (!v) throw new Error('useApp outside provider'); return v; };

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(0);

  const toast = useCallback((text: string, kind: 'success' | 'error' = 'success') => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const refreshUnread = useCallback(() => {
    if (!getToken()) { setUnread(0); return; }
    api<{ unread: number }>('/api/notifications?limit=1').then((r) => setUnread(r.unread)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!getToken()) { setAuthLoading(false); return; }
    api<{ user: User; unread_notifications: number }>('/api/auth/me')
      .then((r) => { setUser(r.user); setUnread(r.unread_notifications); })
      .catch(() => setToken(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const login = async (email: string, password: string) => {
    const r = await api<{ token: string; user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    setToken(r.token); setUser(r.user); setTimeout(refreshUnread, 50); return r.user;
  };
  const register = async (name: string, email: string, password: string, jobTitle?: string) => {
    const r = await api<{ token: string; user: User }>('/api/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password, job_title: jobTitle }) });
    setToken(r.token); setUser(r.user); setTimeout(refreshUnread, 50); return r.user;
  };
  const logout = () => {
    api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setToken(null); setUser(null); setUnread(0); toast('You have been logged out.');
  };

  return (
    <Ctx.Provider value={{ user, authLoading, unread, refreshUnread, setUser, login, register, logout, toast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] flex w-[min(92vw,360px)] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-in flex items-start gap-3 rounded-2xl px-4 py-3 text-sm font-medium shadow-xl ${t.kind === 'success' ? 'bg-ink text-white' : 'bg-red-700 text-white'}`}>
            {t.kind === 'success' ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-indigo-300" /> : <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />}
            <span className="flex-1">{t.text}</span>
            <button aria-label="Dismiss" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}><X className="h-4 w-4 opacity-70" /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
