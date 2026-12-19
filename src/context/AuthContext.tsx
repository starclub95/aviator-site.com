import React, { createContext, useCallback, useContext, useState } from 'react';
import { apiRequest, setAdminToken, setAuthToken } from '../lib/api';
import type { UserProfile } from '../lib/types';

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  adminUnlocked: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    username: string;
    password: string;
    referralCode?: string;
    ageVerified: boolean;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateBalanceLocal: (balanceCents: number) => void;
  setUserLocal: (u: UserProfile) => void;
  unlockAdmin: (token: string, updatedUser?: UserProfile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [loading, setLoading] = useState(false);

  const login = useCallback(async (email: string, password: string) => {
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthToken(res.token);
      setToken(res.token);
      setUser(res.user);
      setAdminUnlocked(res.user.role === 'admin');
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(
    async (payload: {
      email: string;
      username: string;
      password: string;
      referralCode?: string;
      ageVerified: boolean;
    }) => {
      setLoading(true);
      try {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setAuthToken(res.token);
        setToken(res.token);
        setUser(res.user);
        setAdminUnlocked(res.user.role === 'admin');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on sign out
    }
    setAuthToken(null);
    setAdminToken(null);
    setToken(null);
    setUser(null);
    setAdminUnlocked(false);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
      setUser(res.user);
      if (res.user.role === 'admin') {
        setAdminUnlocked(true);
      }
    } catch {
      // ignore if token invalidated
    }
  }, [token]);

  const updateBalanceLocal = useCallback((balanceCents: number) => {
    setUser((prev) => (prev ? { ...prev, balance_cents: balanceCents } : prev));
  }, []);

  const setUserLocal = useCallback((u: UserProfile) => {
    setUser(u);
  }, []);

  const unlockAdmin = useCallback((newAdminToken: string, updatedUser?: UserProfile) => {
    setAdminToken(newAdminToken);
    setAdminUnlocked(true);
    if (updatedUser) {
      setUser(updatedUser);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        adminUnlocked,
        loading,
        login,
        register,
        logout,
        refreshUser,
        updateBalanceLocal,
        setUserLocal,
        unlockAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
