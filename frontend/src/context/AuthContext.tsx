import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../components/ui/ToastProvider';
import { registerSessionExpiredHandler, setAccessToken } from '../services/apiClient';
import { authApi } from '../services/authApi';
import type {
  AuthMemberships,
  AuthUser,
  GoogleAuthInput,
  LoginInput,
  RegisterInput,
  UserRole,
} from '../types/auth';

export interface AuthContextValue {
  user: AuthUser | null;
  memberships: AuthMemberships | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (input: LoginInput) => Promise<AuthUser>;
  loginWithGoogle: (input: GoogleAuthInput) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export const getHomeRouteForRole = (role: UserRole): string => {
  switch (role) {
    case 'ADMIN':
      return '/admin';
    case 'STAFF':
      return '/staff';
    case 'CUSTOMER':
    default:
      return '/customer';
  }
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [memberships, setMemberships] = useState<AuthMemberships | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadMemberships = useCallback(async () => {
    try {
      const profile = await authApi.me();
      setUser(profile.user);
      setMemberships(profile.memberships);
    } catch {
      setMemberships(null);
    }
  }, []);

  // Restore session silently on app mount via HttpOnly refresh cookie
  useEffect(() => {
    let active = true;
    const bootstrapSession = async () => {
      try {
        const session = await authApi.refresh();
        if (!active) return;
        setAccessToken(session.accessToken);
        setUser(session.user);
        const profile = await authApi.me();
        if (!active) return;
        setUser(profile.user);
        setMemberships(profile.memberships);
      } catch {
        if (!active) return;
        setAccessToken(null);
        setUser(null);
        setMemberships(null);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void bootstrapSession();
    return () => {
      active = false;
    };
  }, []);

  // Handle mid-session expiration cleanly
  useEffect(() => {
    return registerSessionExpiredHandler(() => {
      setAccessToken(null);
      setUser(null);
      setMemberships(null);
      showToast({
        title: 'Session Expired',
        message: 'Your session expired. Please sign in again.',
        tone: 'warning',
      });
      navigate('/login?reason=session_expired', { replace: true });
    });
  }, [navigate, showToast]);

  const login = useCallback(
    async (input: LoginInput): Promise<AuthUser> => {
      const session = await authApi.login(input);
      setAccessToken(session.accessToken);
      setUser(session.user);
      await loadMemberships();
      return session.user;
    },
    [loadMemberships]
  );

  const loginWithGoogle = useCallback(
    async (input: GoogleAuthInput): Promise<AuthUser> => {
      const session = await authApi.googleAuth(input);
      setAccessToken(session.accessToken);
      setUser(session.user);
      await loadMemberships();
      return session.user;
    },
    [loadMemberships]
  );

  const register = useCallback(
    async (input: RegisterInput): Promise<AuthUser> => {
      const session = await authApi.register(input);
      setAccessToken(session.accessToken);
      setUser(session.user);
      await loadMemberships();
      return session.user;
    },
    [loadMemberships]
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authApi.logout();
    } finally {
      setAccessToken(null);
      setUser(null);
      setMemberships(null);
      navigate('/login', { replace: true });
    }
  }, [navigate]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      memberships,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      loginWithGoogle,
      register,
      logout,
      refreshProfile: loadMemberships,
    }),
    [user, memberships, isLoading, login, loginWithGoogle, register, logout, loadMemberships]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
