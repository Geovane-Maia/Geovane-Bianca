-- ============================================================
--  Nosso Álbum · esquema do Supabase
--  Cole este arquivo inteiro no SQL Editor do Supabase e rode.
--  Pode rodar mais de uma vez sem problema.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- tabelas ----------
create table if not exists public.settings (
  id          text primary key,
  value       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

create table if not exists public.albums (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text default '',
  cover_url   text default '',
  cover_path  text default '',
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.photos (
  id            uuid primary key default gen_random_uuid(),
  album_id      uuid references public.albums(id) on delete cascade,
  title         text default '',
  caption       text default '',
  taken_on      date,
  url           text default '',
  thumb_url     text default '',
  storage_path  text default '',
  thumb_path    text default '',
  width         int default 0,
  height        int default 0,
  sort_order    bigint not null default 0,
  created_at    timestamptz not null default now()
);

create index if not exists photos_album_idx on public.photos (album_id);
create index if not exists photos_taken_idx on public.photos (taken_on desc nulls last);
create index if not exists albums_order_idx on public.albums (sort_order);

-- ---------- permissões da API ----------
-- Garante que o site consegue ler mesmo que a opção
-- "Grant API access to new tables automatically" esteja desligada.
grant usage on schema public to anon, authenticated;

grant select on public.settings, public.albums, public.photos to anon;
grant select, insert, update, delete on public.settings, public.albums, public.photos to authenticated;

-- ---------- segurança (RLS) ----------
alter table public.settings enable row level security;
alter table public.albums   enable row level security;
alter table public.photos   enable row level security;

-- leitura pública (o site do álbum é público)
drop policy if exists "settings leitura publica" on public.settings;
create policy "settings leitura publica" on public.settings for select using (true);

drop policy if exists "albums leitura publica" on public.albums;
create policy "albums leitura publica" on public.albums for select using (true);

drop policy if exists "photos leitura publica" on public.photos;
create policy "photos leitura publica" on public.photos for select using (true);

-- escrita apenas para usuários logados (o casal)
drop policy if exists "settings escrita autenticada" on public.settings;
create policy "settings escrita autenticada" on public.settings
  for all to authenticated using (true) with check (true);

drop policy if exists "albums escrita autenticada" on public.albums;
create policy "albums escrita autenticada" on public.albums
  for all to authenticated using (true) with check (true);

drop policy if exists "photos escrita autenticada" on public.photos;
create policy "photos escrita autenticada" on public.photos
  for all to authenticated using (true) with check (true);

-- ---------- armazenamento de imagens ----------
insert into storage.buckets (id, name, public)
values ('memorias', 'memorias', true)
on conflict (id) do update set public = true;

drop policy if exists "memorias leitura publica" on storage.objects;
create policy "memorias leitura publica" on storage.objects
  for select using (bucket_id = 'memorias');

drop policy if exists "memorias upload autenticado" on storage.objects;
create policy "memorias upload autenticado" on storage.objects
  for insert to authenticated with check (bucket_id = 'memorias');

drop policy if exists "memorias atualizacao autenticada" on storage.objects;
create policy "memorias atualizacao autenticada" on storage.objects
  for update to authenticated using (bucket_id = 'memorias') with check (bucket_id = 'memorias');

drop policy if exists "memorias exclusao autenticada" on storage.objects;
create policy "memorias exclusao autenticada" on storage.objects
  for delete to authenticated using (bucket_id = 'memorias');

-- ---------- configurações iniciais ----------
insert into public.settings (id, value)
values ('site', jsonb_build_object(
  'names', 'Geovane & Bianca',
  'phrase', 'Cada foto é um pedaço da nossa história.',
  'startDate', '',
  'heroUrl', '',
  'heroPath', ''
))
on conflict (id) do nothing;

-- ---------- álbuns padrão ----------
insert into public.albums (name, description, sort_order)
select v.name, v.description, v.sort_order
from (values
  ('Viagens',              'Lugares que conhecemos juntos',        0),
  ('Momentos Especiais',   'Pequenos instantes que valem ouro',    1),
  ('Datas Comemorativas',  'Aniversários, natal, festas',          2),
  ('Nosso Dia a Dia',      'A vida comum que é a nossa maior aventura', 3)
) as v(name, description, sort_order)
where not exists (select 1 from public.albums);

-- ============================================================
--  PRONTO!
--  Falta só criar o usuário do casal:
--  Authentication > Users > Add user
--  Informe e-mail + senha e MARQUE "Auto Confirm User".
--  Esse e-mail/senha será usado em admin.html
-- ============================================================
