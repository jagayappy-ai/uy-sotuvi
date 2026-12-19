/** Sanalar "YYYY-MM-DD" ko'rinishida, Toshkent vaqti bo'yicha. */
export const TIME_ZONE = "Asia/Tashkent";

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");

function tzParts(d: Date): Record<string, string> {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const out: Record<string, string> = {};
  for (const p of f.formatToParts(d)) out[p.type] = p.value;
  return out;
}

/** Berilgan paytdagi Toshkent sanasi. */
export function toTashkentDate(at: Date | string): string {
  const p = tzParts(typeof at === "string" ? new Date(at) : at);
  return `${p.year}-${p.month}-${p.day}`;
}

export function todayISO(now: Date = new Date()): string {
  return toTashkentDate(now);
}

export function parseISODate(s: string): { y: number; m: number; d: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new Error(`Sana noto'g'ri: ${s}`);
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

export function isValidISODate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const { y, m, d } = parseISODate(s);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

const toUTC = (s: string) => {
  const { y, m, d } = parseISODate(s);
  return Date.UTC(y, m - 1, d);
};

const fromUTC = (ms: number) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** b - a, kunlarda. */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUTC(b) - toUTC(a)) / DAY_MS);
}

export function addDays(s: string, n: number): string {
  return fromUTC(toUTC(s) + n * DAY_MS);
}

/**
 * Boshlang'ich sanadan n oy keyin. Kun boshlang'ich sanadan olinadi;
 * oyda bunday kun bo'lmasa (31, 30, 29), oyning oxirgi kuniga tushadi.
 */
export function addMonthsClamped(start: string, n: number): string {
  const { y, m, d } = parseISODate(start);
  const total = m - 1 + n;
  const ny = y + Math.floor(total / 12);
  const nm = (((total % 12) + 12) % 12) + 1;
  const nd = Math.min(d, daysInMonth(ny, nm));
  return `${ny}-${pad(nm)}-${pad(nd)}`;
}

export const monthKey = (s: string) => s.slice(0, 7);

/** 16.12.2026 */
export function formatDate(s: string): string {
  const { y, m, d } = parseISODate(s);
  return `${pad(d)}.${pad(m)}.${y}`;
}

/** 16.12.2026 18:40 (Toshkent) */
export function formatDateTime(at: string): string {
  const p = tzParts(new Date(at));
  return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`;
}

const MONTHS = [
  "yanvar", "fevral", "mart", "aprel", "may", "iyun",
  "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr",
];

export function monthName(s: string): string {
  const { y, m } = parseISODate(s);
  return `${y}-yil ${MONTHS[m - 1]}`;
}

/** "YYYY-MM-DD" sana uchun Toshkent vaqtidagi ma'lum soatni ISO vaqtga aylantiradi. */
export function tashkentDateTime(date: string, hh = 10, mm = 0): string {
  return new Date(`${date}T${pad(hh)}:${pad(mm)}:00+05:00`).toISOString();
}
