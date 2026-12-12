'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from 'react';
import { useRouter } from 'next/navigation';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: 'CANDIDATE' | 'EDUCATOR';
}

export interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
}

const TOKEN_KEY = 'proctorpal_token';
const USER_KEY = 'proctorpal_user';
const AUTH_CHANGE_EVENT = 'proctorpal-auth-change';

interface AuthSnapshot {
  user: User | null;
  token: string | null;
  isLoading: boolean;
}

const SERVER_SNAPSHOT: AuthSnapshot = {
  user: null,
  token: null,
  isLoading: true,
};

let hasInitializedCache = false;
let cachedTokenRaw: string | null = null;
let cachedUserRaw: string | null = null;
let cachedSnapshot: AuthSnapshot = {
  user: null,
  token: null,
  isLoading: false,
};

function readRawStorage(): { tokenRaw: string | null; userRaw: string | null } {
  try {
    return {
      tokenRaw: window.localStorage.getItem(TOKEN_KEY),
      userRaw: window.localStorage.getItem(USER_KEY),
    };
  } catch {
    return { tokenRaw: null, userRaw: null };
  }
}

function getClientSnapshot(): AuthSnapshot {
  const { tokenRaw, userRaw } = readRawStorage();

  if (
    hasInitializedCache &&
    tokenRaw === cachedTokenRaw &&
    userRaw === cachedUserRaw
  ) {
    return cachedSnapshot;
  }

  let parsedUser: User | null = null;
  let resolvedToken: string | null = null;

  if (tokenRaw && userRaw) {
    try {
      const candidate = JSON.parse(userRaw) as Partial<User>;
      if (
        candidate &&
        typeof candidate.id === 'string' &&
        typeof candidate.email === 'string' &&
        typeof candidate.fullName === 'string' &&
        (candidate.role === 'CANDIDATE' || candidate.role === 'EDUCATOR')
      ) {
        parsedUser = candidate as User;
        resolvedToken = tokenRaw;
      }
    } catch {
      parsedUser = null;
      resolvedToken = null;
    }
  }

  cachedTokenRaw = tokenRaw;
  cachedUserRaw = userRaw;
  cachedSnapshot = {
    user: parsedUser,
    token: resolvedToken,
    isLoading: false,
  };
  hasInitializedCache = true;
  return cachedSnapshot;
}

function getServerSnapshot(): AuthSnapshot {
  return SERVER_SNAPSHOT;
}

function subscribeAuthStore(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === TOKEN_KEY ||
      event.key === USER_KEY
    ) {
      onStoreChange();
    }
  };

  const handleAuthChange = () => {
    onStoreChange();
  };

  window.addEventListener('storage', handleStorage);
  window.addEventListener(AUTH_CHANGE_EVENT, handleAuthChange);

  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(AUTH_CHANGE_EVENT, handleAuthChange);
  };
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const snapshot = useSyncExternalStore(
    subscribeAuthStore,
    getClientSnapshot,
    getServerSnapshot
  );
  const router = useRouter();

  const login = useCallback(
    (newToken: string, newUser: User) => {
      try {
        window.localStorage.setItem(TOKEN_KEY, newToken);
        window.localStorage.setItem(USER_KEY, JSON.stringify(newUser));
      } catch (err) {
        console.error('Failed to persist auth details', err);
      }
      window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));

      if (newUser.role === 'EDUCATOR') {
        router.push('/educator/exams');
      } else {
        router.push('/candidate/dashboard');
      }
    },
    [router]
  );

  const logout = useCallback(() => {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(USER_KEY);
    } catch (err) {
      console.error('Failed to clear auth details', err);
    }
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
    router.push('/login');
  }, [router]);

  const value = useMemo<AuthContextType>(
    () => ({
      user: snapshot.user,
      token: snapshot.token,
      isLoading: snapshot.isLoading,
      login,
      logout,
    }),
    [snapshot, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
