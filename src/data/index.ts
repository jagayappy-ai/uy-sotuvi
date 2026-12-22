import { createHttpRepository } from "./httpRepository.js";
import { LocalRepository } from "./localRepository.js";
import type { Repository } from "./repository.js";
import { browserStore } from "./store.js";

/**
 * Ilova bo'ylab yagona ma'lumot manbai.
 * Odatda — server (/api, Supabase). VITE_DATA=local bo'lsa — faqat shu brauzer (serversiz sinov uchun).
 */
export const DATA_MODE: "server" | "local" = import.meta.env.VITE_DATA === "local" ? "local" : "server";

export const repo: Repository =
  DATA_MODE === "local" ? new LocalRepository(browserStore(window.localStorage)) : createHttpRepository();
