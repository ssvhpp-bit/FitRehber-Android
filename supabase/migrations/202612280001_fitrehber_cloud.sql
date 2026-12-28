create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  display_name text not null default '' check (char_length(display_name) <= 48),
  bio text not null default '' check (char_length(bio) <= 240),
  avatar_url text check (
    avatar_url is null or (
      char_length(avatar_url) <= 2048 and
      avatar_url like 'https://rwloomhfuxihcekhpatk.supabase.co/storage/v1/object/public/community-media/%'
    )
  ),
  is_coach boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  image_url text check (
    image_url is null or (
      char_length(image_url) <= 2048 and
      image_url like 'https://rwloomhfuxihcekhpatk.supabase.co/storage/v1/object/public/community-media/%'
    )
  ),
  created_at timestamptz not null default now(),
  check (char_length(body) > 0 or image_url is not null)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'profile')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.coach_invites (
  code text primary key,
  coach_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  used_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.coach_links (
  coach_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  share_measurements boolean not null default false,
  share_workouts boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (coach_id, client_id),
  check (coach_id <> client_id)
);

create table if not exists public.program_proposals (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  program jsonb not null,
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);

create table if not exists public.shared_measurements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  measurement_date date not null,
  measurement_values jsonb not null
);

create table if not exists public.shared_workouts (
  client_id uuid not null references public.profiles(id) on delete cascade,
  workout_date timestamptz not null,
  workout jsonb not null,
  primary key (client_id, workout_date)
);

create or replace function public.create_fitrehber_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_name text;
begin
  base_name := lower(regexp_replace(coalesce(split_part(new.email, '@', 1), 'user'), '[^a-z0-9_]', '', 'g'));
  if char_length(base_name) < 3 then base_name := 'user'; end if;
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    substr(base_name, 1, 15) || '_' || substr(replace(new.id::text, '-', ''), 1, 6),
    ''
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists fitrehber_profile_after_signup on auth.users;
create trigger fitrehber_profile_after_signup
  after insert on auth.users
  for each row execute function public.create_fitrehber_profile();

create index if not exists posts_created_at_idx on public.posts (created_at desc);
create index if not exists comments_post_created_idx on public.comments (post_id, created_at);
create index if not exists proposals_client_created_idx on public.program_proposals (client_id, created_at desc);
create index if not exists proposals_coach_created_idx on public.program_proposals (coach_id, created_at desc);

create or replace function public.create_coach_invite()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite_code text;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_coach
  ) then
    raise exception 'Coach access required';
  end if;

  invite_code := upper(substr(encode(extensions.gen_random_bytes(8), 'hex'), 1, 12));
  insert into public.coach_invites (code, coach_id, expires_at)
  values (invite_code, auth.uid(), now() + interval '7 days');
  return invite_code;
end;
$$;

