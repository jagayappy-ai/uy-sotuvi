import { randomUUID } from "node:crypto";
import { LocalRepository, STORAGE_KEY } from "../src/data/localRepository.js";
import { ConflictError, ForbiddenError, UserError } from "../src/data/repository.js";
import { PHOTO_DATA_RE, type Actor } from "../src/data/schema.js";
import { memoryStore, StorageFullError } from "../src/data/store.js";
import { accountsFromEnv, checkLogin, COOKIE, parseCookies, readSession, sessionCookie, signSession, type Session } from "./auth.js";
import type { Db } from "./db.js";

export interface AppDeps {
  db: Db;
  env: Record<string, string | undefined>;
  clock?: () => Date;
}

/** Faqat admin (direktor) va menejer, birinchi argument — kim bajaryapti. */
const ACTOR_METHODS = new Set([
  "updateSettings", "setApartmentPrice", "reserve", "cancelReservation", "sell", "addPayment", "cancelPayment",
  "getDashboard", "addNews", "listLog", "exportBackup", "importBackup", "resetDemo",
  "addBuilding", "renameBuilding", "deleteBuilding", "updateStructure", "updateApartment", "updateClient", "cancelSale", "startEmpty",
]);
/** Kirgan xodim uchun, actor kerak emas. */
const STAFF_METHODS = new Set([
  "getSettings", "listBuildings", "listApartments", "getApartmentHistory", "checkReferralCode", "listClients",
  "getClientDetail", "listDebtors", "listNews", "getDemoBuyerCode",
]);
/** Hamma uchun ochiq: xaridor sahifasi faqat uzun maxfiy kod bilan. */
const PUBLIC_METHODS = new Set(["getBuyerView"]);

const MAX_BODY = 4_000_000;
const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_MAX_FAILS = 8;

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

function fail(status: number, name: string, message: string) {
  return json(status, { error: { name, message } });
}

function secret(env: AppDeps["env"]): string {
  const s = env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET sozlanmagan");
  return s;
}

export function sessionOf(req: Request, env: AppDeps["env"]): Session | null {
  return readSession(secret(env), parseCookies(req.headers.get("cookie"))[COOKIE]);
}

function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0]!.trim() || "noma'lum";
}

/** Faqat shu saytning o'zidan kelgan so'rovlar (CSRF himoyasi). */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("x-requested-with") === "uy-sotuvi";
  try {
    return new URL(origin).host === new URL(req.url).host;
  } catch {
    return false;
  }
}

async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (text.length > MAX_BODY) throw new UserError("So'rov juda katta (4 MB dan ko'p).");
  try {
    return JSON.parse(text);
  } catch {
    throw new UserError("So'rov noto'g'ri.");
  }
}

function errorResponse(e: unknown): Response {
  if (e instanceof StorageFullError) return fail(413, "StorageFullError", e.message);
  if (e instanceof ForbiddenError) return fail(403, "ForbiddenError", e.message);
  if (e instanceof ConflictError) return fail(409, "ConflictError", e.message);
  if (e instanceof UserError) return fail(400, "UserError", e.message);
  console.error(e);
  return fail(500, "ServerError", "Serverda xato yuz berdi. Birozdan keyin qayta urinib ko'ring.");
}

// ——— /api/login, /api/logout, /api/me ———

export async function handleLogin(req: Request, deps: AppDeps): Promise<Response> {
  try {
    if (req.method !== "POST") return fail(405, "Method", "POST kerak");
    if (!sameOrigin(req)) return fail(403, "ForbiddenError", "Ruxsat yo'q");
    const ip = clientIp(req);
    if ((await deps.db.countFailedLogins(ip, LOGIN_WINDOW_MS)) >= LOGIN_MAX_FAILS)
      return fail(429, "TooMany", "Ko'p marta xato kiritildi. 15 daqiqadan keyin urinib ko'ring.");
    const body = (await readJson(req)) as { login?: unknown; password?: unknown };
    const login = typeof body.login === "string" ? body.login.slice(0, 100) : "";
    const password = typeof body.password === "string" ? body.password.slice(0, 200) : "";
    const accounts = accountsFromEnv(deps.env);
    if (accounts.length === 0) return fail(500, "ServerError", "Server sozlanmagan: admin hisobi yo'q.");
    const acc = await checkLogin(accounts, login, password);
    if (!acc) {
      await deps.db.addFailedLogin(ip);
      return fail(401, "LoginError", "Login yoki parol noto'g'ri.");
    }
    await deps.db.clearFailedLogins(ip);
    const token = signSession(secret(deps.env), { role: acc.role, login: acc.login });
    return json(200, { role: acc.role, login: acc.login }, { "Set-Cookie": sessionCookie(token) });
  } catch (e) {
    return errorResponse(e);
  }
}

