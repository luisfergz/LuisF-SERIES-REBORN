begin;

-- Membership is managed from the Supabase dashboard by the project owner.
create table if not exists public.catalog_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);

alter table public.catalog_admins enable row level security;
revoke all on public.catalog_admins from anon, authenticated;
grant select on public.catalog_admins to authenticated;

drop policy if exists "Read own administrator membership" on public.catalog_admins;
create policy "Read own administrator membership" on public.catalog_admins
  for select to authenticated using ((select auth.uid()) = user_id);

grant insert on public.catalog to authenticated;
grant update (title, type, genre, description, summary, poster, backdrop, sources,
  featured, position, tagline, note) on public.catalog to authenticated;

drop policy if exists "Administrators insert catalog" on public.catalog;
create policy "Administrators insert catalog" on public.catalog
  for insert to authenticated with check (
    exists (select 1 from public.catalog_admins where user_id = (select auth.uid()))
  );

drop policy if exists "Administrators update catalog" on public.catalog;
create policy "Administrators update catalog" on public.catalog
  for update to authenticated using (
    exists (select 1 from public.catalog_admins where user_id = (select auth.uid()))
  ) with check (
    exists (select 1 from public.catalog_admins where user_id = (select auth.uid()))
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('series-artwork', 'series-artwork', true, 8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
on conflict (id) do nothing;

drop policy if exists "Administrators upload catalog artwork" on storage.objects;
create policy "Administrators upload catalog artwork" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'series-artwork' and
    exists (select 1 from public.catalog_admins where user_id = (select auth.uid()))
  );

drop policy if exists "Administrators read catalog artwork" on storage.objects;
create policy "Administrators read catalog artwork" on storage.objects
  for select to authenticated using (
    bucket_id = 'series-artwork' and
    exists (select 1 from public.catalog_admins where user_id = (select auth.uid()))
  );

drop policy if exists "Administrators remove catalog artwork" on storage.objects;
create policy "Administrators remove catalog artwork" on storage.objects
  for delete to authenticated using (
    bucket_id = 'series-artwork' and
    exists (select 1 from public.catalog_admins where user_id = (select auth.uid()))
  );

commit;
