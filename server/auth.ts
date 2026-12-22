import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import type { Actor } from "../src/data/schema.js";

function scrypt(password: string, salt: Buffer, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => scryptCb(password, salt, keylen, (err, key) => (err ? reject(err) : resolve(key))));
}

/** Parol izi: "scrypt$<salt>$<hash>" (base64url). Parolning o'zi hech qayerda saqlanmaydi. */
export async function hashPassword(password: string, salt: Buffer = randomBytes(16)): Promise<string> {
  const hash = await scrypt(password, salt, 32);
  return `scrypt$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, saltB64, hashB64] = stored.split("$");
  if (kind !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64url");
  if (expected.length < 16) return false;
  const actual = await scrypt(password, Buffer.from(saltB64, "base64url"), expected.length);
  return timingSafeEqual(actual, expected);
}

export interface Session {
  role: Actor;
  login: string;
  exp: number;
}

export const SESSION_DAYS = 30;
export const COOKIE = "uy_sid";

const sign = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("base64url");

export function signSession(secret: string, s: Omit<Session, "exp">, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ ...s, exp: now + SESSION_DAYS * 86_400_000 })).toString("base64url");
  return `${payload}.${sign(secret, payload)}`;
}

export function readSession(secret: string, token: string | undefined, now = Date.now()): Session | null {
  if (!token) return null;
  const [payload, mac] = token.split(".");
  if (!payload || !mac) return null;
  const good = Buffer.from(sign(secret, payload));
  const got = Buffer.from(mac);
  if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    if ((s.role !== "director" && s.role !== "manager") || typeof s.exp !== "number" || s.exp < now) return null;
    return s;
  } catch {
    return null;
  }
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function sessionCookie(token: string | null): string {
  const base = `${COOKIE}=${token ?? ""}; Path=/; HttpOnly; Secure; SameSite=Strict`;
  return token ? `${base}; Max-Age=${SESSION_DAYS * 86_400}` : `${base}; Max-Age=0`;
}

export interface Account {
  login: string;
  passwordHash: string;
  role: Actor;
}

/** Hisoblar faqat server muhit o'zgaruvchilarida (Vercel Environment Variables). */
export function accountsFromEnv(env: Record<string, string | undefined>): Account[] {
  const list: Account[] = [];
  if (env.ADMIN_LOGIN && env.ADMIN_PASSWORD_HASH)
    list.push({ login: env.ADMIN_LOGIN.trim().toLowerCase(), passwordHash: env.ADMIN_PASSWORD_HASH.trim(), role: "director" });
  if (env.MANAGER_LOGIN && env.MANAGER_PASSWORD_HASH)
    list.push({ login: env.MANAGER_LOGIN.trim().toLowerCase(), passwordHash: env.MANAGER_PASSWORD_HASH.trim(), role: "manager" });
  return list;
}

const DUMMY = `scrypt$${Buffer.alloc(16).toString("base64url")}$${Buffer.alloc(32).toString("base64url")}`;

export async function checkLogin(accounts: Account[], login: string, password: string): Promise<Account | null> {
  const acc = accounts.find((a) => a.login === login.trim().toLowerCase());
  // Login topilmasa ham bir xil vaqt sarflanadi
  const ok = await verifyPassword(password, acc?.passwordHash ?? DUMMY);
  return acc && ok ? acc : null;
}
