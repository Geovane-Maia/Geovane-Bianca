-- ============================================================
--  Álbum privado: só quem entrou com o login do casal vê
--  Cole este arquivo no SQL Editor do Supabase e rode.
--  Pode rodar mais de uma vez sem problema.
--
--  Depois de rodar:
--  - o site só mostra álbuns, fotos e ímãs para quem entrou;
--  - o link direto de uma imagem deixa de abrir;
--  - o próprio site pede um link temporário para cada imagem.
--    (Ele já sabe fazer isso: veja assets/js/store.js)
-- ============================================================

-- ---------- 1. tabelas: leitura só para quem entrou ----------
drop policy if exists "settings leitura publica" on public.settings;
drop policy if exists "albums leitura publica" on public.albums;
drop policy if exists "photos leitura publica" on public.photos;

revoke select on public.settings, public.albums, public.photos from anon;

drop policy if exists "settings leitura autenticada" on public.settings;
create policy "settings leitura autenticada" on public.settings
  for select to authenticated using (true);

drop policy if exists "albums leitura autenticada" on public.albums;
create policy "albums leitura autenticada" on public.albums
  for select to authenticated using (true);

drop policy if exists "photos leitura autenticada" on public.photos;
create policy "photos leitura autenticada" on public.photos
  for select to authenticated using (true);

-- ---------- 2. arquivos: bucket fechado ----------
update storage.buckets set public = false where id = 'memorias';

drop policy if exists "memorias leitura publica" on storage.objects;
drop policy if exists "memorias leitura autenticada" on storage.objects;
create policy "memorias leitura autenticada" on storage.objects
  for select to authenticated using (bucket_id = 'memorias');

-- ============================================================
--  VOLTAR AO SITE PÚBLICO (se mudar de ideia)
--  Rode só o bloco abaixo:
--
--  grant select on public.settings, public.albums, public.photos to anon;
--  drop policy if exists "settings leitura autenticada" on public.settings;
--  drop policy if exists "albums leitura autenticada" on public.albums;
--  drop policy if exists "photos leitura autenticada" on public.photos;
--  create policy "settings leitura publica" on public.settings for select using (true);
--  create policy "albums leitura publica" on public.albums for select using (true);
--  create policy "photos leitura publica" on public.photos for select using (true);
--  update storage.buckets set public = true where id = 'memorias';
--  drop policy if exists "memorias leitura autenticada" on storage.objects;
--  create policy "memorias leitura publica" on storage.objects
--    for select using (bucket_id = 'memorias');
-- ============================================================
