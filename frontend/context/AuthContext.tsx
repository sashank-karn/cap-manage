"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { isAxiosError } from 'axios';
import { login as loginRequest, logout as logoutRequest, registerFaculty, registerStudent, type AuthUser } from '../services/auth';
import { refreshClientSession, setAccessToken, withSessionLock } from '../services/api';
import { publishToast } from '../lib/toast';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  initialized: boolean;
  login: (email: string, password: string, options?: { remember?: boolean }) => Promise<void>;
  logout: () => Promise<void>;
  registerStudent: (payload: { name: string; email: string; enrollmentId: string; password: string }) => Promise<void>;
  registerFaculty: (payload: { name: string; email: string; password: string; department: string; designation: string; expertise?: string }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const errorMessage = (error: unknown, fallback: string): string => {
  if (isAxiosError(error)) return (error.response?.data as { error?: { message?: string } } | undefined)?.error?.message || fallback;
  return error instanceof Error ? error.message : fallback;
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(false);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    let active = true;
    // Remove tokens written by older versions of the application.
    try {
      localStorage.removeItem('capmanage.auth');
      sessionStorage.removeItem('capmanage.auth');
    } catch { /* Storage may be disabled in the browser. */ }
    void refreshClientSession().then(session => {
      if (active) setUser(session.user);
    }).catch(() => {
      if (active) setAccessToken(null);
    }).finally(() => {
      if (active) setInitialized(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const expire = () => { setUser(null); setAccessToken(null); window.location.assign('/login'); };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'capmanage.logout') window.location.assign('/login');
    };
    window.addEventListener('capmanage:session-expired', expire);
    window.addEventListener('storage', handleStorage);
    return () => { window.removeEventListener('capmanage:session-expired', expire); window.removeEventListener('storage', handleStorage); };
  }, []);

  const handleLogin = useCallback(async (email: string, password: string, options?: { remember?: boolean }) => {
    setLoading(true);
    try {
      const session = await loginRequest({ email, password, remember: options?.remember });
      setAccessToken(session.accessToken);
      setUser(session.user);
      setInitialized(true);
      publishToast(`Welcome back, ${session.user.name}!`, 'success');
      if (pathname === '/login' || pathname === '/register') router.push('/');
    } catch (error) {
      publishToast(errorMessage(error, 'Unable to sign in. Check your credentials.'), 'error');
      throw error;
    } finally { setLoading(false); }
  }, [pathname, router]);

  const handleLogout = useCallback(async () => {
    try { await withSessionLock(logoutRequest); } catch { publishToast('Could not sign out on the server. Please try again.', 'error'); return; }
    setAccessToken(null);
    setUser(null);
    try { localStorage.setItem('capmanage.logout', String(Date.now())); } catch { /* Storage is optional. */ }
    window.location.assign('/login');
  }, []);

  const handleRegisterStudent = useCallback(async (payload: { name: string; email: string; enrollmentId: string; password: string }) => {
    try {
      await registerStudent(payload);
      publishToast('Student registration submitted. Check your email to verify.', 'success');
      router.push('/login');
    } catch (error) { publishToast(errorMessage(error, 'Unable to register student account.'), 'error'); throw error; }
  }, [router]);

  const handleRegisterFaculty = useCallback(async (payload: { name: string; email: string; password: string; department: string; designation: string; expertise?: string }) => {
    try {
      await registerFaculty(payload);
      publishToast('Faculty registration received. Await admin approval.', 'info');
      router.push('/login');
    } catch (error) { publishToast(errorMessage(error, 'Unable to register faculty account.'), 'error'); throw error; }
  }, [router]);

  const value = useMemo(() => ({ user, loading, initialized, login: handleLogin, logout: handleLogout, registerStudent: handleRegisterStudent, registerFaculty: handleRegisterFaculty }), [user, loading, initialized, handleLogin, handleLogout, handleRegisterStudent, handleRegisterFaculty]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
