import { beforeAll, describe, expect, it } from "vitest";
import { handleLogin, handleMe, handlePhoto, handleRpc, type AppDeps } from "./app.js";
import { hashPassword, readSession, signSession, verifyPassword } from "./auth.js";
import { memoryDb, type Db } from "./db.js";

const ORIGIN = "https://uy-sotuvi.vercel.app";
const SECRET = "test-secret-test-secret-test-secret-1234";
let env: Record<string, string>;

beforeAll(async () => {
  env = { ADMIN_LOGIN: "sinovadmin", ADMIN_PASSWORD_HASH: await hashPassword("sinov-parol-123"), SESSION_SECRET: SECRET };
});

const mk = (db: Db = memoryDb()): AppDeps => ({ db, env, clock: () => new Date("2026-12-22T09:00:00+05:00") });

function req(path: string, body?: unknown, cookie?: string, ip = "1.1.1.1", origin = ORIGIN) {
  const headers: Record<string, string> = { "content-type": "application/json", origin, "x-forwarded-for": ip };
  if (cookie) headers.cookie = cookie;
  return new Request(`${ORIGIN}${path}`, { method: body === undefined ? "GET" : "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) });
}

async function loginCookie(deps: AppDeps) {
  const res = await handleLogin(req("/api/login", { login: "sinovadmin", password: "sinov-parol-123" }), deps);
  expect(res.status).toBe(200);
  return res.headers.get("set-cookie")!.split(";")[0]!;
}

const rpc = async (deps: AppDeps, method: string, args: unknown[] = [], cookie?: string) => {
  const res = await handleRpc(req("/api/rpc", { method, args }, cookie), deps);
  return { status: res.status, body: (await res.json()) as { result?: any; error?: { name: string; message: string } } };
};

describe("parol va sessiya", () => {
  it("parol izi to'g'ri tekshiriladi", async () => {
    const h = await hashPassword("sinov-parol-123");
    expect(h).not.toContain("sinov-parol-123");
    expect(await verifyPassword("sinov-parol-123", h)).toBe(true);
    expect(await verifyPassword("sinov-parol-124", h)).toBe(false);
    expect(await verifyPassword("x", "buzuq")).toBe(false);
  });
  it("soxta yoki eskirgan sessiya qabul qilinmaydi", () => {
    const t = signSession(SECRET, { role: "director", login: "a" }, 0);
    expect(readSession(SECRET, t, 1000)?.role).toBe("director");
    expect(readSession("boshqa-sir-boshqa-sir-boshqa-sir-12345", t, 1000)).toBeNull();
    expect(readSession(SECRET, t, 31 * 86_400_000)).toBeNull();
    const [p, m] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ role: "director", login: "x", exp: 9e15 })).toString("base64url");
    expect(readSession(SECRET, `${forged}.${m}`, 0)).toBeNull();
    expect(p).toBeTruthy();
  });
});

describe("kirish", () => {
  it("sinovadmin / sinov-parol-123 bilan kiradi, cookie HttpOnly", async () => {
    const deps = mk();
    const res = await handleLogin(req("/api/login", { login: " Sinovadmin ", password: "sinov-parol-123" }), deps);
    expect(res.status).toBe(200);
    const c = res.headers.get("set-cookie")!;
    expect(c).toMatch(/HttpOnly/);
    expect(c).toMatch(/Secure/);
    expect(c).toMatch(/SameSite=Strict/);
    const me = await handleMe(req("/api/me", undefined, c.split(";")[0]), deps).json();
    expect(me.role).toBe("director");
  });
  it("xato parol rad etiladi, ko'p urinishda bloklanadi", async () => {
    const deps = mk();
    for (let i = 0; i < 8; i++) {
      const r = await handleLogin(req("/api/login", { login: "sinovadmin", password: "xato" + i }), deps);
      expect(r.status).toBe(401);
    }
    const blocked = await handleLogin(req("/api/login", { login: "sinovadmin", password: "sinov-parol-123" }), deps);
    expect(blocked.status).toBe(429);
    const otherIp = await handleLogin(req("/api/login", { login: "sinovadmin", password: "sinov-parol-123" }, undefined, "2.2.2.2"), deps);
    expect(otherIp.status).toBe(200);
  });
  it("boshqa saytdan kelgan so'rov rad etiladi", async () => {
    const r = await handleLogin(req("/api/login", { login: "sinovadmin", password: "sinov-parol-123" }, undefined, "1.1.1.1", "https://yomon.example"), mk());
    expect(r.status).toBe(403);
  });
});

