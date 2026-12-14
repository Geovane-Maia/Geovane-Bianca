-- ============================================================
--  AUDITORIA DE ESPAÇO DO ÁLBUM
--  Tudo aqui é só LEITURA (SELECT). Nada é apagado.
--
--  COMO RODAR (leva 2 minutos):
--   1. Abra https://supabase.com/dashboard e entre na conta do casal.
--   2. Escolha o projeto do álbum.
--   3. No menu da esquerda, clique em "SQL Editor".
--   4. Clique em "New query", cole TODO este arquivo e clique em "Run".
--   5. Vai aparecer um resultado por seção do arquivo.
--      O mais importante é o da seção 2 (sobras do bucket).
--   6. Copie o resultado da seção 2 e me mande. Eu digo o que apagar.
--
--  Não precisa apagar nada agora. Só olhar.
--
--  O que ele mostra:
--   0. Espaço total do bucket "memorias"
--   1. Espaço usado por álbum (fotos grandes + miniaturas + capas)
--   2. Arquivos no bucket que NÃO estão ligados a nenhuma foto  <- mais importante
--   3. Fotos sem álbum e fotos sem arquivo no bucket
--   4. Possíveis duplicadas (mesmo conteúdo, mesma imagem repetida)
--   5. Álbuns vazios
--
--  No fim do arquivo há um bloco COMENTADO de limpeza.
--  Leia com calma antes de rodar qualquer DELETE.
-- ============================================================


-- ------------------------------------------------------------
-- 0. ESPAÇO TOTAL DO BUCKET
-- ------------------------------------------------------------
select
  count(*)                                                 as objetos,
  pg_size_pretty(sum((o.metadata->>'size')::bigint))       as tamanho_total,
  round(sum((o.metadata->>'size')::bigint) / 1048576.0, 1) as tamanho_mb
from storage.objects o
where o.bucket_id = 'memorias';


-- ------------------------------------------------------------
-- 1. ESPAÇO POR ÁLBUM
--    "fotos_tamanho" = foto grande + miniatura de cada foto.
--    "capas_tamanho" = capas de álbum guardadas na pasta capas/.
-- ------------------------------------------------------------
with arq as (
  select o.name, (o.metadata->>'size')::bigint as bytes
  from storage.objects o
  where o.bucket_id = 'memorias'
),
foto_bytes as (
  select
    p.id,
    p.album_id,
    coalesce(g.bytes, 0) + coalesce(t.bytes, 0) as bytes
  from public.photos p
  left join arq g on g.name = p.storage_path
  left join arq t on t.name = p.thumb_path
),
album_bytes as (
  select album_id, count(*) as fotos, sum(bytes) as bytes
  from foto_bytes
  group by album_id
),
capa_bytes as (
  select a.id, coalesce(sum(arq.bytes), 0) as bytes
  from public.albums a
  left join arq on arq.name = a.cover_path
  where coalesce(a.cover_path, '') <> ''
  group by a.id
)
select
  a.name                                                    as album,
  coalesce(ab.fotos, 0)                                     as fotos,
  pg_size_pretty(coalesce(ab.bytes, 0))                     as fotos_tamanho,
  pg_size_pretty(coalesce(cb.bytes, 0))                     as capas_tamanho,
  pg_size_pretty(coalesce(ab.bytes, 0) + coalesce(cb.bytes, 0)) as total_tamanho,
  round((coalesce(ab.bytes, 0) + coalesce(cb.bytes, 0)) / 1048576.0, 1) as total_mb
from public.albums a
left join album_bytes ab on ab.album_id = a.id
left join capa_bytes  cb on cb.id = a.id
order by (coalesce(ab.bytes, 0) + coalesce(cb.bytes, 0)) desc;

-- Foto do topo do site (hero)
select
  coalesce(s.value->>'heroPath', '')  as hero_caminho,
  pg_size_pretty(coalesce(max((o.metadata->>'size')::bigint), 0)) as hero_tamanho
from public.settings s
left join storage.objects o
  on o.bucket_id = 'memorias' and o.name = s.value->>'heroPath'
where s.id = 'site'
group by s.value->>'heroPath';


-- ------------------------------------------------------------
-- 2. ARQUIVOS NO BUCKET SEM FOTO LIGADA (candidatos a sobra)
--    Um arquivo é sobra quando ninguém aponta para ele:
--    nem photos.storage_path, nem photos.thumb_path,
--    nem albums.cover_path, nem settings.heroPath.
-- ------------------------------------------------------------
with arq as (
  select o.name, (o.metadata->>'size')::bigint as bytes, o.created_at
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
)
select
  a.name,
  pg_size_pretty(a.bytes)             as tamanho,
  round(a.bytes / 1024.0, 0)          as tamanho_kb,
  a.created_at
from arq a
where a.name not in (select name from usados where coalesce(name, '') <> '')
order by a.bytes desc;

-- Total de sobras
with arq as (
  select o.name, (o.metadata->>'size')::bigint as bytes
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
)
select
  count(*)                                        as arquivos_sobrando,
  pg_size_pretty(coalesce(sum(a.bytes), 0))       as espaco_recuperavel
from arq a
where a.name not in (select name from usados where coalesce(name, '') <> '');


