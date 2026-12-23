begin;

create table if not exists public.catalog (
  id text primary key,
  title text not null,
  type text not null check (type in ('serie', 'pelicula')),
  genre text not null,
  description text not null default '',
  summary text not null default '',
  poster text not null,
  backdrop text not null default '',
  image_album text not null default '',
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  featured boolean not null default false,
  position integer not null default 0,
  tagline text not null default '',
  note text not null default ''
);

alter table public.catalog add column if not exists image_album text not null default '';

create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  catalog_id text not null references public.catalog(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, catalog_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  catalog_id text references public.catalog(id) on delete set null,
  message text not null check (char_length(btrim(message)) between 5 and 2000),
  created_at timestamptz not null default now()
);

alter table public.catalog enable row level security;
alter table public.favorites enable row level security;
alter table public.reports enable row level security;

revoke all on public.catalog, public.favorites, public.reports from anon, authenticated;
grant select on public.catalog to anon, authenticated;
grant select, insert, delete on public.favorites to authenticated;
grant insert on public.reports to authenticated;

drop policy if exists "Public catalog" on public.catalog;
create policy "Public catalog" on public.catalog for select to anon, authenticated using (true);

drop policy if exists "Read own favorites" on public.favorites;
create policy "Read own favorites" on public.favorites for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Insert own favorites" on public.favorites;
create policy "Insert own favorites" on public.favorites for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Delete own favorites" on public.favorites;
create policy "Delete own favorites" on public.favorites for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Submit own reports" on public.reports;
create policy "Submit own reports" on public.reports for insert to authenticated with check ((select auth.uid()) = user_id);

commit;
