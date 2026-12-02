import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { authApi, getStoredToken, setStoredToken, removeStoredToken, type AuthUser } from '../services/api';
import { loadDemoState, makeDemoToken } from '../demo/mockApi';

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const isDemoMode = import.meta.env.VITE_DEMO_MODE === 'true';

/**
 * Synchronously resolves the initial demo admin (or currently selected demo user)
 * so first render in Demo Mode bypasses `/login` with zero loading flash.
 */
function getInitialDemoUser(): AuthUser | null {
  if (!isDemoMode) return null;
  const state = loadDemoState();
  const existingToken = getStoredToken();
  const tokenUserId = existingToken?.startsWith('demo-token-')
    ? existingToken.slice('demo-token-'.length)
    : null;

  const matched =
    (tokenUserId ? state.users.find((u) => u.id === tokenUserId) : null) ||
    state.users.find((u) => u.role === 'admin') ||
    state.users[0];

  if (!matched) return null;
  const { password: _pw, ...safeUser } = matched;
  setStoredToken(makeDemoToken(safeUser.id));
  localStorage.setItem('shopCode', safeUser.shopCode);
  return safeUser;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => getInitialDemoUser());
  const [isLoading, setIsLoading] = useState<boolean>(() => !isDemoMode);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const res = await authApi.getMe();
      setUser(res.data);
      // Sync shop code to localStorage for numbering system
      localStorage.setItem('shopCode', res.data.shopCode);
    } catch {
      removeStoredToken();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isDemoMode && user) return;
    refreshUser();
  }, [refreshUser, user]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await authApi.login(username, password);
    setStoredToken(res.data.token);
    setUser(res.data.user);
    // Set shop code from the user's assigned shop code
    localStorage.setItem('shopCode', res.data.user.shopCode);
  }, []);

  const logout = useCallback(() => {
    removeStoredToken();
    setUser(null);
    localStorage.removeItem('shopCode');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
