import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, api, clearToken, getToken, setToken, type Me } from "../lib/api";

interface AuthContextValue {
  session: Me | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<Me>;
  logout: () => Promise<void>;
  refresh: () => Promise<Me | null>;
  hasPage: (key: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async (): Promise<Me | null> => {
    if (!getToken()) {
      setSession(null);
      return null;
    }
    try {
      const me = await api.me();
      setSession(me);
      return me;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.code === "UNAUTHORIZED")) {
        clearToken();
      }
      setSession(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      await refresh();
      if (active) {
        setLoading(false);
      }
    };
    bootstrap();
    return () => {
      active = false;
    };
  }, [refresh]);

  const login = useCallback(async (username: string, password: string) => {
    const result = await api.login(username, password);
    setToken(result.token);
    const me = await api.me();
    setSession(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // 登出失败不影响本地清理
    }
    clearToken();
    setSession(null);
  }, []);

  const hasPage = useCallback(
    (key: string) => {
      if (!session) return false;
      if (session.account.role === "admin") return true;
      return session.pages.includes(key);
    },
    [session],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ session, loading, login, logout, refresh, hasPage }),
    [session, loading, login, logout, refresh, hasPage],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth 必须在 AuthProvider 内使用");
  }
  return context;
}
