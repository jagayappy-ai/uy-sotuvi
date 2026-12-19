# Uy sotish tizimi — ishlaydigan namuna

Qurilish firmasi uchun xonadon sotish tizimining namunasi: bino sxemasi, band qilish,
bo'lib to'lash, to'lovlar, qarzdorlar, direktor hisoboti, qurilish lentasi va xaridor sahifasi.

## Ishga tushirish

```
npm install
npm run dev      # brauzerda ko'rsatilgan manzilni oching
npm test         # hisob-kitob va ma'lumot qatlami testlari
npm run build    # TypeScript tekshiruvi + tayyor fayllar (dist/)
```

Telefonda ko'rish: `npm run dev -- --host` va telefon shu Wi-Fi'da bo'lsin, ekrandagi "Network" manzilini oching.

## MUHIM: bu namuna, himoya yo'q

- **Rollar haqiqiy himoya emas.** Direktor/Menejer tugmalari faqat ko'rinishni almashtiradi.
  Brauzerni biladigan odam istalgan ma'lumotni ko'ra oladi va o'zgartira oladi.
- Ma'lumot faqat shu brauzerning localStorage'ida turadi. Boshqa kompyuterda ko'rinmaydi,
  brauzer tozalansa yo'qoladi. Zaxira nusxani Sozlamalar sahifasidan yuklab oling.
- **Haqiqiy mijoz ma'lumotini kiritmang.** Haqiqiy ishga Supabase ulanib, server tomonda
  RLS qoidalari yoqilgandan keyingina tayyor bo'ladi (qarang: `docs/supabase.md`).
- Pasport va karta raqami hech qayerda so'ralmaydi va saqlanmaydi.

## Tuzilishi

- `src/lib/` — sof hisob-kitob: pul, sana (Asia/Tashkent), jadval, to'lov taqsimoti.
- `src/data/` — ma'lumot qatlami. `repository.ts` — interfeys, `localRepository.ts` — localStorage
  amalga oshirilishi, `schema.ts` — zod sxemalar, `seed.ts` — namuna ma'lumoti.
  Sahifalar localStorage'ga to'g'ridan-to'g'ri tegmaydi. Supabase'ga o'tganda `src/data/index.ts`dagi bitta qator almashadi.
- Biznes qoidalar (ikki marta sotmaslik, rol cheklovlari, ortiqcha to'lov) ma'lumot qatlamida tekshiriladi, tugmada emas.
- `src/pages/` — sahifalar, `src/components/` — umumiy qismlar, CSS Modules.

## Hisob qoidalari

- Pul faqat butun so'mda. Oylik to'lov 1 000 so'mgacha pastga yaxlitlanadi, farq oxirgi oyga qo'shiladi —
  jadval yig'indisi narxga aniq teng.
- 31-sanada boshlangan jadval qisqa oylarda oyning oxirgi kuniga tushadi.
- To'lov avval eng eski qarzni yopadi, ortig'i keyingi oylarga o'tadi. Qolgan qarzdan katta to'lov qabul qilinmaydi.
- To'lov o'chirilmaydi, sababi bilan bekor qilinadi. Sotuv, to'lov, bekor qilish, narx o'zgarishi jurnalga yoziladi.
