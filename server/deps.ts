import type { AppDeps } from "./app.js";
import { blobDb } from "./blobDb.js";
import { supabaseDb } from "./db.js";

let cached: AppDeps | null = null;

/** Ombor: Vercel Blob (asosiy). Supabase faqat uning sozlamalari berilgan bo'lsa. */
export function deps(): AppDeps {
  if (cached) return cached;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  const db = url && key ? supabaseDb(url, key) : blobDb();
  cached = { db, env: process.env };
  return cached;
}
