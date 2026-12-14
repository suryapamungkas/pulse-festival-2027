"use client";

import { create } from "zustand";
import type { AuthSessionResponse, LoginInput, RegisterInput, UserProfile } from "@pulse/shared";
import { apiFetch, PUBLIC_API_URL, setInMemoryAccessToken } from "@/lib/api-client";

function isUnconfiguredProductionApiInBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const pageHost = window.location.hostname;
  const isLocalPage = pageHost === "localhost" || pageHost === "127.0.0.1";
  if (isLocalPage) return false;
  try {
    const apiHost = new URL(PUBLIC_API_URL).hostname;
    return apiHost === "localhost" || apiHost === "127.0.0.1";
  } catch {
    return true;
  }
}

function isSameHostnameApiInBrowser(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return new URL(PUBLIC_API_URL).hostname === window.location.hostname;
  } catch {
    return false;
  }
}

interface AuthState {
  user: UserProfile | null;
  accessToken: string | null;
  initialized: boolean;
  loading: boolean;
  bootstrap: () => Promise<void>;
  login: (input: LoginInput) => Promise<UserProfile>;
  register: (input: RegisterInput) => Promise<UserProfile>;
  logout: () => Promise<void>;
  setSession: (session: AuthSessionResponse) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  initialized: false,
  loading: false,

  setSession: (session) => {
    setInMemoryAccessToken(session.accessToken);
    set({
      user: session.user,
      accessToken: session.accessToken,
      initialized: true,
    });
  },

  bootstrap: async () => {
    if (get().initialized) return;
    if (isUnconfiguredProductionApiInBrowser()) {
      setInMemoryAccessToken(null);
      set({ user: null, accessToken: null, initialized: true, loading: false });
      return;
    }
    if (
      typeof document !== "undefined" &&
      isSameHostnameApiInBrowser() &&
      !document.cookie.includes("pulse_csrf=")
    ) {
      setInMemoryAccessToken(null);
      set({ user: null, accessToken: null, initialized: true, loading: false });
      return;
    }
    set({ loading: true });
    try {
      const session = await apiFetch<AuthSessionResponse>("/auth/refresh", {
        method: "POST",
        skipAuthRetry: true,
      });
      setInMemoryAccessToken(session.accessToken);
      set({
        user: session.user,
        accessToken: session.accessToken,
        initialized: true,
        loading: false,
      });
    } catch {
      setInMemoryAccessToken(null);
      set({ user: null, accessToken: null, initialized: true, loading: false });
    }
  },

  login: async (input) => {
    set({ loading: true });
    try {
      const session = await apiFetch<AuthSessionResponse>("/auth/login", {
        method: "POST",
        body: input,
        skipAuthRetry: true,
      });
      setInMemoryAccessToken(session.accessToken);
      set({
        user: session.user,
        accessToken: session.accessToken,
        initialized: true,
        loading: false,
      });
      return session.user;
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  register: async (input) => {
    set({ loading: true });
    try {
      const session = await apiFetch<AuthSessionResponse>("/auth/register", {
        method: "POST",
        body: input,
        skipAuthRetry: true,
      });
      setInMemoryAccessToken(session.accessToken);
      set({
        user: session.user,
        accessToken: session.accessToken,
        initialized: true,
        loading: false,
      });
      return session.user;
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  logout: async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST", skipAuthRetry: true });
    } catch {
      // Ignore logout error when cookie already absent
    } finally {
      setInMemoryAccessToken(null);
      set({ user: null, accessToken: null, initialized: true });
    }
  },
}));
