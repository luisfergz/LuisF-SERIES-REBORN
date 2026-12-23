begin;

-- A catalog title is the album identity. Media is hosted externally, while its
-- association with the title is recorded here, even after a cover is replaced.
create table if not exists public.catalog_artwork (
  catalog_id text not null references public.catalog(id) on delete cascade,
  url text not null check (url <> '/canal.jpg' and (url ~ '^https?://' or url ~ '^/[^/]')),
  viewer_url text not null default '' check (viewer_url = '' or viewer_url ~ '^https://ibb\.co/[A-Za-z0-9]+$'),
  kind text not null check (kind in ('poster', 'backdrop', 'season', 'gallery')),
  created_at timestamptz not null default now(),
  primary key (catalog_id, url)
);

alter table public.catalog_artwork enable row level security;
revoke all on public.catalog_artwork from anon, authenticated;
grant select, insert, delete on public.catalog_artwork to authenticated;
grant update (viewer_url) on public.catalog_artwork to authenticated;

drop policy if exists "Administrators read catalog artwork albums" on public.catalog_artwork;
create policy "Administrators read catalog artwork albums" on public.catalog_artwork
  for select to authenticated using (
    exists (select 1 from public.catalog_admins where user_id = (select auth.uid()))
  );
drop policy if exists "Administrators add catalog artwork albums" on public.catalog_artwork;
create policy "Administrators add catalog artwork albums" on public.catalog_artwork
  for insert to authenticated with check (
    exists (select 1 from public.catalog_admins where user_id = (select auth.uid()))
  );
drop policy if exists "Administrators update catalog artwork links" on public.catalog_artwork;
create policy "Administrators update catalog artwork links" on public.catalog_artwork
  for update to authenticated using (
    exists (select 1 from public.catalog_admins where user_id = (select auth.uid()))
  ) with check (
    exists (select 1 from public.catalog_admins where user_id = (select auth.uid()))
  );

-- Extract the images used by either a new or an existing catalog entry.
create or replace function public.catalog_artwork_entries(p_poster text, p_backdrop text, p_sources jsonb)
returns table (url text, kind text)
language sql immutable security invoker set search_path = ''
as $$
  select image.url, image.kind
  from (
    select p_poster as url, 'poster'::text as kind
    union all select p_backdrop, 'backdrop'
    union all
    select season->>'poster', 'season'
    from jsonb_array_elements(coalesce(p_sources, '[]'::jsonb)) as source
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(source->'seasons') = 'array' then source->'seasons' else '[]'::jsonb end
    ) as season
  ) as image
  where image.url <> '/canal.jpg' and (image.url ~ '^https?://' or image.url ~ '^/[^/]');
$$;

revoke all on function public.catalog_artwork_entries(text, text, jsonb) from public, anon;
grant execute on function public.catalog_artwork_entries(text, text, jsonb) to authenticated;

-- An image that is in use must first be detached from its current title. The
-- removal RPC below does this atomically after explicit administrator approval.
drop policy if exists "Administrators remove unused catalog artwork" on public.catalog_artwork;
create policy "Administrators remove unused catalog artwork" on public.catalog_artwork
  for delete to authenticated using (
    exists (select 1 from public.catalog_admins where user_id = (select auth.uid()))
    and not exists (
      select 1 from public.catalog c
      cross join lateral public.catalog_artwork_entries(c.poster, c.backdrop, c.sources) image
      where c.id = catalog_artwork.catalog_id and image.url = catalog_artwork.url
    )
  );

create or replace function public.sync_catalog_artwork()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  insert into public.catalog_artwork (catalog_id, url, kind)
  select new.id, image.url, image.kind
  from public.catalog_artwork_entries(new.poster, new.backdrop, new.sources) as image
  on conflict (catalog_id, url) do nothing;
  return new;
end;
$$;

drop trigger if exists sync_catalog_artwork on public.catalog;
create trigger sync_catalog_artwork
after insert or update of poster, backdrop, sources on public.catalog
for each row execute function public.sync_catalog_artwork();

-- Populate the albums of the existing catalog without changing the live fichas.
insert into public.catalog_artwork (catalog_id, url, kind)
select c.id, image.url, image.kind
from public.catalog c
cross join lateral public.catalog_artwork_entries(c.poster, c.backdrop, c.sources) as image
on conflict (catalog_id, url) do nothing;

