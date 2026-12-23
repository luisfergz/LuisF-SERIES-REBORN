begin;

alter table public.catalog add column if not exists image_album text not null default '';
grant update (image_album) on public.catalog to authenticated;

commit;
