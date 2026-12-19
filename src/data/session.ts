import type { Actor } from "./schema";

/** Namuna rejimidagi rol. Bu himoya emas — faqat ko'rinishni tanlaydi. */
const KEY = "uy-sotish-namuna:role";

export function loadRole(): Actor | null {
  try {
    const v = window.sessionStorage.getItem(KEY);
    return v === "director" || v === "manager" ? v : null;
  } catch {
    return null;
  }
}

export function saveRole(role: Actor | null) {
  try {
    if (role) window.sessionStorage.setItem(KEY, role);
    else window.sessionStorage.removeItem(KEY);
  } catch {
    /* xususiy oyna — rol faqat xotirada qoladi */
  }
}
