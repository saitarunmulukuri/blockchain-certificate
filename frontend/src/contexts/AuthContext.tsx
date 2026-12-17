import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import type { User, UserRole } from "@/types";

// ── Helpers ──────────────────────────────────────────────

function isTokenExpired(token: string): boolean {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return true;
    const payloadBase64 = parts[1];
    if (!payloadBase64) return true;
    // Base64URL decode
    const base64 = payloadBase64.replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(base64);
    const payload = JSON.parse(json) as { exp?: unknown };
    if (typeof payload.exp !== "number") return false;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

// ── Types ────────────────────────────────────────────────

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  sessionExpired: boolean;
  login: (token: string, user: User) => void;
  logout: (isExpired?: boolean) => void;
  clearSessionExpired: () => void;
  /** Returns true if the authenticated user has one of the given roles */
  hasRole: (roles: UserRole[]) => boolean;
  /** Returns true if user can register certificates (ADMIN or ISSUER) */
  canRegister: boolean;
  /** Returns true if user can revoke any certificate (ADMIN only) */
  canRevokeAny: boolean;
  /**
   * Returns true if user can revoke a specific certificate.
   * ADMIN: always. ISSUER: only if they issued it.
   */
  canRevoke: (issuerUserId: number) => boolean;
}

// ── Context ──────────────────────────────────────────────

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// ── Provider ─────────────────────────────────────────────

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Restore session from localStorage on mount with strict expiry check
  useEffect(() => {
    try {
      const storedToken = localStorage.getItem("token");
      const storedUser = localStorage.getItem("user");

      if (storedToken && storedUser) {
        if (isTokenExpired(storedToken)) {
          // Token has expired while user was away
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          setSessionExpired(true);
        } else {
          setToken(storedToken);
          setUser(JSON.parse(storedUser) as User);
        }
      }
    } catch {
      // Corrupted storage — clear it
      localStorage.removeItem("token");
      localStorage.removeItem("user");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback((newToken: string, newUser: User) => {
    setToken(newToken);
    setUser(newUser);
    setSessionExpired(false);
    localStorage.setItem("token", newToken);
    localStorage.setItem("user", JSON.stringify(newUser));
  }, []);

  const logout = useCallback((isExpired = false) => {
    setToken(null);
    setUser(null);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    if (isExpired) {
      setSessionExpired(true);
    }
  }, []);

  const clearSessionExpired = useCallback(() => {
    setSessionExpired(false);
  }, []);

  const hasRole = useCallback(
    (roles: UserRole[]) => {
      if (!user) return false;
      return roles.includes(user.role);
    },
    [user]
  );

  const canRegister = !!user && (user.role === "ADMIN" || user.role === "ISSUER");

  const canRevokeAny = !!user && user.role === "ADMIN";

  const canRevoke = useCallback(
    (issuerUserId: number) => {
      if (!user) return false;
      if (user.role === "ADMIN") return true;
      if (user.role === "ISSUER") return user.id === issuerUserId;
      return false;
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!token && !!user,
        sessionExpired,
        login,
        logout,
        clearSessionExpired,
        hasRole,
        canRegister,
        canRevokeAny,
        canRevoke,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ── Hook ─────────────────────────────────────────────────

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
