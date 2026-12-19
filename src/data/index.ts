import { LocalRepository } from "./localRepository";
import type { Repository } from "./repository";
import { browserStore } from "./store";

/** Ilova bo'ylab yagona ma'lumot manbai. Supabase'ga o'tganda faqat shu qator almashadi. */
export const repo: Repository = new LocalRepository(browserStore(window.localStorage));
