alter table public.profiles
  add column if not exists first_name text not null default '' check (char_length(first_name) <= 48),
  add column if not exists last_name text not null default '' check (char_length(last_name) <= 48),
  add column if not exists name_confirmed boolean not null default false;

update public.profiles
set first_name = coalesce(nullif(split_part(trim(display_name), ' ', 1), ''), ''),
    last_name = case
      when position(' ' in trim(display_name)) > 0
        then trim(substr(trim(display_name), position(' ' in trim(display_name)) + 1))
      else ''
    end,
    name_confirmed = trim(display_name) <> '';

create or replace function public.create_fitrehber_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_name text;
  requested_first text;
  requested_last text;
begin
  base_name := lower(regexp_replace(coalesce(split_part(new.email, '@', 1), 'user'), '[^a-z0-9_]', '', 'g'));
  if char_length(base_name) < 3 then base_name := 'user'; end if;
  requested_first := btrim(coalesce(new.raw_user_meta_data ->> 'first_name', ''));
  requested_last := btrim(coalesce(new.raw_user_meta_data ->> 'last_name', ''));
  if char_length(requested_first) > 48 or char_length(requested_last) > 48 then
    raise exception 'Profile names must be at most 48 characters';
  end if;

  insert into public.profiles (id, username, display_name, first_name, last_name, name_confirmed)
  values (
    new.id,
    substr(base_name, 1, 15) || '_' || substr(replace(new.id::text, '-', ''), 1, 6),
    concat_ws(' ', nullif(requested_first, ''), nullif(requested_last, '')),
    requested_first,
    requested_last,
    requested_first <> ''
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop function if exists public.update_own_profile(text, text, text, text);
create or replace function public.update_own_profile(
  p_first_name text,
  p_last_name text,
  p_username text,
  p_bio text,
  p_avatar_url text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cleaned_first text;
  cleaned_last text;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  cleaned_first := btrim(coalesce(p_first_name, ''));
  cleaned_last := btrim(coalesce(p_last_name, ''));
  if cleaned_first = '' then raise exception 'First name is required'; end if;
  if char_length(cleaned_first) > 48 or char_length(cleaned_last) > 48 then
    raise exception 'Profile names must be at most 48 characters';
  end if;

  update public.profiles
  set first_name = cleaned_first,
      last_name = cleaned_last,
      display_name = concat_ws(' ', cleaned_first, nullif(cleaned_last, '')),
      name_confirmed = true,
      username = p_username,
      bio = p_bio,
      avatar_url = p_avatar_url
  where id = auth.uid();
  if not found then raise exception 'Profile not found'; end if;
end;
$$;

create table if not exists public.nearby_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  latitude numeric(5, 2) not null check (latitude between -90 and 90),
  longitude numeric(5, 2) not null check (longitude between -180 and 180),
  updated_at timestamptz not null default now()
);
alter table public.nearby_presence enable row level security;
revoke all on public.nearby_presence from anon, authenticated;

create or replace function public.nearby_status()
returns boolean
language sql
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.nearby_presence where user_id = auth.uid()
  );
$$;

create or replace function public.set_nearby_location(
  p_latitude double precision,
  p_longitude double precision
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if not exists (
    select 1 from public.profiles where id = auth.uid() and name_confirmed
  ) then raise exception 'Complete your profile name first'; end if;
  if p_latitude is null or p_longitude is null
    or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    raise exception 'Invalid location';
  end if;

  insert into public.nearby_presence (user_id, latitude, longitude, updated_at)
  values (auth.uid(), round(p_latitude::numeric, 2), round(p_longitude::numeric, 2), now())
  on conflict (user_id) do update
  set latitude = excluded.latitude,
      longitude = excluded.longitude,
      updated_at = excluded.updated_at;
end;
$$;

create or replace function public.clear_nearby_location()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  delete from public.nearby_presence where user_id = auth.uid();
end;
$$;

create or replace function public.nearby_people()
returns table (
  user_id uuid,
  first_name text,
  last_name text,
  username text,
  avatar_url text,
  distance_km numeric,
  updated_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  with own as (
    select latitude, longitude
    from public.nearby_presence
    where user_id = auth.uid()
      and updated_at > now() - interval '1 hour'
  ),
  distances as (
    select
      p.id,
      p.first_name,
      p.last_name,
      p.username,
      p.avatar_url,
      n.updated_at,
      6371.0 * 2.0 * asin(sqrt(least(1.0, greatest(0.0,
        power(sin(radians((n.latitude - o.latitude)::double precision / 2.0)), 2) +
        cos(radians(o.latitude::double precision)) *
        cos(radians(n.latitude::double precision)) *
        power(sin(radians((n.longitude - o.longitude)::double precision / 2.0)), 2)
      )))) as distance
    from own o
    join public.nearby_presence n
      on n.user_id <> auth.uid()
      and n.updated_at > now() - interval '1 hour'
    join public.profiles p on p.id = n.user_id and p.name_confirmed
  )
  select
    d.id,
    d.first_name,
    d.last_name,
    d.username,
    d.avatar_url,
    round(d.distance::numeric, 1),
    d.updated_at
  from distances d
  where d.distance <= 50
  order by d.distance
  limit 100;
$$;

revoke all on function public.update_own_profile(text, text, text, text, text) from public, anon;
revoke all on function public.nearby_status() from public, anon;
revoke all on function public.set_nearby_location(double precision, double precision) from public, anon;
revoke all on function public.clear_nearby_location() from public, anon;
revoke all on function public.nearby_people() from public, anon;
grant execute on function public.update_own_profile(text, text, text, text, text) to authenticated;
grant execute on function public.nearby_status() to authenticated;
grant execute on function public.set_nearby_location(double precision, double precision) to authenticated;
grant execute on function public.clear_nearby_location() to authenticated;
grant execute on function public.nearby_people() to authenticated;
