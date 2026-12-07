-- ============================================================
--  Correção de acentuação (texto que chegou corrompido no banco)
--  Rode no SQL Editor do Supabase. Pode rodar mais de uma vez.
-- ============================================================

update public.settings
set value = jsonb_set(
  jsonb_set(value, '{phrase}', to_jsonb('Cada foto é um pedaço da nossa história.'::text)),
  '{names}', to_jsonb('Geovane & Bianca'::text)
)
where id = 'site';

update public.albums set name = 'Viagens',
  description = 'Lugares que conhecemos juntos'
where name = 'Viagens';

update public.albums set name = 'Momentos Especiais',
  description = 'Pequenos instantes que valem ouro'
where name = 'Momentos Especiais';

update public.albums set name = 'Datas Comemorativas',
  description = 'Aniversários, natal, festas'
where name = 'Datas Comemorativas';

update public.albums set name = 'Nosso Dia a Dia',
  description = 'A vida comum que é a nossa maior aventura'
where name = 'Nosso Dia a Dia';

-- Conferência: deve mostrar os textos com acento correto
select name, description from public.albums order by sort_order;
select value from public.settings where id = 'site';
