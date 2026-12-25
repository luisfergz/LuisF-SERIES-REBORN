begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', false, 131072, array['image/webp'])
on conflict (id) do nothing;

-- A single WebP per account, including when replacing or removing it.
create policy "Manage own profile photo" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'profile-photos'
    and name = (select auth.uid())::text || '/avatar.webp'
  )
  with check (
    bucket_id = 'profile-photos'
    and name = (select auth.uid())::text || '/avatar.webp'
  );

commit;
