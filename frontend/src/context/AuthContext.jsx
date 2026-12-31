import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../services/endpoints.js';
import { getToken, setToken } from '../services/api.js';

const AuthContext = createContext(null);

/**
 * Holds the signed-in user and the auth actions. On mount, if a token exists in
 * localStorage we validate it by fetching /auth/me; a bad token is cleared by
 * the axios interceptor, so we just end up signed out.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const { user: me } = await authApi.me();
      setUser(me);
      return me;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async (payload) => {
    const res = await authApi.login(payload);
    if (res?.requires2fa) return res;
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const verifyLogin2fa = useCallback(async (payload) => {
    const { user: me, token } = await authApi.login2fa(payload);
    setToken(token);
    setUser(me);
    return me;
  }, []);

  const logoutAll = useCallback(async (includeSelf = false) => {
    const res = await authApi.logoutAll({ includeSelf });
    if (includeSelf) {
      setToken(null);
      setUser(null);
      return res;
    }
    if (res?.token) setToken(res.token);
    if (res?.user) setUser(res.user);
    return res;
  }, []);

  const register = useCallback(async (payload) => {
    const { user: me, token } = await authApi.register(payload);
    setToken(token);
    setUser(me);
    return me;
  }, []);

  const completeSession = useCallback((token, me) => {
    setToken(token);
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      /* server logout is best-effort; the token is client-side anyway */
    }
    setToken(null);
    setUser(null);
  }, []);

  // Let any screen patch the cached user (e.g. after editing the profile or
  // changing avatar) without a full refetch.
  const patchUser = useCallback((patch) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const value = {
    user,
    loading,
    isAuthed: Boolean(user),
    login,
    verifyLogin2fa,
    register,
    completeSession,
    logout,
    logoutAll,
    refresh,
    patchUser,
    setUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export default AuthContext;
