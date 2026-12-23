begin;

alter table public.catalog_artwork
  add column if not exists origin_url text not null default '',
  add column if not exists credit jsonb not null default '{}'::jsonb
    check (jsonb_typeof(credit) = 'object');

alter table public.catalog_artwork
  drop constraint if exists catalog_artwork_origin_url_check;

alter table public.catalog_artwork
  add constraint catalog_artwork_origin_url_check
    check (origin_url = '' or origin_url ~ '^https://(static\.tvmaze\.com/uploads/images/|upload\.wikimedia\.org/wikipedia/commons/|assets\.fanart\.tv/fanart/)');

-- One association per external image within the same album.
create unique index if not exists catalog_artwork_origin_key
on public.catalog_artwork (catalog_id, origin_url)
where origin_url <> '';

grant update (origin_url, credit) on public.catalog_artwork to authenticated;

-- The existing creation RPC also registers images imported into new drafts,
-- including the attribution data, in the same transaction.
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

  insert into public.catalog_artwork as existing (catalog_id, url, viewer_url, kind, origin_url, credit)
  select created.id, image.url, coalesce(image.viewer_url, ''), image.kind,
    coalesce(image.origin_url, ''), coalesce(image.credit, '{}'::jsonb)
  from jsonb_to_recordset(coalesce(p_artwork, '[]'::jsonb))
    as image(url text, viewer_url text, kind text, origin_url text, credit jsonb)
  on conflict (catalog_id, url) do update
    set viewer_url = coalesce(nullif(excluded.viewer_url, ''), existing.viewer_url),
        origin_url = coalesce(nullif(excluded.origin_url, ''), existing.origin_url),
        credit = case when excluded.credit = '{}'::jsonb then existing.credit else excluded.credit end;

  return created;
end;
$$;

revoke all on function public.create_catalog_with_artwork(jsonb, jsonb) from public, anon;
grant execute on function public.create_catalog_with_artwork(jsonb, jsonb) to authenticated;

-- Public fichas expose the attribution for images currently displayed,
-- while the rest of each album remains accessible only to administrators.
create or replace function public.catalog_artwork_credits(p_catalog_id text)
returns table (url text, kind text, credit jsonb)
language sql stable security definer set search_path = ''
as $$
  select a.url, a.kind, a.credit
  from public.catalog_artwork a
  join public.catalog c on c.id = a.catalog_id
  where c.id = p_catalog_id and a.credit <> '{}'::jsonb
    and exists (
      select 1 from public.catalog_artwork_entries(c.poster, c.backdrop, c.sources) image
      where image.url = a.url
    )
  order by a.kind, a.created_at;
$$;

revoke all on function public.catalog_artwork_credits(text) from public;
grant execute on function public.catalog_artwork_credits(text) to anon, authenticated;

commit;