describe("ruxsatlar", () => {
  it("kirmagan odam ma'lumotni ko'rmaydi", async () => {
    const r = await rpc(mk(), "listClients");
    expect(r.status).toBe(401);
  });
  it("noma'lum metodni chaqirib bo'lmaydi", async () => {
    const deps = mk();
    const c = await loginCookie(deps);
    expect((await rpc(deps, "load", [], c)).status).toBe(404);
    expect((await rpc(deps, "constructor", [], c)).status).toBe(404);
  });
  it("actor'ni brauzer emas, server belgilaydi", async () => {
    const deps = mk();
    const tok = signSession(SECRET, { role: "manager", login: "m" });
    const c = `uy_sid=${tok}`;
    const r = await rpc(deps, "getDashboard", ["director"], c);
    expect(r.status).toBe(403);
  });
  it("xaridor sahifasi kodsiz ochilmaydi", async () => {
    const r = await rpc(mk(), "getBuyerView", ["123"]);
    expect(r.status).toBe(200);
    expect(r.body.result).toBeNull();
  });
});

describe("ma'lumot serverda saqlanadi", () => {
  it("bir qurilmada sotilgani ikkinchisida ko'rinadi", async () => {
    const db = memoryDb();
    const deps = mk(db);
    const c = await loginCookie(deps);
    const list = (await rpc(deps, "listApartments", [], c)).body.result as { id: string; status: string }[];
    expect(list).toHaveLength(72);
    const free = list.find((a) => a.status === "free")!;
    const sale = await rpc(deps, "sell", [null, { apartmentId: free.id, clientName: "Ali Valiyev", phone: "+998 00 000 09 01", downPayment: 0, months: 12, saleDate: "2026-12-22", downPaidMethod: null }], c);
    expect(sale.status).toBe(200);
    // "Boshqa qurilma" — yangi so'rov, faqat bazadan o'qiydi
    const again = (await rpc(mk(db), "listApartments", [], c)).body.result as { id: string; status: string }[];
    expect(again.find((a) => a.id === free.id)!.status).toBe("sold");
  });

  it("ikki qurilma bir vaqtda sotsa — faqat bittasi o'tadi", async () => {
    const db = memoryDb();
    const deps = mk(db);
    const c = await loginCookie(deps);
    const list = (await rpc(deps, "listApartments", [], c)).body.result as { id: string; status: string }[];
    const free = list.find((a) => a.status === "free")!;
    const input = (phone: string) => [null, { apartmentId: free.id, clientName: "Mijoz Ismi", phone, downPayment: 0, months: 12, saleDate: "2026-12-22", downPaidMethod: null }];
    const [a, b] = await Promise.all([rpc(deps, "sell", input("+998 00 000 09 11"), c), rpc(deps, "sell", input("+998 00 000 09 12"), c)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const clients = (await rpc(deps, "listClients", [], c)).body.result as { apartmentNumbers: number[] }[];
    const num = (list.find((x) => x.id === free.id) as unknown as { number: number }).number;
    expect(clients.filter((x) => x.apartmentNumbers.includes(num))).toHaveLength(1);
  });

  it("xato bo'lsa hech narsa yozilmaydi", async () => {
    const db = memoryDb();
    const deps = mk(db);
    const c = await loginCookie(deps);
    await rpc(deps, "listApartments", [], c);
    const v = db.state.version;
    const r = await rpc(deps, "addPayment", [null, { saleId: "yoq", amount: 1000, date: "2026-12-22", method: "cash" }], c);
    expect(r.status).toBe(400);
    expect(db.state.version).toBe(v);
  });
});

describe("rasmlar", () => {
  it("rasm alohida saqlanadi, yangilikda faqat havola", async () => {
    const db = memoryDb();
    const deps = mk(db);
    const c = await loginCookie(deps);
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    const r = await rpc(deps, "addNews", [null, { date: "2026-12-22", floor: 3, note: "Devorlar tiklandi", photo: `data:image/png;base64,${png}` }], c);
    expect(r.status).toBe(200);
    expect(r.body.result.photo).toMatch(/^\/api\/photo\?id=[0-9a-f-]{36}$/);
    expect(db.state.json).not.toContain(png);
    const img = await handlePhoto(req(r.body.result.photo), deps);
    expect(img.headers.get("content-type")).toBe("image/png");
    expect((await handlePhoto(req("/api/photo?id=../../etc"), deps)).status).toBe(404);
  });
});
