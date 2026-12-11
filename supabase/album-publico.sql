-- ============================================================
--  SITE PÚBLICO, EDIÇÃO SÓ DO DONO
--  ------------------------------------------------------------
--  Cole este arquivo no SQL Editor do Supabase e rode.
--  Pode rodar mais de uma vez sem problema.
--
--  Depois de rodar:
--  - qualquer visitante vê álbuns, fotos e ímãs (sem login);
--  - os links diretos das imagens voltam a abrir;
--  - criar/editar/excluir continua SÓ com o login do dono
--    (políticas "escrita do dono" de supabase/seguranca-edicao.sql,
--     que NÃO são alteradas por este arquivo).
-- ============================================================

-- ---------- 1. tabelas: leitura pública ----------
grant usage on schema public to anon;
grant select on public.settings, public.albums, public.photos to anon;

drop policy if exists "settings leitura autenticada" on public.settings;
drop policy if exists "settings leitura publica" on public.settings;
create policy "settings leitura publica" on public.settings
  for select using (true);

drop policy if exists "albums leitura autenticada" on public.albums;
drop policy if exists "albums leitura publica" on public.albums;
create policy "albums leitura publica" on public.albums
  for select using (true);

drop policy if exists "photos leitura autenticada" on public.photos;
drop policy if exists "photos leitura publica" on public.photos;
create policy "photos leitura publica" on public.photos
  for select using (true);

-- ---------- 2. arquivos: bucket aberto para leitura ----------
update storage.buckets set public = true where id = 'memorias';

drop policy if exists "memorias leitura autenticada" on storage.objects;
drop policy if exists "memorias leitura publica" on storage.objects;
create policy "memorias leitura publica" on storage.objects
  for select using (bucket_id = 'memorias');

-- ---------- 3. conferência ----------
-- Deve mostrar leitura pública nas 3 tabelas e as políticas
-- "escrita do dono" / "do dono" (essas não mudam).
select schemaname, tablename, policyname, cmd, roles
from pg_policies
where (schemaname = 'public' and tablename in ('settings', 'albums', 'photos'))
   or (schemaname = 'storage' and tablename = 'objects' and policyname like '%memorias%')
order by schemaname, tablename, policyname;
