import type { AppDeps } from "./app.js";
import { supabaseDb } from "./db.js";

let cached: AppDeps | null = null;

/** Vercel muhit o'zgaruvchilaridan server sozlamasi. */
export function deps(): AppDeps {
  if (cached) return cached;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL yoki SUPABASE_SERVICE_KEY sozlanmagan");
  cached = { db: supabaseDb(url, key), env: process.env };
  return cached;
}
