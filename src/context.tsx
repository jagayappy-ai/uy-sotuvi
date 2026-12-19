import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { repo } from "./data";
import type { Repository } from "./data/repository";
import type { Actor } from "./data/schema";
import { loadRole, saveRole } from "./data/session";

interface AppCtx {
  repo: Repository;
  role: Actor | null;
  setRole: (r: Actor | null) => void;
  /** Ma'lumot o'zgarganda oshadi — sahifalar qayta yuklaydi. */
  version: number;
  bump: () => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<Actor | null>(loadRole);
  const [version, setVersion] = useState(0);
  const setRole = useCallback((r: Actor | null) => {
    saveRole(r);
    setRoleState(r);
  }, []);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  // Band muddati tugashi ekranda ham ko'rinishi uchun har daqiqada yangilanadi
  useEffect(() => {
    const t = window.setInterval(bump, 60_000);
    return () => window.clearInterval(t);
  }, [bump]);
  return <Ctx.Provider value={{ repo, role, setRole, version, bump }}>{children}</Ctx.Provider>;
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

export function useLoad<T>(fn: (r: Repository) => Promise<T>, deps: unknown[] = []): Async<T> {
  const { repo, version } = useApp();
  const [state, setState] = useState<Async<T>>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    fn(repo).then(
      (data) => alive && setState({ status: "ok", data }),
      (error) => alive && setState({ status: "error", error }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, version, ...deps]);
  return state;
}
