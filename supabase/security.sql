-- Murod Gold: bazani yopish (RLS). Supabase → SQL Editor ga to'liq qo'yib, Run bosing.
-- Bundan OLDIN supabase/README.md dagi 1-qadamni (foydalanuvchilarni yaratish) bajaring,
-- aks holda admin panel bo'sh ko'rinadi.

-- 1) Eski "hamma uchun ochiq" qoidalarni olib tashlash
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public'
             and tablename in ('orders','catalog','notes','remont','xarid','qarz')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- 2) RLS yoqish: faqat tizimga kirgan (admin/usta) ko'radi va yozadi
do $$
declare t text;
begin
  foreach t in array array['orders','catalog','notes','remont','xarid','qarz'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "panel_full_access" on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- 3) Sayt katalogni hamma ko'ra oladi (faqat o'qish)
create policy "public_read_catalog" on public.catalog for select to anon using (true);

-- 4) Mijoz buyurtma holatini kod bo'yicha ko'radi — faqat kerakli maydonlar
--    (telefon, narx, qoldiq, izoh, pasport va boshqa buyurtmalar ko'rinmaydi)
create or replace function public.lookup_order(p_code text)
returns setof jsonb
language sql stable security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id',             right(j->>'id', 5),
    'code',           j->>'code',
    'client',         j->>'client',
    'status',         j->>'status',
    'metal_type',     j->>'metal_type',
    'metal_gram',     j->'metal_gram',
    'due_date',       j->>'due_date',
    'created_at',     j->>'created_at',
    'oldindan_tolov', j->'oldindan_tolov',
    'description',    j->>'description',
    'images',         coalesce(j->'images', '[]'::jsonb)
  )
  from (select to_jsonb(o) as j from public.orders o) t
  where length(p_code) between 4 and 12
    and (upper(j->>'code') = upper(p_code)
         or upper(right(coalesce(j->>'code', j->>'id'), 5)) = upper(p_code))
  limit 1;
$$;
revoke all on function public.lookup_order(text) from public;
grant execute on function public.lookup_order(text) to anon, authenticated;

-- 5) Rasmlar (Storage, "images" bucket): ko'rish hammaga, yuklash/o'chirish faqat panelga
drop policy if exists "panel_upload_images" on storage.objects;
drop policy if exists "panel_update_images" on storage.objects;
drop policy if exists "panel_delete_images" on storage.objects;
create policy "panel_upload_images" on storage.objects for insert to authenticated with check (bucket_id = 'images');
create policy "panel_update_images" on storage.objects for update to authenticated using (bucket_id = 'images');
create policy "panel_delete_images" on storage.objects for delete to authenticated using (bucket_id = 'images');
-- Eslatma: Storage → Policies da "images" uchun anon/public'ga yozish ruxsati bo'lsa, uni qo'lda o'chiring.
