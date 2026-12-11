-- ============================================================
--  Álbum privado: só quem entrou com o login do casal vê
--  Cole este arquivo no SQL Editor do Supabase e rode.
--  Pode rodar mais de uma vez sem problema.
--
--  ATENÇÃO: depois de rodar, o site só mostra as fotos para
--  quem estiver logado. O link direto de uma imagem (endereço
--  com o código da foto) continua abrindo, porque o bucket é
--  público. Para fechar isso também, veja o fim do arquivo.
-- ============================================================

-- tira a leitura pública das tabelas
drop policy if exists "settings leitura publica" on public.settings;
drop policy if exists "albums leitura publica" on public.albums;
drop policy if exists "photos leitura publica" on public.photos;

revoke select on public.settings, public.albums, public.photos from anon;

-- leitura apenas para quem entrou
drop policy if exists "settings leitura autenticada" on public.settings;
create policy "settings leitura autenticada" on public.settings
  for select to authenticated using (true);

drop policy if exists "albums leitura autenticada" on public.albums;
create policy "albums leitura autenticada" on public.albums
  for select to authenticated using (true);

drop policy if exists "photos leitura autenticada" on public.photos;
create policy "photos leitura autenticada" on public.photos
  for select to authenticated using (true);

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
-- ============================================================

-- ============================================================
--  FECHAR TAMBÉM OS ARQUIVOS (opcional, mais seguro)
--  O site passaria a pedir links assinados para cada imagem.
--  Não rode agora: o site atual usa links públicos.
-- ============================================================
