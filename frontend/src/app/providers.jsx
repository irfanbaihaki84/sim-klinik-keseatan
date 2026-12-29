import { useState, useEffect, useCallback, useMemo } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthContext } from '@/shared/hooks/useAuth.js';
import apiClient, { setStoredTokens } from '@/shared/api/client.js';

const USER_STORAGE_KEY = 'simklinik_auth_user';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 10000,
    },
  },
});

function readStoredUser() {
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);

  const logout = useCallback(() => {
    setUser(null);
    window.localStorage.removeItem(USER_STORAGE_KEY);
    setStoredTokens(null);
    queryClient.clear();
  }, []);

  useEffect(() => {
    const onUnauthorized = () => logout();
    window.addEventListener('simklinik:unauthorized', onUnauthorized);
    return () => window.removeEventListener('simklinik:unauthorized', onUnauthorized);
  }, [logout]);

  const login = useCallback(async (username, password) => {
    const { data } = await apiClient.post('/auth/login', { username, password });
    setStoredTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      login,
      logout,
    }),
    [user, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function AppProviders({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
}
