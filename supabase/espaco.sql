-- ============================================================
--  Espaço usado no Supabase (opcional, mas rápido)
--  Cole este arquivo no SQL Editor do Supabase e rode.
--  Pode rodar mais de uma vez sem problema.
--
--  Cria uma função que soma o tamanho das fotos guardadas no
--  bucket "memorias". A área do casal mostra o resultado.
--  Só quem está logado pode chamar.
-- ============================================================

create or replace function public.album_espaco()
returns jsonb
language sql
security definer
set search_path = public, storage
as $$
  select jsonb_build_object(
    'bytes',   coalesce(sum(nullif(o.metadata->>'size', '')::bigint), 0),
    'objetos', count(*)
  )
  from storage.objects o
  where o.bucket_id = 'memorias';
$$;

revoke all on function public.album_espaco() from anon;
grant execute on function public.album_espaco() to authenticated;
