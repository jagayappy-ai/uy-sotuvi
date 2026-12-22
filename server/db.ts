/**
 * Ma'lumotlar bazasi bilan ishlash. Faqat serverda, maxfiy kalit bilan.
 * Jadvallar: supabase/migrations/0001_init.sql
 */
export interface Db {
  loadState(): Promise<{ json: string | null; version: number }>;
  /** Faqat versiya mos kelsa yozadi. Yangi versiya yoki null (boshqa qurilma oldinroq yozgan bo'lsa). */
  saveState(expectedVersion: number, json: string): Promise<number | null>;
  countFailedLogins(ip: string, sinceMs: number): Promise<number>;
  addFailedLogin(ip: string): Promise<void>;
  clearFailedLogins(ip: string): Promise<void>;
  savePhoto(id: string, mime: string, base64: string): Promise<void>;
  loadPhoto(id: string): Promise<{ mime: string; base64: string } | null>;
}

const STATE_ID = "main";

export function supabaseDb(url: string, key: string): Db {
  const base = `${url.replace(/\/$/, "")}/rest/v1`;
  // Yangi "sb_secret_" kalitlari faqat apikey sarlavhasida yuboriladi
  const auth: Record<string, string> = key.startsWith("sb_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };

  async function call(path: string, init: { method?: string; body?: string; prefer?: string } = {}): Promise<unknown> {
    const headers: Record<string, string> = { ...auth, "Content-Type": "application/json" };
    if (init.prefer) headers.Prefer = init.prefer;
    const res = await fetch(`${base}${path}`, { method: init.method ?? "GET", body: init.body, headers });
    const text = await res.text();
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : null;
  }

  return {
    async loadState() {
      const rows = (await call(`/app_state?id=eq.${STATE_ID}&select=data,version`)) as { data: unknown; version: number }[];
      const row = rows[0];
      return row ? { json: JSON.stringify(row.data), version: row.version } : { json: null, version: 0 };
    },
    async saveState(expectedVersion, json) {
      const v = await call(`/rpc/save_app_state`, {
        method: "POST",
        body: `{"p_id":${JSON.stringify(STATE_ID)},"p_expected":${expectedVersion},"p_data":${json}}`,
      });
      return typeof v === "number" ? v : null;
    },
    async countFailedLogins(ip, sinceMs) {
      const since = new Date(Date.now() - sinceMs).toISOString();
      const rows = (await call(`/login_attempts?ip=eq.${encodeURIComponent(ip)}&at=gte.${encodeURIComponent(since)}&select=id`)) as unknown[];
      return rows.length;
    },
    async addFailedLogin(ip) {
      await call(`/login_attempts`, { method: "POST", body: JSON.stringify({ ip }), prefer: "return=minimal" });
    },
    async clearFailedLogins(ip) {
      await call(`/login_attempts?ip=eq.${encodeURIComponent(ip)}`, { method: "DELETE", prefer: "return=minimal" });
    },
    async savePhoto(id, mime, base64) {
      await call(`/photos`, { method: "POST", body: JSON.stringify({ id, mime, data: base64 }), prefer: "return=minimal" });
    },
    async loadPhoto(id) {
      const rows = (await call(`/photos?id=eq.${id}&select=mime,data`)) as { mime: string; data: string }[];
      return rows[0] ? { mime: rows[0].mime, base64: rows[0].data } : null;
    },
  };
}

/** Testlar uchun xotiradagi baza. */
export function memoryDb(): Db & { state: { json: string | null; version: number } } {
  const state = { json: null as string | null, version: 0 };
  const attempts: { ip: string; at: number }[] = [];
  const photos = new Map<string, { mime: string; base64: string }>();
  return {
    state,
    async loadState() {
      return { ...state };
    },
    async saveState(expected, json) {
      if (expected !== state.version) return null;
      state.json = json;
      state.version += 1;
      return state.version;
    },
    async countFailedLogins(ip, sinceMs) {
      return attempts.filter((a) => a.ip === ip && a.at >= Date.now() - sinceMs).length;
    },
    async addFailedLogin(ip) {
      attempts.push({ ip, at: Date.now() });
    },
    async clearFailedLogins(ip) {
      const keep = attempts.filter((a) => a.ip !== ip);
      attempts.length = 0;
      attempts.push(...keep);
    },
    async savePhoto(id, mime, base64) {
      photos.set(id, { mime, base64 });
    },
    async loadPhoto(id) {
      return photos.get(id) ?? null;
    },
  };
}
