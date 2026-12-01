"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useSellerSync } from "@/app/lib/seller-sync";
import {
  authApi,
  clearPendingOtpEmail,
  clearStoredAuth,
  getStoredToken,
  getStoredUser,
  setPendingOtpEmail,
  setStoredAuth,
  type AuthUser,
  type RegisterOtpResponse,
  type ResendOtpResponse,
  type User,
} from "@/app/lib/api";

interface AuthContextType {
  isLoggedIn: boolean;
  isLoading: boolean;
  user: AuthUser | User | null;
  token: string | null;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    email: string;
    password: string;
    name: string;
  }) => Promise<RegisterOtpResponse>;
  verifyOtp: (email: string, otp: string) => Promise<AuthUser>;
  resendOtp: (email: string) => Promise<ResendOtpResponse>;
  refreshMe: () => Promise<User | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  isLoggedIn: false,
  isLoading: true,
  user: null,
  token: null,
  login: async () => {
    throw new Error("AuthProvider is not mounted");
  },
  register: async () => {
    throw new Error("AuthProvider is not mounted");
  },
  verifyOtp: async () => {
    throw new Error("AuthProvider is not mounted");
  },
  resendOtp: async () => {
    throw new Error("AuthProvider is not mounted");
  },
  refreshMe: async () => null,
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | User | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const storedToken = getStoredToken();
      if (storedToken) {
        setToken(storedToken);
        setUser(getStoredUser());
        setIsLoggedIn(true);
        authApi
          .me()
          .then((res) => {
            setUser(res.user);
            setStoredAuth(storedToken, res.user);
          })
          .catch(() => {
            clearStoredAuth();
            setToken(null);
            setUser(null);
            setIsLoggedIn(false);
          })
          .finally(() => setIsLoading(false));
      } else {
        setIsLoading(false);
      }
    }, 0);

    const handler = () => {
      const nextToken = getStoredToken();
      setToken(nextToken);
      setUser(getStoredUser());
      setIsLoggedIn(Boolean(nextToken));
      setIsLoading(false);
    };
    window.addEventListener("storage", handler);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", handler);
    };
  }, []);

  const login = async (email: string, password: string) => {
    const res = await authApi.login({ email, password });
    setStoredAuth(res.token, res.user);
    setToken(res.token);
    setUser(res.user);
    setIsLoggedIn(true);
    return res.user;
  };

  const register = async (payload: {
    email: string;
    password: string;
    name: string;
  }) => {
    const res = await authApi.register(payload);
    setPendingOtpEmail(res.email ?? payload.email);
    return res;
  };

  const verifyOtp = async (email: string, otp: string) => {
    const res = await authApi.verifyOtp({ email, otp });
    setStoredAuth(res.token, res.user);
    clearPendingOtpEmail();
    setToken(res.token);
    setUser(res.user);
    setIsLoggedIn(true);
    return res.user;
  };

  const resendOtp = async (email: string) => authApi.resendOtp({ email });

  const refreshMe = useCallback(async () => {
    const currentToken = getStoredToken();
    if (!currentToken) return null;
    try {
      const res = await authApi.me();
      setStoredAuth(currentToken, res.user);
      setUser(res.user);
      return res.user;
    } catch {
      return null;
    }
  }, []);

  useSellerSync(refreshMe, isLoggedIn);

  const logout = async () => {
    try {
      if (getStoredToken()) await authApi.logout();
    } catch {
      // Backend does not blacklist tokens, so client cleanup is enough.
    }
    clearStoredAuth();
    setToken(null);
    setUser(null);
    setIsLoggedIn(false);
    window.location.href = "/";
  };

  return (
    <AuthContext.Provider
      value={{
        isLoggedIn,
        isLoading,
        user,
        token,
        login,
        register,
        verifyOtp,
        resendOtp,
        refreshMe,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function hasSellerConsoleAccess(user: AuthUser | User | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (user.sellerStaffAccess?.sellerId) return true;
  const status = user.sellerStatus ?? (user.role === "SELLER" ? "APPROVED" : "NONE");
  return user.role === "SELLER" && status === "APPROVED";
}

export function getEffectiveSellerId(user: AuthUser | User | null | undefined): string {
  if (!user) return "";
  return user.sellerStaffAccess?.sellerId || user.id;
}

/** Return the primary dashboard/home route matching each account role. */
export function getRoleHomeRoute(user: AuthUser | User | null | undefined): string {
  if (!user) return "/";
  if (user.role === "ADMIN") return "/admin";
  if (hasSellerConsoleAccess(user)) return "/seller/dashboard";
  return "/shop";
}

export const useAuth = () => useContext(AuthContext);
