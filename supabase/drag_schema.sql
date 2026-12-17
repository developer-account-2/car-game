-- Drag Race online backend (Supabase). Safe to run more than once.

create table if not exists public.players (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (name ~ '^[A-Za-z0-9_]{3,16}$'),
  car text,
  last_seen timestamptz not null default now()
);
create unique index if not exists players_name_lower on public.players (lower(name));

create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.players (id) on delete cascade,
  to_id uuid not null references public.players (id) on delete cascade,
  from_car text,
  to_car text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  start_at timestamptz,
  seed int not null default floor(random() * 1000000000)::int,
  created_at timestamptz not null default now(),
  check (from_id <> to_id)
);
create index if not exists challenges_to on public.challenges (to_id, status);

create table if not exists public.results (
  match_id uuid not null references public.challenges (id) on delete cascade,
  player_id uuid not null default auth.uid() references public.players (id) on delete cascade,
  et real,
  trap real,
  rt real,
  jump boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (match_id, player_id)
);

alter table public.players enable row level security;
alter table public.challenges enable row level security;
alter table public.results enable row level security;

drop policy if exists players_read on public.players;
create policy players_read on public.players for select to authenticated using (true);
drop policy if exists players_insert on public.players;
create policy players_insert on public.players for insert to authenticated with check (id = auth.uid());
drop policy if exists players_update on public.players;
create policy players_update on public.players for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists challenges_read on public.challenges;
create policy challenges_read on public.challenges for select to authenticated using (auth.uid() in (from_id, to_id));
drop policy if exists challenges_insert on public.challenges;
create policy challenges_insert on public.challenges for insert to authenticated
  with check (from_id = auth.uid() and status = 'pending' and start_at is null);

drop policy if exists results_read on public.results;
create policy results_read on public.results for select to authenticated
  using (exists (select 1 from public.challenges c where c.id = match_id and auth.uid() in (c.from_id, c.to_id)));
drop policy if exists results_insert on public.results;
create policy results_insert on public.results for insert to authenticated
  with check (player_id = auth.uid() and exists (
    select 1 from public.challenges c where c.id = match_id and c.status = 'accepted' and auth.uid() in (c.from_id, c.to_id)));

-- The challenged player answers; the server sets the shared start time.
create or replace function public.respond_challenge(cid uuid, accept boolean, car text default null)
returns public.challenges language plpgsql security definer set search_path = public as $$
declare c public.challenges;
begin
  update public.challenges
     set status = case when accept then 'accepted' else 'declined' end,
         to_car = coalesce(car, to_car),
         start_at = case when accept then now() + interval '6 seconds' else null end
   where id = cid and to_id = auth.uid() and status = 'pending'
     and created_at > now() - interval '2 minutes'
  returning * into c;
  if c.id is null then raise exception 'challenge not found or expired'; end if;
  return c;
end $$;

-- The challenger can withdraw a pending challenge.
create or replace function public.cancel_challenge(cid uuid)
returns void language sql security definer set search_path = public as $$
  update public.challenges set status = 'cancelled'
   where id = cid and from_id = auth.uid() and status = 'pending';
$$;

revoke all on function public.respond_challenge(uuid, boolean, text) from public, anon;
revoke all on function public.cancel_challenge(uuid) from public, anon;
grant execute on function public.respond_challenge(uuid, boolean, text) to authenticated;
grant execute on function public.cancel_challenge(uuid) to authenticated;

-- Live updates for challenges (incoming / accepted).
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'challenges') then
    alter publication supabase_realtime add table public.challenges;
  end if;
end $$;

-- Table privileges (row level security above decides which rows).
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.players to authenticated;
grant select, insert on public.challenges to authenticated;
grant select, insert on public.results to authenticated;

-- Server clock, so both phones agree on the start time.
create or replace function public.server_now() returns timestamptz language sql stable as $$ select now() $$;
grant execute on function public.server_now() to anon, authenticated;

-- Play Store data deletion: a player can erase their own online profile.
-- Deleting the anonymous auth user cascades to players, challenges, results.
create or replace function public.delete_my_data() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;
