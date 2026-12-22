import type { Actor } from "./schema.js";

/** Kirgan rol shu qurilmada eslab qolinadi ("Chiqish" bosilguncha). */
const KEY = "uy-sotish-namuna:role";

export function loadRole(): Actor | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "director" || v === "manager" ? v : null;
  } catch {
    return null;
  }
}

export function saveRole(role: Actor | null) {
  try {
    if (role) window.localStorage.setItem(KEY, role);
    else window.localStorage.removeItem(KEY);
  } catch {
    /* xususiy oyna — rol faqat xotirada qoladi */
  }
}
