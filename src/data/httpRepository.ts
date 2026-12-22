import { ConflictError, ForbiddenError, UserError, type Repository } from "./repository.js";
import type { Actor } from "./schema.js";

export class UnauthorizedError extends UserError {
  constructor(message = "Kirish muddati tugagan. Qaytadan kiring.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class NetworkError extends UserError {
  constructor() {
    super("Server bilan aloqa yo'q. Internetni tekshirib, qayta urinib ko'ring.");
    this.name = "NetworkError";
  }
}

const HEADERS = { "Content-Type": "application/json", "X-Requested-With": "uy-sotuvi" };

async function post<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: HEADERS, body: JSON.stringify(body), credentials: "same-origin" });
  } catch {
    throw new NetworkError();
  }
  let data: { result?: T; error?: { name: string; message: string } } & Record<string, unknown>;
  try {
    data = await res.json();
  } catch {
    throw new UserError(`Server javobi noto'g'ri (${res.status}). Birozdan keyin urinib ko'ring.`);
  }
  if (!res.ok || data.error) {
    const e = data.error ?? { name: "ServerError", message: "Serverda xato" };
    if (res.status === 401 || e.name === "Unauthorized") {
      onUnauthorized?.();
      throw new UnauthorizedError(e.message);
    }
    if (e.name === "ConflictError") throw new ConflictError(e.message);
    if (e.name === "ForbiddenError") throw new ForbiddenError(e.message);
    const err = new UserError(e.message);
    err.name = e.name === "UserError" ? "UserError" : e.name;
    throw err;
  }
  return data as T;
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

export interface Me {
  role: Actor | null;
  login?: string;
}

export const authApi = {
  async me(): Promise<Me> {
    try {
      const res = await fetch("/api/me", { credentials: "same-origin", headers: { "X-Requested-With": "uy-sotuvi" } });
      if (!res.ok) throw new Error();
      return (await res.json()) as Me;
    } catch {
      throw new NetworkError();
    }
  },
  login: (login: string, password: string) => post<Me>("/api/login", { login, password }),
  logout: () => post<{ ok: boolean }>("/api/logout", {}),
};

/**
 * Serverdagi /api/rpc orqali ishlaydigan repository. Har bir metod serverda
 * xuddi shu nomdagi LocalRepository metodini bajaradi. "actor" ni server sessiyadan oladi.
 */
export function createHttpRepository(): Repository {
  return new Proxy({} as Repository, {
    get(_t, method: string) {
      return async (...args: unknown[]) => (await post<{ result: unknown }>("/api/rpc", { method, args })).result;
    },
  });
}
