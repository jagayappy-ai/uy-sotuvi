/** Pul faqat butun so'mda saqlanadi. */

export function isMoney(n: number): boolean {
  return Number.isSafeInteger(n) && n >= 0;
}

export function formatNumber(n: number): string {
  const s = String(Math.abs(Math.trunc(n))).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return n < 0 ? `−${s}` : s;
}

/** 12 250 000 so'm (bo'shliqlar uzilmaydigan) */
export function formatSom(n: number): string {
  return `${formatNumber(n)} so'm`;
}

/** Foydalanuvchi yozgan summani o'qiydi: "12 250 000" → 12250000. */
export function parseSom(input: string): number | null {
  const digits = input.replace(/[\s ]/g, "").replace(/so'?m$/i, "");
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}

/** Maydon (m², 2 xonagacha kasr) × m² narxi → butun so'm. */
export function apartmentPrice(area: number, pricePerM2: number): number {
  return Math.round((Math.round(area * 100) * pricePerM2) / 100);
}

export function percentOf(total: number, percent: number): number {
  return Math.round((total * percent) / 100);
}
