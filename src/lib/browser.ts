export class PhotoError extends Error {
  name = "PhotoError";
}

/** Matnni nusxalash. Eski brauzerlar uchun zaxira yo'l bilan. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

export function downloadText(filename: string, text: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Rasmni tekshiradi va brauzerda kichraytiradi (eng uzun tomoni 1280px, JPEG). */
export async function shrinkPhoto(file: File, maxSide = 1280, quality = 0.78): Promise<string> {
  if (!TYPES.includes(file.type)) throw new PhotoError("Faqat JPG, PNG yoki WebP rasm yuklang.");
  if (file.size > MAX_PHOTO_BYTES) throw new PhotoError("Rasm 5 MB dan katta. Kichikroq rasm tanlang.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new PhotoError("Rasmni o'qib bo'lmadi. Fayl buzilgan bo'lishi mumkin.");
  }
  const k = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * k);
  const h = Math.round(bitmap.height * k);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new PhotoError("Brauzer rasmni qayta ishlay olmadi.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", quality);
}
