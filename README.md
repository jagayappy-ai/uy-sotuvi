# Uy sotish tizimi

Qurilish firmasi uchun xonadon sotish tizimi: bino sxemasi, band qilish, bo'lib to'lash,
to'lovlar, qarzdorlar, direktor hisoboti, qurilish lentasi, xaridor sahifasi va admin panel.

## Qanday tuzilgan

```
Brauzer (React)  ──/api/*──▶  Vercel server funksiyalari  ──▶  Supabase Postgres
src/                          api/, server/                     supabase/migrations/
```

- **Ma'lumot serverda**, hamma qurilmada bir xil. Brauzer bazaga to'g'ridan-to'g'ri ulanmaydi:
  hamma narsa `/api` orqali o'tadi, bazaning maxfiy kaliti faqat serverda.
- **Biznes qoidalar serverda bajariladi** (`src/data/localRepository.ts`, server ham shuni ishlatadi):
  ikki marta sotmaslik, to'lov taqsimoti, ruxsatlar. Brauzer "men direktorman" deb aldab o'ta olmaydi —
  kim ekanini server sessiyadan oladi.
- **Bir vaqtda ikki qurilma**: optimistik qulf (`save_app_state`, versiya). Ikki menejer bitta xonadonni
  bir soniyada sotsa, ikkinchisi "allaqachon sotilgan" xabarini oladi.
- **Tarix**: bazada har bir o'zgarishdan oldingi oxirgi 300 holat saqlanadi (`app_state_history`).
- Ilova holati hozir bitta JSON hujjat (bitta bino uchun yetarli va tez). O'sganda (bir nechta bino,
  minglab to'lov) jadvallarga bo'lish rejasi `docs/supabase.md` da. Sahifalar faqat `Repository`
  interfeysini biladi, shuning uchun bu o'zgarish sahifalarga tegmaydi.

## Kirish

Login va parol izi faqat Vercel muhit o'zgaruvchilarida (`ADMIN_LOGIN`, `ADMIN_PASSWORD_HASH`).
Kodda parol yo'q. Sessiya — imzolangan HttpOnly cookie, 30 kun. 15 daqiqada 8 marta xato — vaqtincha blok.

Parolni almashtirish:

```
node scripts/hash-password.mjs YANGI_PAROL
```

Chiqqan qatorni Vercel → Settings → Environment Variables → `ADMIN_PASSWORD_HASH` ga qo'ying va qayta deploy qiling.
Menejer hisobi kerak bo'lsa: `MANAGER_LOGIN` va `MANAGER_PASSWORD_HASH`.

## Ishga tushirish

```
npm install
npm test            # hisob-kitob, ma'lumot qatlami va server testlari
npm run build       # TypeScript tekshiruvi + build
npx vercel dev      # sayt + /api birga, lokal (.env.local kerak — .env.example'ga qarang)
```

Serversiz sinov (ma'lumot faqat brauzerda): `.env.local` ga `VITE_DATA=local` yozib, `npm run dev`.

## Joylash

- Supabase: `supabase/migrations/` dagi SQL (`npx supabase db push`).
- Vercel: muhit o'zgaruvchilari `.env.example` dagi ro'yxat bo'yicha; GitHub'ga push qilinsa o'zi yangilanadi.

## Xavfsizlik

- Pasport va karta raqami so'ralmaydi va saqlanmaydi.
- Barcha kiritish va zaxira fayllar zod bilan serverda tekshiriladi; buzuq fayl eski ma'lumotni o'chirmaydi.
- Xaridor havolasi — 40 belgili kriptografik tasodifiy kod.
- Supabase jadvallarida RLS yoqilgan va ochiq siyosat yo'q: anon kalit bilan hech narsa o'qilmaydi.
- Sotuv, to'lov, bekor qilish, narx va tahrirlar jurnalga yoziladi: kim, qachon, nima.
