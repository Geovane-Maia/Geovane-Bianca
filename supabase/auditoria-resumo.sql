-- ============================================================
--  AUDITORIA DE ESPAÇO — VERSÃO RESUMO (UMA TABELA SÓ)
--  Tudo aqui é só LEITURA (SELECT). Nada é apagado.
--
--  Por que este arquivo existe:
--  o SQL Editor do Supabase mostra o resultado apenas da ÚLTIMA
--  consulta do arquivo. Por isso o auditoria-espaco.sql completo
--  parece "trazer uma coisa só". Este aqui é UMA consulta: o
--  resultado inteiro sai de uma vez, numa única tabela.
--
--  COMO RODAR:
--   1. Abra o SQL Editor do projeto do casal.
--   2. "New query", cole TODO este arquivo e clique em "Run".
--   3. Tire print da tabela (ou copie) e me mande.
--
--  Como ler:
--   categoria  = o que está sendo medido
--   quantidade = quantos itens
--   tamanho    = quanto espaço isso ocupa
--   detalhe    = a lista (nome ou id) para eu dizer o que apagar
-- ============================================================

with arq as (
  select o.name, (o.metadata->>'size')::bigint as bytes, o.metadata->>'eTag' as etag
  from storage.objects o
  where o.bucket_id = 'memorias'
),
usados as (
  select storage_path as name from public.photos where coalesce(storage_path, '') <> ''
  union
  select thumb_path   as name from public.photos where coalesce(thumb_path, '')   <> ''
  union
  select cover_path   as name from public.albums where coalesce(cover_path, '')   <> ''
  union
  select value->>'heroPath' as name from public.settings where id = 'site'
),
usados_ok as (
  select name from usados where coalesce(name, '') <> ''
),
sobras as (
  select a.name, a.bytes from arq a
  where a.name not in (select name from usados_ok)
),
sem_album as (
  select p.id, coalesce(a.bytes, 0) as bytes
  from public.photos p
  left join arq a on a.name = p.storage_path
  where p.album_id is null
),
sem_arquivo as (
  select p.id
  from public.photos p
  where (coalesce(p.storage_path, '') <> ''
         and not exists (select 1 from arq a where a.name = p.storage_path))
     or (coalesce(p.thumb_path, '') <> ''
         and not exists (select 1 from arq a where a.name = p.thumb_path))
),
grupos_dup as (
  select a.etag, count(*) as copias, sum(a.bytes) as bytes_total
  from arq a
  where coalesce(a.etag, '') <> ''
  group by a.etag
  having count(*) > 1
),
albuns_vazios as (
  select a.name
  from public.albums a
  left join public.photos p on p.album_id = a.id
  where p.id is null
)
select 'Espaço total do bucket "memorias"' as categoria,
       (select count(*)::text from arq) as quantidade,
       (select pg_size_pretty(coalesce(sum(bytes), 0)) from arq) as tamanho,
       (select count(*)::text from public.photos) || ' fotos no banco' as detalhe

union all
select 'Arquivos sobrando (sem foto ligada)',
       (select count(*)::text from sobras),
       (select pg_size_pretty(coalesce(sum(bytes), 0)) from sobras),
       (select coalesce(string_agg(nome, ' | '), 'nenhum')
          from (select name as nome from sobras order by bytes desc limit 25) x)

union all
select 'Fotos sem álbum',
       (select count(*)::text from sem_album),
       (select pg_size_pretty(coalesce(sum(bytes), 0)) from sem_album),
       (select coalesce(string_agg(id::text, ' | '), 'nenhuma')
          from (select id from sem_album limit 25) x)

union all
select 'Fotos com registro mas sem arquivo no bucket',
       (select count(*)::text from sem_arquivo),
       '-',
       (select coalesce(string_agg(id::text, ' | '), 'nenhuma')
          from (select id from sem_arquivo limit 25) x)

union all
select 'Arquivos duplicados (mesmo conteúdo)',
       (select count(*)::text from grupos_dup),
       (select pg_size_pretty(coalesce(sum(bytes_total - (bytes_total / copias)), 0)) from grupos_dup)
         || ' que pode liberar',
       (select coalesce(string_agg(etag, ' | '), 'nenhum')
          from (select etag from grupos_dup order by bytes_total desc limit 15) x)

union all
select 'Álbuns vazios',
       (select count(*)::text from albuns_vazios),
       '-',
       (select coalesce(string_agg(name, ' | '), 'nenhum') from albuns_vazios);
