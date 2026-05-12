/**
 * packages/auth
 * Shared auth context. In a real Module-Federation monorepo this would
 * live in `packages/auth` and be consumed by the shell + every MFE.
 */
import { createContext, useContext, useEffect, useState, useCallback } from "react";
import api from "../api-client";
import bus, { EVENTS } from "../event-bus";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null); // null=checking, false=anon, obj=user
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const token = localStorage.getItem("hr_token");
    if (!token) { setUser(false); return; }
    try {
      const { data } = await api.get("/auth/me");
      setUser(data);
    } catch {
      localStorage.removeItem("hr_token");
      setUser(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const login = async (email, password) => {
    setError("");
    try {
      const { data } = await api.post("/auth/login", { email, password });
      localStorage.setItem("hr_token", data.token);
      setUser(data);
      bus.emit(EVENTS.AUTH_LOGIN, data);
      bus.emit(EVENTS.NOTIFY, { title: `Welcome back, ${data.name.split(" ")[0]}`, tone: "success" });
      return true;
    } catch (e) {
      const d = e?.response?.data?.detail;
      setError(typeof d === "string" ? d : "Login failed");
      return false;
    }
  };

  const logout = async () => {
    try { await api.post("/auth/logout"); } catch {}
    localStorage.removeItem("hr_token");
    setUser(false);
    bus.emit(EVENTS.AUTH_LOGOUT, null);
  };

  return (
    <AuthContext.Provider value={{ user, error, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