create or replace function public.redeem_coach_invite(invite_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite public.coach_invites%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select * into invite
  from public.coach_invites i
  where i.code = upper(trim(invite_code))
    and i.used_by is null
    and i.expires_at > now()
  for update;
  if not found then raise exception 'Invite code is invalid or expired'; end if;
  if invite.coach_id = auth.uid() then raise exception 'Cannot connect to yourself'; end if;
  if not exists (select 1 from public.profiles p where p.id = invite.coach_id and p.is_coach) then
    raise exception 'Coach account is unavailable';
  end if;

  insert into public.coach_links (coach_id, client_id)
  values (invite.coach_id, auth.uid())
  on conflict do nothing;
  update public.coach_invites set used_by = auth.uid() where code = invite.code;
end;
$$;

create or replace function public.set_coach_sharing(
  coach_user_id uuid,
  measurements boolean default null,
  workouts boolean default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  update public.coach_links
  set share_measurements = coalesce(measurements, share_measurements),
      share_workouts = coalesce(workouts, share_workouts)
  where coach_id = coach_user_id and client_id = auth.uid();
  if not found then raise exception 'Coach connection not found'; end if;
end;
$$;

create or replace function public.decide_program_proposal(
  proposal_id uuid,
  decision text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if decision not in ('accepted', 'declined') then raise exception 'Invalid decision'; end if;
  update public.program_proposals
  set status = decision
  where id = proposal_id and client_id = auth.uid() and status = 'pending';
  if not found then raise exception 'Pending proposal not found'; end if;
end;
$$;

create or replace function public.update_own_profile(
  p_username text,
  p_display_name text,
  p_bio text,
  p_avatar_url text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  update public.profiles
  set username = p_username,
      display_name = p_display_name,
      bio = p_bio,
      avatar_url = p_avatar_url
  where id = auth.uid();
  if not found then raise exception 'Profile not found'; end if;
end;
$$;

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.user_blocks enable row level security;
alter table public.content_reports enable row level security;
alter table public.coach_invites enable row level security;
alter table public.coach_links enable row level security;
alter table public.program_proposals enable row level security;
alter table public.shared_measurements enable row level security;
alter table public.shared_workouts enable row level security;

revoke all on public.profiles, public.posts, public.comments, public.user_blocks,
  public.content_reports, public.coach_invites, public.coach_links,
  public.program_proposals, public.shared_measurements, public.shared_workouts
  from anon, authenticated;
grant select on public.profiles, public.posts, public.comments,
  public.user_blocks, public.coach_links, public.program_proposals, public.shared_measurements,
  public.shared_workouts to authenticated;
grant insert, delete on public.posts, public.comments, public.user_blocks,
  public.content_reports to authenticated;
grant update (share_measurements, share_workouts) on public.coach_links to authenticated;
grant insert on public.program_proposals, public.shared_measurements,
  public.shared_workouts to authenticated;
grant update (measurement_values) on public.shared_measurements to authenticated;
grant update (workout) on public.shared_workouts to authenticated;
grant delete on public.program_proposals, public.shared_measurements,
  public.shared_workouts to authenticated;
grant execute on function public.create_coach_invite() to authenticated;
grant execute on function public.redeem_coach_invite(text) to authenticated;
grant execute on function public.set_coach_sharing(uuid, boolean, boolean) to authenticated;
grant execute on function public.decide_program_proposal(uuid, text) to authenticated;
grant execute on function public.update_own_profile(text, text, text, text) to authenticated;
revoke all on function public.create_coach_invite() from public, anon;
revoke all on function public.redeem_coach_invite(text) from public, anon;
revoke all on function public.set_coach_sharing(uuid, boolean, boolean) from public, anon;
revoke all on function public.decide_program_proposal(uuid, text) from public, anon;
revoke all on function public.update_own_profile(text, text, text, text) from public, anon;

create policy "Profiles are visible to signed-in users"
  on public.profiles for select to authenticated using (true);
create policy "Signed-in users read posts unless blocked"
  on public.posts for select to authenticated using (
    not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = posts.author_id)
         or (b.blocker_id = posts.author_id and b.blocked_id = auth.uid())
    )
  );
create policy "Users publish their own posts"
  on public.posts for insert to authenticated with check (author_id = auth.uid());
create policy "Users edit their own posts"
  on public.posts for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "Users remove their own posts"
  on public.posts for delete to authenticated using (author_id = auth.uid());

create policy "Signed-in users read comments unless blocked"
  on public.comments for select to authenticated using (
    exists (
      select 1 from public.posts p
      where p.id = comments.post_id
        and not exists (
          select 1 from public.user_blocks b
          where (b.blocker_id = auth.uid() and b.blocked_id = p.author_id)
             or (b.blocker_id = p.author_id and b.blocked_id = auth.uid())
        )
    )
  );
create policy "Users comment as themselves"
  on public.comments for insert to authenticated with check (
    author_id = auth.uid() and exists (
      select 1 from public.posts p
      where p.id = post_id
        and not exists (
          select 1 from public.user_blocks b
          where (b.blocker_id = auth.uid() and b.blocked_id = p.author_id)
             or (b.blocker_id = p.author_id and b.blocked_id = auth.uid())
        )
    )
  );
create policy "Users remove their own comments"
  on public.comments for delete to authenticated using (author_id = auth.uid());

create policy "Users view their own blocks"
  on public.user_blocks for select to authenticated using (
    blocker_id = auth.uid() or blocked_id = auth.uid()
  );
create policy "Users block accounts"
  on public.user_blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy "Users unblock accounts"
  on public.user_blocks for delete to authenticated using (blocker_id = auth.uid());

create policy "Users submit reports"
  on public.content_reports for insert to authenticated with check (reporter_id = auth.uid());

create policy "Connected users view coach links"
  on public.coach_links for select to authenticated using (
    coach_id = auth.uid() or client_id = auth.uid()
  );
create policy "Clients control their own sharing"
  on public.coach_links for update to authenticated using (client_id = auth.uid())
  with check (client_id = auth.uid());

create policy "Coaches create proposals for linked clients"
  on public.program_proposals for insert to authenticated with check (
    coach_id = auth.uid() and exists (
      select 1 from public.coach_links l
      where l.coach_id = auth.uid() and l.client_id = program_proposals.client_id
    )
  );
create policy "Coach and client view proposals"
  on public.program_proposals for select to authenticated using (
    coach_id = auth.uid() or client_id = auth.uid()
  );
create policy "Either side removes proposals"
  on public.program_proposals for delete to authenticated using (
    coach_id = auth.uid() or client_id = auth.uid()
  );

create policy "Clients manage their measurement shares"
  on public.shared_measurements for all to authenticated
  using (client_id = auth.uid())
  with check (
    client_id = auth.uid() and exists (
      select 1 from public.coach_links l
      where l.client_id = auth.uid() and l.share_measurements
    )
  );
create policy "Clients update their measurement shares"
  on public.shared_measurements for update to authenticated
  using (client_id = auth.uid())
  with check (
    client_id = auth.uid() and exists (
      select 1 from public.coach_links l
      where l.client_id = auth.uid() and l.share_measurements
    )
  );
create policy "Coaches read opted-in measurements"
  on public.shared_measurements for select to authenticated using (
    exists (
      select 1 from public.coach_links l
      where l.coach_id = auth.uid() and l.client_id = shared_measurements.client_id
        and l.share_measurements
    )
  );

create policy "Clients manage their workout shares"
  on public.shared_workouts for all to authenticated
  using (client_id = auth.uid())
  with check (
    client_id = auth.uid() and exists (
      select 1 from public.coach_links l
      where l.client_id = auth.uid() and l.share_workouts
    )
  );
create policy "Clients update their workout shares"
  on public.shared_workouts for update to authenticated
  using (client_id = auth.uid())
  with check (
    client_id = auth.uid() and exists (
      select 1 from public.coach_links l
      where l.client_id = auth.uid() and l.share_workouts
    )
  );
create policy "Coaches read opted-in workouts"
  on public.shared_workouts for select to authenticated using (
    exists (
      select 1 from public.coach_links l
      where l.coach_id = auth.uid() and l.client_id = shared_workouts.client_id
        and l.share_workouts
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-media', 'community-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Signed-in users upload their own community media"
  on storage.objects for insert to authenticated with check (
    bucket_id = 'community-media' and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users replace their own community media"
  on storage.objects for update to authenticated using (
    bucket_id = 'community-media' and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'community-media' and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users delete their own community media"
  on storage.objects for delete to authenticated using (
    bucket_id = 'community-media' and (storage.foldername(name))[1] = auth.uid()::text
  );
