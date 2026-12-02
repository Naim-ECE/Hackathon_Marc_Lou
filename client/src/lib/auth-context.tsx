"use client";

import { onIdTokenChanged, signInWithPopup, signOut as fbSignOut } from "firebase/auth";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { apiFetch, type AppUser } from "./api";
import { createGoogleProvider, getFirebaseAuth } from "./firebase";
import { connectSocket, disconnectSocket } from "./socket";

interface AuthValue {
  user: AppUser | null;
  loading: boolean;
  error: string | null;
  signIn: () => Promise<boolean>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sessionUid = useRef<string | null>(null);

  const loadSession = useCallback(async (): Promise<void> => {
    const res = await apiFetch<{ data: AppUser }>("/auth/session", { method: "POST", auth: true });
    setUser(res.data);
    connectSocket();
  }, []);

  useEffect(() => {
    const auth = getFirebaseAuth();
    // onIdTokenChanged also fires on hourly token refreshes; only hit the API when the uid changes.
    const unsubscribe = onIdTokenChanged(auth, async (fbUser) => {
      if (!fbUser) {
        sessionUid.current = null;
        setUser(null);
        disconnectSocket();
        setLoading(false);
        return;
      }
      if (sessionUid.current === fbUser.uid) return;
      sessionUid.current = fbUser.uid;
      try {
        setError(null);
        await loadSession();
      } catch (err) {
        sessionUid.current = null;
        setUser(null);
        setError(err instanceof Error ? err.message : "Sign-in failed");
      } finally {
        setLoading(false);
      }
    });
    return unsubscribe;
  }, [loadSession]);

  const signIn = useCallback(async (): Promise<boolean> => {
    setError(null);
    try {
      // Popup only: redirect sign-in breaks when the app domain differs from the Firebase auth domain.
      await signInWithPopup(getFirebaseAuth(), createGoogleProvider());
      return true;
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        setError(err instanceof Error ? err.message : "Sign-in failed");
      }
      return false;
    }
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    await fbSignOut(getFirebaseAuth());
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      await loadSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not refresh your account");
    }
  }, [loadSession]);

  const value = useMemo(() => ({ user, loading, error, signIn, signOut, refresh }), [user, loading, error, signIn, signOut, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