-- ------------------------------------------------------------
-- 3a. FOTOS SEM ÁLBUM
--     Não aparecem no site. Só ocupam espaço.
-- ------------------------------------------------------------
select
  p.id,
  p.title,
  p.storage_path,
  p.thumb_path,
  p.created_at
from public.photos p
where p.album_id is null
order by p.created_at desc;

-- 3b. FOTOS CUJO ARQUIVO NÃO EXISTE NO BUCKET
--     Registro sem imagem: vira quadrado vazio na grade.
select
  p.id,
  p.album_id,
  p.title,
  p.storage_path,
  p.thumb_path
from public.photos p
where (coalesce(p.storage_path, '') <> ''
       and not exists (select 1 from storage.objects o
                        where o.bucket_id = 'memorias' and o.name = p.storage_path))
   or (coalesce(p.thumb_path, '') <> ''
       and not exists (select 1 from storage.objects o
                        where o.bucket_id = 'memorias' and o.name = p.thumb_path))
order by p.created_at desc;


-- ------------------------------------------------------------
-- 4. POSSÍVEIS DUPLICADAS
--    O Supabase guarda um "eTag" por arquivo (no envio simples,
--    é o md5 do conteúdo). Mesmo eTag = arquivo idêntico.
-- ------------------------------------------------------------
with grupos as (
  select
    o.metadata->>'eTag'                as etag,
    count(*)                           as copias,
    sum((o.metadata->>'size')::bigint) as bytes_total
  from storage.objects o
  where o.bucket_id = 'memorias'
    and coalesce(o.metadata->>'eTag', '') <> ''
  group by o.metadata->>'eTag'
  having count(*) > 1
)
select
  g.etag,
  g.copias,
  pg_size_pretty(g.bytes_total)                               as tamanho_somado,
  pg_size_pretty(g.bytes_total - (g.bytes_total / g.copias))  as pode_liberar,
  string_agg(o.name, ' | ' order by o.created_at)             as arquivos
from grupos g
join storage.objects o
  on o.bucket_id = 'memorias' and o.metadata->>'eTag' = g.etag
group by g.etag, g.copias, g.bytes_total
order by g.bytes_total desc;

-- Mesma foto repetida em registros diferentes (mesmo arquivo, mesmo álbum)
with com_bytes as (
  select
    p.id,
    p.album_id,
    (select (o.metadata->>'size')::bigint from storage.objects o
      where o.bucket_id = 'memorias' and o.name = p.storage_path) as bytes
  from public.photos p
  where coalesce(p.storage_path, '') <> ''
)
select
  album_id,
  pg_size_pretty(bytes)          as tamanho_cada,
  count(*)                       as registros,
  string_agg(id::text, ' | ')    as foto_ids
from com_bytes
group by album_id, bytes
having count(*) > 1
order by count(*) desc;


-- ------------------------------------------------------------
-- 5. ÁLBUNS VAZIOS
-- ------------------------------------------------------------
select
  a.id,
  a.name,
  a.created_at
from public.albums a
left join public.photos p on p.album_id = a.id
where p.id is null
order by a.name;

-- ============================================================
--  LIMPEZA (opcional) — LEIA ANTES DE RODAR
--  Nada aqui roda sozinho: está tudo comentado.
--  Rode um bloco por vez e confira a saída de cada um.
--
--  ANTES DE TUDO: faça backup em admin.html > Backup > Baixar backup .zip
-- ============================================================
--
-- REGRA IMPORTANTE: para liberar espaço de verdade, apague ARQUIVOS
-- pela aba Storage do Supabase (bucket "memorias") ou pelo admin.
-- Apagar direto no SQL a linha de storage.objects tira o arquivo da
-- lista, mas o arquivo pode continuar ocupando espaço no servidor.
-- Use o SQL abaixo só para os REGISTROS (tabela public.photos).
--
-- PASSO 1 (arquivos sobrando — seção 2):
--   abra Storage > memorias no Supabase e apague os arquivos listados.
--   A lista já vem ordenada do maior para o menor.
--
-- PASSO 2 (fotos sem álbum — seção 3a):
--   1) apague os arquivos dessas fotos no Storage;
--   2) depois apague os registros:
--
--   delete from public.photos where album_id is null;
--
-- PASSO 3 (registros de foto sem arquivo — seção 3b):
--   o arquivo já não existe, então o registro só atrapalha a grade.
--
--   delete from public.photos p
--   where coalesce(p.storage_path, '') <> ''
--     and not exists (select 1 from storage.objects o
--                      where o.bucket_id = 'memorias' and o.name = p.storage_path);
--
-- PASSO 4 (duplicadas — seção 4):
--   confira a coluna "arquivos" e apague no Storage só as cópias
--   repetidas, deixando uma de cada. Depois apague o registro da
--   foto repetida pelo admin.
--
-- NÃO É SEGURO apagar um álbum pelo SQL: o banco apaga as fotos junto
-- (on delete cascade), mas os ARQUIVOS ficam no bucket ocupando espaço.
-- Sempre apague o álbum pelo admin.
--
-- NÃO apague a pasta "capas/" nem o arquivo do hero: são a capa dos
-- álbuns e a foto do topo do site.
-- ============================================================
