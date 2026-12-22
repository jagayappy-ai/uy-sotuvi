-- Uy sotish tizimi: server ma'lumotlari.
-- Hamma jadvallarda RLS yoqilgan va siyosat yo'q: brauzer (anon) hech narsani o'qiy olmaydi.
-- Faqat Vercel'dagi server maxfiy kalit bilan ishlaydi.

-- Ilova holati: bitta hujjat + versiya (optimistik qulf).
create table if not exists public.app_state (
  id text primary key,
  version integer not null default 0,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_state enable row level security;

-- Har bir o'zgarishdan oldingi nusxa (xato bo'lsa qaytarish uchun). Oxirgi 300 tasi saqlanadi.
create table if not exists public.app_state_history (
  id bigint generated always as identity primary key,
  state_id text not null,
  version integer not null,
  data jsonb not null,
  saved_at timestamptz not null default now()
);
alter table public.app_state_history enable row level security;
create index if not exists app_state_history_state_idx on public.app_state_history (state_id, id desc);

-- Kirish urinishlari (parolni taxmin qilishga qarshi).
create table if not exists public.login_attempts (
  id bigint generated always as identity primary key,
  ip text not null,
  at timestamptz not null default now()
);
alter table public.login_attempts enable row level security;
create index if not exists login_attempts_ip_at_idx on public.login_attempts (ip, at);

-- Qurilish rasmlari alohida: asosiy hujjat yengil qoladi.
create table if not exists public.photos (
  id uuid primary key,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  data text not null,
  created_at timestamptz not null default now()
);
alter table public.photos enable row level security;

revoke all on public.app_state, public.app_state_history, public.login_attempts, public.photos from anon, authenticated;

-- Versiya mos kelgandagina yozadi. Mos kelmasa null qaytaradi —
-- server amalni yangi ma'lumot ustida qayta bajaradi. Shu bilan ikki qurilmadan
-- bir vaqtda bitta xonadonni sotib bo'lmaydi.
create or replace function public.save_app_state(p_id text, p_expected integer, p_data jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v integer;
begin
  if p_expected = 0 then
    insert into app_state (id, version, data) values (p_id, 1, p_data)
    on conflict (id) do nothing
    returning version into v;
    return v;
  end if;

  insert into app_state_history (state_id, version, data)
  select id, version, data from app_state where id = p_id and version = p_expected;

  update app_state
     set data = p_data, version = version + 1, updated_at = now()
   where id = p_id and version = p_expected
  returning version into v;

  if v is null then
    -- versiya mos kelmadi (yuqoridagi select ham hech narsa yozmagan)
    return null;
  end if;

  delete from app_state_history
   where state_id = p_id
     and id < (select min(id) from (select id from app_state_history where state_id = p_id order by id desc limit 300) t);
  return v;
end
$$;

revoke execute on function public.save_app_state(text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.save_app_state(text, integer, jsonb) to service_role;