-- Create new content together with any images uploaded while its form was open.
-- The catalog and album are committed in the same database transaction.
create or replace function public.create_catalog_with_artwork(p_item jsonb, p_artwork jsonb)
returns public.catalog
language plpgsql security invoker set search_path = ''
as $$
declare created public.catalog;
begin
  insert into public.catalog (id, title, type, genre, description, summary, poster, backdrop,
    image_album, sources, featured, position, tagline, note)
  select x.id, x.title, x.type, x.genre, x.description, x.summary, x.poster, x.backdrop,
    x.image_album, x.sources, x.featured, x.position, x.tagline, x.note
  from jsonb_populate_record(null::public.catalog, p_item) as x
  returning * into created;

  insert into public.catalog_artwork as existing (catalog_id, url, viewer_url, kind)
  select created.id, image.url, coalesce(image.viewer_url, ''), image.kind
  from jsonb_to_recordset(coalesce(p_artwork, '[]'::jsonb)) as image(url text, viewer_url text, kind text)
  on conflict (catalog_id, url) do update
    set viewer_url = coalesce(nullif(excluded.viewer_url, ''), existing.viewer_url);

  return created;
end;
$$;

revoke all on function public.create_catalog_with_artwork(jsonb, jsonb) from public, anon;
grant execute on function public.create_catalog_with_artwork(jsonb, jsonb) to authenticated;

create or replace function public.remove_catalog_artwork(p_catalog_id text, p_url text, p_remove_references boolean,
  p_expected_sources jsonb default null, p_normalized_sources jsonb default null)
returns public.catalog
language plpgsql security invoker set search_path = ''
as $$
declare
  target public.catalog;
  in_use boolean;
  next_sources jsonb;
begin
  if not exists (select 1 from public.catalog_admins where user_id = (select auth.uid())) then
    raise exception 'Se requieren permisos de administrador.' using errcode = '42501';
  end if;
  if p_url is null or p_url = '' or p_url = '/canal.jpg' then
    raise exception 'La imagen del álbum no es válida.';
  end if;

  select * into target from public.catalog where id = p_catalog_id for update;
  if not found then raise exception 'El título no existe.'; end if;
  if p_normalized_sources is not null and target.sources is distinct from p_expected_sources then
    raise exception 'Las temporadas cambiaron durante la edición. Actualiza la ficha y vuelve a intentarlo.';
  end if;

  select exists (
    select 1 from public.catalog_artwork_entries(target.poster, target.backdrop, coalesce(p_normalized_sources, target.sources)) image
    where image.url = p_url
  ) into in_use;
  if in_use and not coalesce(p_remove_references, false) then
    raise exception 'La imagen está en uso en la ficha. Confirma que deseas retirarla también de ahí.';
  end if;

  if in_use then
    select coalesce(jsonb_agg(
      case when jsonb_typeof(source.value->'seasons') = 'array' then
        jsonb_set(source.value, '{seasons}', (
          select coalesce(jsonb_agg(
            case when season.value->>'poster' = p_url then
              jsonb_set(season.value, '{poster}', '""'::jsonb)
            else season.value end order by season.ordinality
          ), '[]'::jsonb)
          from jsonb_array_elements(source.value->'seasons') with ordinality as season(value, ordinality)
        ), false)
      else source.value end order by source.ordinality
    ), '[]'::jsonb) into next_sources
    from jsonb_array_elements(coalesce(p_normalized_sources, target.sources)) with ordinality as source(value, ordinality);

    update public.catalog set
      poster = case when poster = p_url then '/canal.jpg' else poster end,
      backdrop = case when backdrop = p_url then '' else backdrop end,
      sources = next_sources
    where id = p_catalog_id returning * into target;
  end if;

  delete from public.catalog_artwork where catalog_id = p_catalog_id and url = p_url;
  if exists (select 1 from public.catalog_artwork where catalog_id = p_catalog_id and url = p_url) then
    raise exception 'No se pudo eliminar la imagen del álbum.';
  end if;
  return target;
end;
$$;

revoke all on function public.remove_catalog_artwork(text, text, boolean, jsonb, jsonb) from public, anon;
grant execute on function public.remove_catalog_artwork(text, text, boolean, jsonb, jsonb) to authenticated;

commit;
