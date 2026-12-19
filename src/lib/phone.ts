/** +998 XX XXX XX XX ko'rinishiga keltiradi. Noto'g'ri bo'lsa null. */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.length === 9) d = `998${d}`;
  if (!/^998\d{9}$/.test(d)) return null;
  return `+998 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10, 12)}`;
}