export function handleLogout(): Response {
  return json(200, { ok: true }, { "Set-Cookie": sessionCookie(null) });
}

export function handleMe(req: Request, deps: AppDeps): Response {
  try {
    const s = sessionOf(req, deps.env);
    return json(200, s ? { role: s.role, login: s.login } : { role: null });
  } catch (e) {
    return errorResponse(e);
  }
}

// ——— /api/photo?id= ———

export async function handlePhoto(req: Request, deps: AppDeps): Promise<Response> {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Topilmadi", { status: 404 });
  try {
    const p = await deps.db.loadPhoto(id);
    if (!p) return new Response("Topilmadi", { status: 404 });
    return new Response(Buffer.from(p.base64, "base64"), {
      headers: { "Content-Type": p.mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
    });
  } catch (e) {
    console.error(e);
    return new Response("Xato", { status: 500 });
  }
}

// ——— /api/rpc ———

/** Rasmni bazaning alohida jadvaliga qo'yadi, yangilikda faqat havola qoladi. */
async function extractPhoto(db: Db, args: unknown[]): Promise<void> {
  const input = args[1] as { photo?: unknown } | undefined;
  if (!input || typeof input.photo !== "string" || !input.photo.startsWith("data:")) return;
  if (!PHOTO_DATA_RE.test(input.photo)) throw new UserError("Rasm formati noto'g'ri");
  const [head, b64] = input.photo.split(",");
  const mime = head!.slice(5, head!.indexOf(";"));
  if (b64!.length > 3_000_000) throw new UserError("Rasm juda katta");
  const id = randomUUID();
  await db.savePhoto(id, mime, b64!);
  input.photo = `/api/photo?id=${id}`;
}

export async function handleRpc(req: Request, deps: AppDeps): Promise<Response> {
  try {
    if (req.method !== "POST") return fail(405, "Method", "POST kerak");
    if (!sameOrigin(req)) return fail(403, "ForbiddenError", "Ruxsat yo'q");
    const body = (await readJson(req)) as { method?: unknown; args?: unknown };
    const method = typeof body.method === "string" ? body.method : "";
    const args = Array.isArray(body.args) ? [...body.args] : [];
    if (args.length > 4) return fail(400, "UserError", "So'rov noto'g'ri.");

    const isPublic = PUBLIC_METHODS.has(method);
    if (!isPublic && !ACTOR_METHODS.has(method) && !STAFF_METHODS.has(method)) return fail(404, "UserError", "Bunday amal yo'q.");
    let actor: Actor | null = null;
    if (!isPublic) {
      const s = sessionOf(req, deps.env);
      if (!s) return fail(401, "Unauthorized", "Kirish muddati tugagan. Qaytadan kiring.");
      actor = s.role;
    }
    // Kim bajarayotganini brauzer emas, server belgilaydi
    if (ACTOR_METHODS.has(method)) args[0] = actor;
    if (method === "addNews") await extractPhoto(deps.db, args);

    // Optimistik qulf: boshqa qurilma o'rtada yozib qo'ysa, amal yangi ma'lumot ustida qayta bajariladi.
    // Shunday qilib bitta xonadonni ikki qurilmadan bir vaqtda sotib bo'lmaydi.
    for (let attempt = 0; attempt < 5; attempt++) {
      const { json: before, version } = await deps.db.loadState();
      const store = memoryStore(8_000_000);
      if (before !== null) store.set(STORAGE_KEY, before);
      const repo = new LocalRepository(store, deps.clock);
      const fn = (repo as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[method]!;
      const result = await fn.apply(repo, args);
      const after = store.get(STORAGE_KEY);
      if (after !== null && after !== before) {
        const saved = await deps.db.saveState(version, after);
        if (saved === null) continue;
      }
      return json(200, { result: result ?? null });
    }
    return fail(409, "ConflictError", "Hozir boshqa qurilmadan o'zgarish kiritildi. Qayta urinib ko'ring.");
  } catch (e) {
    return errorResponse(e);
  }
}
