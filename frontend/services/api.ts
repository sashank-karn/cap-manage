import axios, { type InternalAxiosRequestConfig } from 'axios';
import type { AuthUser } from './auth';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:5000/api/v1',
  withCredentials: true
});

let accessToken: string | null = null;
let refreshInFlight: Promise<{ accessToken: string; user: AuthUser }> | null = null;

export const withSessionLock = async <T>(action: () => Promise<T>): Promise<T> => {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return await navigator.locks.request('capmanage-session-refresh', async () => await action());
  }
  return action();
};

export const refreshClientSession = (): Promise<{ accessToken: string; user: AuthUser }> => {
  if (!refreshInFlight) {
    const refresh = async () => {
      const { data } = await axios.post(`${api.defaults.baseURL}/auth/refresh`, {}, { withCredentials: true });
      const session = data.data as { accessToken: string; user: AuthUser };
      accessToken = session.accessToken;
      return session;
    };
    refreshInFlight = withSessionLock(refresh).finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight!;
};

export const setAccessToken = (token: string | null): void => {
  accessToken = token;
};

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken) {
    const headers = config.headers as unknown as {
      set?: (name: string, value: string) => void;
      [key: string]: unknown;
    };
    if (typeof headers.set === 'function') {
      headers.set('Authorization', `Bearer ${accessToken}`);
    } else {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }
  }
  return config;
});

export default api;

// Global 401 handler: clear token and send to login
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error?.response?.status;
    const original = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
    if (status === 401 && original && !original._retried && !original.url?.startsWith('/auth/')) {
      original._retried = true;
      try {
        await refreshClientSession();
        return api(original);
      } catch {
        accessToken = null;
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('capmanage:session-expired'));
      }
    }
    return Promise.reject(error);
  }
);
