# Supabase'ga ko'chirish rejasi

Hozir hamma narsa brauzerda. Bu hujjat haqiqiy ishga o'tish uchun reja. Hozircha hech narsa ulanmagan.

## 1. Jadvallar

```sql
create type app_role as enum ('director', 'manager');
create type apt_status as enum ('free', 'reserved', 'sold');
create type pay_method as enum ('cash', 'card', 'transfer');

create table staff (
  user_id uuid primary key references auth.users on delete cascade,
  full_name text not null,
  role app_role not null
);

create table settings (
  id int primary key default 1 check (id = 1),
  firm_name text not null,
  building_name text not null,
  reserve_days int not null check (reserve_days between 1 and 30),
  price_per_m2 bigint not null check (price_per_m2 > 0),
  referral_discount bigint not null default 0 check (referral_discount >= 0)
);

create table apartments (
  id uuid primary key default gen_random_uuid(),
  number int not null unique,
  entrance int not null, floor int not null, position int not null,
  rooms int not null, area numeric(6,2) not null,
  custom_price bigint check (custom_price > 0),
  status apt_status not null default 'free'
);

create table clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null unique,
  access_code text not null unique check (length(access_code) >= 32),
  referral_code text not null unique,
  auth_user_id uuid references auth.users,      -- xaridor Telegram orqali kirsa
  created_at timestamptz not null default now()
);

create table reservations (
  id uuid primary key default gen_random_uuid(),
  apartment_id uuid not null references apartments,
  client_name text not null, phone text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  state text not null check (state in ('active','expired','sold','cancelled')),
  created_by uuid not null references staff
);
-- Bir xonadonda bir vaqtda faqat bitta faol band
create unique index one_active_reservation on reservations (apartment_id) where state = 'active';

create table sales (
  id uuid primary key default gen_random_uuid(),
  apartment_id uuid not null references apartments,
  client_id uuid not null references clients,
  sale_date date not null,
  base_price bigint not null, discount bigint not null default 0, price bigint not null,
  down_payment bigint not null, months int not null,
  referrer_client_id uuid references clients,
  created_by uuid not null references staff,
  created_at timestamptz not null default now(),
  -- ASOSIY CHEKLOV: bitta xonadon ikki marta sotilmaydi
  constraint one_sale_per_apartment unique (apartment_id)
);

create table installments (
  sale_id uuid not null references sales on delete restrict,
  no int not null, due_date date not null, amount bigint not null check (amount >= 0),
  primary key (sale_id, no)
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references sales,
  amount bigint not null check (amount > 0),
  paid_on date not null,
  method pay_method not null,
  created_by uuid not null references staff,
  created_at timestamptz not null default now(),
  cancelled_reason text, cancelled_at timestamptz, cancelled_by uuid references staff
);

create table news (
  id uuid primary key default gen_random_uuid(),
  date date not null, floor int not null, note text not null,
  photo_path text,               -- Supabase Storage'dagi yo'l
  created_at timestamptz not null default now()
);

create table audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid, action text not null, text text not null, apartment_id uuid
);
```

Pul `bigint` (butun so'm), hech qachon `float` emas.

## 2. Sotuv bitta tranzaksiyada

Sotuv brauzerdan to'g'ridan-to'g'ri `insert` bilan emas, `sell_apartment(...)` SQL funksiyasi (security definer) orqali:

1. `select ... from apartments where id = $1 for update` — qatorni qulflaydi.
2. Holat `sold` bo'lsa — xato. `reserved` bo'lsa va telefon mos kelmasa — xato.
3. Narx serverda hisoblanadi (brauzerdan kelgan narxga ishonilmaydi), tanish kodi serverda tekshiriladi.
4. `sales`, `installments`, kerak bo'lsa birinchi `payments` yoziladi, `apartments.status = 'sold'`, `audit_log` ga yozuv.

Ikki menejer bir vaqtda sotsa ham, `for update` va `unique (apartment_id)` ikkinchisini to'xtatadi.

Band muddati: `pg_cron` har daqiqada `active` va `expires_at < now()` bo'lganlarni `expired` qiladi va xonadonni bo'shatadi.

## 3. RLS qoidalari

Hamma jadvalda `alter table ... enable row level security;`.

```sql
create function my_role() returns app_role language sql stable security definer
  as $$ select role from staff where user_id = auth.uid() $$;
```

| Jadval | Direktor | Menejer | Xaridor |
|---|---|---|---|
| settings | o'qish, yozish | o'qish | — |
| apartments | o'qish; narx — faqat funksiya orqali | o'qish | — |
| reservations | o'qish | o'qish; yozish faqat funksiya orqali | — |
| sales, installments | o'qish | o'qish | faqat o'ziniki (`client.auth_user_id = auth.uid()`) |
| payments | o'qish; qo'shish va bekor qilish funksiya orqali | xuddi shunday | faqat o'ziniki, bekor qilinmaganlari |
| payments `delete` | **hech kimga** | **hech kimga** | — |
| audit_log | o'qish | — | — |
| news | o'qish, yozish | o'qish, yozish | o'qish |

Menejer umumiy tushumni ko'rmasligi uchun direktor hisoboti `director_dashboard()` funksiyasi orqali beriladi, u ichida `my_role() = 'director'` tekshiradi.

Xaridor uchun: Telegram Mini App `initData` ni Edge Function'da tekshiradi, keyin `access_code` bo'yicha mijozni topib, unga bog'langan Supabase sessiyasini beradi.

## 4. Ko'chirish qadamlari

1. Supabase loyihasi yaratish, yuqoridagi SQL'ni migratsiya sifatida qo'shish.
2. `.env` ga `VITE_SUPABASE_URL` va `VITE_SUPABASE_ANON_KEY` yozish (`.env.example` ga qarang). `service_role` kalit brauzerga hech qachon tushmasin.
3. `@supabase/supabase-js` o'rnatish, `src/data/supabaseRepository.ts` da `Repository` interfeysini amalga oshirish.
4. `src/data/index.ts` da `LocalRepository` o'rniga `SupabaseRepository`.
5. Rol tanlash sahifasi o'rniga haqiqiy kirish (Supabase Auth).
6. Eski ma'lumotni ko'chirish: Sozlamalar → zaxira faylini yuklab olish, uni bir martalik skript bilan jadvallarga yozish (fayl `dbSchema` bilan tekshiriladi).
7. Rasmlar data URL o'rniga Supabase Storage'ga, faqat bino xodimlari yozadigan bucket.
8. Testlarni Supabase'ning lokal nusxasida qayta ishlatish: ikki marta sotish, RLS (menejer tushumni ko'ra olmasligi).
