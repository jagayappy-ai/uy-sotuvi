import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import type { Db } from "./db.js";

/**
 * Supabase'siz ombor: hamma ma'lumot Vercel Blob'da yopiq (private) JSON fayllarda.
 * state.json — { version, data }; yozishda ETag tekshiriladi (ikki qurilma bir vaqtda yozsa, biri rad etiladi).
 */
type Stored<T> = { value: T; etag: string } | null;

async function readJson<T>(path: string): Promise<Stored<T>> {
  const r = await get(path, { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return null;
  const text = await new Response(r.stream).text();
  // get() zaif ETag (W/"...") qaytaradi, ifMatch esa oddiysini kutadi
  return { value: JSON.parse(text) as T, etag: r.blob.etag.replace(/^W\//, "") };
}

function writeJson(path: string, value: unknown, etag?: string) {
  return put(path, JSON.stringify(value), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60,
    ...(etag ? { ifMatch: etag } : {}),
  });
}

const STATE = "db/state.json";
const ATTEMPTS = "db/login-attempts.json";
type Attempt = { ip: string; at: number };

export function blobDb(): Db {
  return {
    async loadState() {
      const s = await readJson<{ version: number; data: unknown }>(STATE);
      return s ? { json: JSON.stringify(s.value.data), version: s.value.version } : { json: null, version: 0 };
    },
    async saveState(expected, json) {
      const s = await readJson<{ version: number; data: unknown }>(STATE);
      const current = s?.value.version ?? 0;
      if (current !== expected) return null;
      try {
        await writeJson(STATE, { version: current + 1, data: JSON.parse(json) }, s?.etag);
      } catch (e) {
        if (e instanceof BlobPreconditionFailedError) return null;
        throw e;
      }
      return current + 1;
    },
    async countFailedLogins(ip, sinceMs) {
      const a = (await readJson<Attempt[]>(ATTEMPTS))?.value ?? [];
      return a.filter((x) => x.ip === ip && x.at >= Date.now() - sinceMs).length;
    },
    async addFailedLogin(ip) {
      const day = Date.now() - 86_400_000;
      const a = ((await readJson<Attempt[]>(ATTEMPTS))?.value ?? []).filter((x) => x.at >= day);
      a.push({ ip, at: Date.now() });
      await writeJson(ATTEMPTS, a);
    },
    async clearFailedLogins(ip) {
      const a = (await readJson<Attempt[]>(ATTEMPTS))?.value ?? [];
      if (a.some((x) => x.ip === ip)) await writeJson(ATTEMPTS, a.filter((x) => x.ip !== ip));
    },
    async savePhoto(id, mime, base64) {
      await writeJson(`photos/${id}.json`, { mime, base64 });
    },
    async loadPhoto(id) {
      return (await readJson<{ mime: string; base64: string }>(`photos/${id}.json`))?.value ?? null;
    },
  };
}
