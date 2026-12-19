/** Kriptografik tasodifiy kodlar (Math.random emas). */
const ALNUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const READABLE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomCode(length: number, alphabet: string = ALNUM): string {
  const out: string[] = [];
  const limit = 256 - (256 % alphabet.length);
  const buf = new Uint8Array(length * 2);
  while (out.length < length) {
    crypto.getRandomValues(buf);
    for (const b of buf) {
      if (b < limit && out.length < length) out.push(alphabet[b % alphabet.length]!);
    }
  }
  return out.join("");
}

/** Xaridor havolasi uchun: 40 belgi, ~238 bit. */
export const newAccessCode = () => randomCode(40);
/** Tanish kodi: o'qish oson, 8 belgi. */
export const newReferralCode = () => randomCode(8, READABLE);
export const newId = () => crypto.randomUUID();
