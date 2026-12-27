-- MurodGold: bazani begonalardan yopish.
-- Supabase > SQL Editor > yangi oyna > hammasini qo'yib, Run.
-- Avval README.md dagi 1-qadam (ikki foydalanuvchi). Ular bo'lmasa, SQL o'zi to'xtaydi va hech narsa o'zgarmaydi.
-- Qayta ishga tushirsa ham bo'ladi.

-- 0) Panel foydalanuvchilari ochilganmi
do $$
begin
  if (select count(*) from auth.users
      where email in ('admin@murodgold.com', 'usta@murodgold.com')
        and email_confirmed_at is not null) < 2 then
    raise exception 'TOXTADI, baza ozgarmadi. Avval Authentication > Users da admin@murodgold.com va usta@murodgold.com ni oching (Auto Confirm User belgilansin).';
  end if;
end $$;

-- 1) Panel foydalanuvchisi kim: faqat shu ikki email.
--    Begona odam o'zi ro'yxatdan o'tib kirsa ham, hech narsa ko'rmaydi.
create schema if not exists private;
grant usage on schema private to authenticated;
create or replace function private.is_panel() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and u.email in ('admin@murodgold.com', 'usta@murodgold.com')
      and u.email_confirmed_at is not null
  );
$$;
revoke all on function private.is_panel() from public;
grant execute on function private.is_panel() to authenticated;

-- 2) Mijoz ma'lumotlari: eski "hamma uchun" qoidalar olinadi, faqat panel ko'radi va yozadi
do $$
declare t text; r record;
begin
  foreach t in array array['orders','xarid','qarz','remont','notes','catalog','jewellery_data','product_images'] loop
    continue when to_regclass('public.' || t) is null;
    for r in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', r.policyname, t);
    end loop;
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('create policy panel_only on public.%I for all to authenticated using ((select private.is_panel())) with check ((select private.is_panel()))', t);
  end loop;
end $$;

-- 3) Sayt katalogi: hamma faqat ko'radi, o'zgartira olmaydi
grant select on table public.catalog to anon;
create policy public_read on public.catalog for select to anon using (true);

-- 4) "Buyurtmam": mijoz kod bo'yicha faqat o'z buyurtmasining holatini ko'radi.
--    Telefon, narx, qoldiq va izoh qaytmaydi, ismning ham faqat birinchi so'zi.
create or replace function public.lookup_order(p_code text) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id',          right(o.id::text, 5),
    'code',        o.code,
    'client',      split_part(btrim(coalesce(o.client, '')), ' ', 1),
    'status',      o.status,
    'metal_type',  o.metal_type,
    'metal_gram',  o.metal_gram,
    'due_date',    o.due_date,
    'created_at',  o.created_at,
    'description', o.description,
    'images',      coalesce(to_jsonb(o.images), '[]'::jsonb)
  )
  from public.orders o,
       (select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) as kod) k
  where length(k.kod) between 5 and 12
    and (upper(o.code) = k.kod or upper(right(coalesce(nullif(o.code, ''), o.id::text), 5)) = k.kod)
  order by o.created_at desc
  limit 1;
$$;
revoke all on function public.lookup_order(text) from public;
grant execute on function public.lookup_order(text) to anon, authenticated;

-- 5) Rasmlar: havolasi bor rasm saytda ko'rinaveradi, lekin ro'yxatini olish,
--    yuklash va o'chirish faqat panelga
do $$
declare r record;
begin
  for r in select policyname from pg_policies
           where schemaname = 'storage' and tablename = 'objects'
             and (policyname = 'panel_images'
                  or coalesce(qual, '') || coalesce(with_check, '') like '%images%'
                  or (roles && array['anon', 'public']::name[]
                      and coalesce(qual, '') || coalesce(with_check, '') not like '%bucket_id%')) loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
  create policy panel_images on storage.objects for all to authenticated
    using (bucket_id = 'images' and (select private.is_panel()))
    with check (bucket_id = 'images' and (select private.is_panel()));
exception when others then
  raise notice 'Rasm qoidalari ozgarmadi: %', sqlerrm;
end $$;

-- 6) Natija: hamma qatorda "yopiq" chiqishi kerak, catalog da "faqat ko'rish"
select c.relname::text as joyi,
       case
         when not has_table_privilege('anon', c.oid, 'select, insert, update, delete') then 'yopiq'
         when c.relkind in ('r', 'p') and c.relrowsecurity and not exists (
                select 1 from pg_policies p
                where p.schemaname = 'public' and p.tablename = c.relname
                  and p.roles && array['anon', 'public']::name[]) then 'yopiq'
         when c.relname = 'catalog'
              and not has_table_privilege('anon', c.oid, 'insert, update, delete') then 'faqat ko''rish'
         else 'DIQQAT: HALI OCHIQ'
       end as begonalarga
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
union all
select 'rasmlar',
       case when exists (select 1 from pg_policies
                         where schemaname = 'storage' and tablename = 'objects'
                           and roles && array['anon', 'public']::name[])
            then 'DIQQAT: HALI OCHIQ' else 'yopiq' end
order by 1;
