-- ============================================================
--  SEGURANÇA: só o DONO pode editar o álbum
--  ------------------------------------------------------------
--  • Leitura: continua pública (todo mundo vê o site)
--  • Escrita (criar/editar/excluir): SÓ o usuário abaixo
--  • Rode no SQL Editor do Supabase. Pode rodar mais de uma vez.
--
--  Dono (uid): 2356a2a1-9a69-43b2-ae4a-ae6d0cc8cd14
--
--  Para dar acesso a outra pessoa (ex.: Bianca), troque a linha
--  "DONO" por: (auth.uid() in ('UID1','UID2'))
-- ============================================================

-- ---------- tabelas ----------
drop policy if exists "settings escrita autenticada" on public.settings;
drop policy if exists "settings escrita do dono" on public.settings;
create policy "settings escrita do dono" on public.settings
  for all to authenticated
  using (auth.uid() = '2356a2a1-9a69-43b2-ae4a-ae6d0cc8cd14'::uuid)
  with check (auth.uid() = '2356a2a1-9a69-43b2-ae4a-ae6d0cc8cd14'::uuid);

drop policy if exists "albums escrita autenticada" on public.albums;
drop policy if exists "albums escrita do dono" on public.albums;
create policy "albums escrita do dono" on public.albums
  for all to authenticated
  using (auth.uid() = '2356a2a1-9a69-43b2-ae4a-ae6d0cc8cd14'::uuid)
  with check (auth.uid() = '2356a2a1-9a69-43b2-ae4a-ae6d0cc8cd14'::uuid);

drop policy if exists "photos escrita autenticada" on public.photos;
drop policy if exists "photos escrita do dono" on public.photos;
create policy "photos escrita do dono" on public.photos
  for all to authenticated
  using (auth.uid() = '2356a2a1-9a69-43b2-ae4a-ae6d0cc8cd14'::uuid)
  with check (auth.uid() = '2356a2a1-9a69-43b2-ae4a-ae6d0cc8cd14'::uuid);

-- ---------- imagens (storage) ----------
drop policy if exists "memorias upload autenticado" on storage.objects;
drop policy if exists "memorias upload do dono" on storage.objects;
create policy "memorias upload do dono" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'memorias'
    and auth.uid() = '2356a2a1-9a69-43b2-ae4a-ae6d0cc8cd14'::uuid
  );

drop policy if exists "memorias atualizacao autenticada" on storage.objects;
drop policy if exists "memorias atualizacao do dono" on storage.objects;
create policy "memorias atualizacao do dono" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'memorias'
    and auth.uid() = '2356a2a1-9a69-43b2-ae4a-ae6d0cc8cd14'::uuid
  )
  with check (
    bucket_id = 'memorias'
    and auth.uid() = '2356a2a1-9a69-43b2-ae4a-ae6d0cc8cd14'::uuid
  );

drop policy if exists "memorias exclusao autenticada" on storage.objects;
drop policy if exists "memorias exclusao do dono" on storage.objects;
create policy "memorias exclusao do dono" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'memorias'
    and auth.uid() = '2356a2a1-9a69-43b2-ae4a-ae6d0cc8cd14'::uuid
  );

-- ---------- conferência ----------
-- Deve listar as políticas de escrita (uma por tabela + 3 do storage)
select schemaname, tablename, policyname, cmd, roles
from pg_policies
where (schemaname = 'public' and tablename in ('settings', 'albums', 'photos'))
   or (schemaname = 'storage' and tablename = 'objects' and policyname like '%do dono%')
order by tablename, policyname;
