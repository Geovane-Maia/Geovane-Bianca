-- ============================================================
--  Comentários do casal em cada foto
--  Cole este arquivo no SQL Editor do Supabase e rode.
--  Pode rodar mais de uma vez sem problema.
-- ============================================================

create table if not exists public.comments (
  id         uuid primary key default gen_random_uuid(),
  photo_id   uuid not null references public.photos(id) on delete cascade,
  author     text default '',
  body       text not null,
  created_at timestamptz not null default now()
);

create index if not exists comments_photo_idx on public.comments (photo_id, created_at);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.comments to authenticated;

alter table public.comments enable row level security;

-- só quem entrou com o login do casal lê e escreve
drop policy if exists "comments leitura autenticada" on public.comments;
create policy "comments leitura autenticada" on public.comments
  for select to authenticated using (true);

drop policy if exists "comments escrita autenticada" on public.comments;
create policy "comments escrita autenticada" on public.comments
  for all to authenticated using (true) with check (true);

-- ============================================================
--  PRONTO. Recarregue o site e abra uma foto.
-- ============================================================
