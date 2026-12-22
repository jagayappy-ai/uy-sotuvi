import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { DATA_MODE, repo } from "./data";
import { authApi, setUnauthorizedHandler } from "./data/httpRepository";
import type { Repository } from "./data/repository";
import type { Actor } from "./data/schema";
import { loadRole, saveRole } from "./data/session";

interface AppCtx {
  repo: Repository;
  role: Actor | null;
  login: (login: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Ma'lumot o'zgarganda oshadi — sahifalar qayta yuklaydi. */
  version: number;
  bump: () => void;
}

const Ctx = createContext<AppCtx | null>(null);

type AuthState = { status: "checking" } | { status: "error"; error: unknown } | { status: "ready"; role: Actor | null };

export function AppProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>(() =>
    DATA_MODE === "local" ? { status: "ready", role: loadRole() } : { status: "checking" },
  );
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);

  const check = useCallback(() => {
    if (DATA_MODE === "local") return;
    setAuth({ status: "checking" });
    authApi.me().then(
      (me) => setAuth({ status: "ready", role: me.role }),
      (error) => setAuth({ status: "error", error }),
    );
  }, []);

  useEffect(() => {
    check();
    setUnauthorizedHandler(() => setAuth({ status: "ready", role: null }));
    return () => setUnauthorizedHandler(null);
  }, [check]);

  // Boshqa qurilmadagi o'zgarishlar ko'rinishi uchun: har daqiqada va oynaga qaytganda yangilanadi
  useEffect(() => {
    const t = window.setInterval(bump, 60_000);
    const onVisible = () => document.visibilityState === "visible" && bump();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [bump]);

  const login = useCallback(async (l: string, p: string) => {
    if (DATA_MODE === "local") {
      saveRole("director");
      setAuth({ status: "ready", role: "director" });
      return;
    }
    const me = await authApi.login(l, p);
    setAuth({ status: "ready", role: me.role });
  }, []);

  const logout = useCallback(async () => {
    if (DATA_MODE === "local") saveRole(null);
    else await authApi.logout().catch(() => undefined);
    setAuth({ status: "ready", role: null });
  }, []);

  if (auth.status === "checking") return <CenterNote text="Yuklanmoqda…" />;
  if (auth.status === "error")
    return (
      <CenterNote text="Server bilan aloqa yo'q. Internetni tekshiring.">
        <button type="button" onClick={check} style={{ marginTop: 12 }}>Qayta urinish</button>
      </CenterNote>
    );

  return <Ctx.Provider value={{ repo, role: auth.role, login, logout, version, bump }}>{children}</Ctx.Provider>;
}

function CenterNote({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div role="status" style={{ minHeight: "60vh", display: "grid", placeContent: "center", textAlign: "center", padding: 16, color: "var(--ink-2)" }}>
      {text}
      {children}
    </div>
  );
}

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("AppProvider yo'q");
  return c;
}

export function useActor(): Actor {
  const { role } = useApp();
  if (!role) throw new Error("Rol tanlanmagan");
  return role;
}

export type Async<T> = { status: "loading" } | { status: "error"; error: unknown } | { status: "ok"; data: T };

/**
 * Ma'lumot yuklash. Fonda yangilanayotganda eski ma'lumot ekranda qoladi —
 * har daqiqada "Yuklanmoqda" miltillab turmaydi.
 */
export function useLoad<T>(fn: (r: Repository) => Promise<T>, deps: unknown[] = []): Async<T> {
  const { repo, version } = useApp();
  const [state, setState] = useState<Async<T>>({ status: "loading" });
  const key = JSON.stringify(deps);
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setState({ status: "loading" });
  }
  useEffect(() => {
    let alive = true;
    fn(repo).then(
      (data) => alive && setState({ status: "ok", data }),
      (error) => alive && setState((prev) => (prev.status === "ok" && error?.name === "NetworkError" ? prev : { status: "error", error })),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, version, key]);
  return state;
}
