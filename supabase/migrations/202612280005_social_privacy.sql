-- Existing media remains in the same bucket; making it private avoids copying
-- objects or changing their stored paths. Old app versions cannot load it.
begin;
do $$
begin
  if exists (
    select 1 from pg_catalog.pg_policies
    where ((schemaname = 'public' and tablename = 'profiles'
            and policyname not in ('Profiles are visible to signed-in users', 'Visible social profiles'))
        or (schemaname = 'public' and tablename = 'posts'
            and policyname not in ('Signed-in users read posts unless blocked', 'Visible social posts'))
        or (schemaname = 'storage' and tablename = 'objects'
            and policyname <> 'Visible community media'))
      and cmd in ('SELECT', 'ALL') and permissive = 'PERMISSIVE'
  ) then raise exception 'Unexpected permissive read policy: review policies before enabling social privacy'; end if;
  if not exists (select 1 from storage.buckets where id = 'community-media') then
    raise exception 'Community media bucket is missing';
  end if;
end;
$$;
alter table public.profiles add column if not exists is_private boolean not null default false;

create or replace function public.social_limit_bio()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.bio is distinct from old.bio and char_length(new.bio) > 150 then
    raise exception 'Profile bio must be at most 150 characters';
  end if;
  return new;
end;
$$;
drop trigger if exists social_limit_bio on public.profiles;
create trigger social_limit_bio before update of bio on public.profiles
  for each row execute function public.social_limit_bio();

create table if not exists public.social_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);
alter table public.social_notifications drop constraint if exists social_notifications_kind_check;
alter table public.social_notifications add constraint social_notifications_kind_check
  check (kind in ('friend_request', 'follow_request', 'message', 'post'));
alter table public.social_follows enable row level security;
revoke all on public.social_follows from public, anon, authenticated;
grant select, delete on public.social_follows to authenticated;

create or replace function public.social_can_view(p_owner uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.profiles p where p.id = p_owner
    and (p.id = auth.uid() or (
      not exists (select 1 from public.user_blocks b
        where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = auth.uid()))
      and (not p.is_private or public.social_can_contact(p.id)
        or exists (select 1 from public.social_follows f
          where f.follower_id = auth.uid() and f.followed_id = p.id and f.status = 'accepted'))
    ))
  );
$$;
revoke all on function public.social_can_view(uuid) from public, anon;
grant execute on function public.social_can_view(uuid) to authenticated;

drop policy if exists "Participants view follows" on public.social_follows;
create policy "Participants view follows" on public.social_follows for select to authenticated
  using (follower_id = auth.uid() or followed_id = auth.uid());
drop policy if exists "Participants remove follows" on public.social_follows;
create policy "Participants remove follows" on public.social_follows for delete to authenticated
  using (follower_id = auth.uid() or followed_id = auth.uid());

create or replace function public.social_follow(p_target uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare result text;
begin
  if auth.uid() is null or p_target is null or p_target = auth.uid() then raise exception 'Invalid user'; end if;
  if exists (select 1 from public.user_blocks b where
    (b.blocker_id = auth.uid() and b.blocked_id = p_target) or
    (b.blocker_id = p_target and b.blocked_id = auth.uid())) then raise exception 'User unavailable'; end if;
  select case when p.is_private then 'pending' else 'accepted' end into result
    from public.profiles p where p.id = p_target;
  if not found then raise exception 'User not found'; end if;
  insert into public.social_follows(follower_id, followed_id, status)
    values(auth.uid(), p_target, result) on conflict do nothing;
  select status into result from public.social_follows where follower_id = auth.uid() and followed_id = p_target;
  return result;
end;
$$;

create or replace function public.social_approve_follow(p_follower uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  update public.social_follows set status = 'accepted'
  where follower_id = p_follower and followed_id = auth.uid() and status = 'pending'
    and not exists (select 1 from public.user_blocks b where
      (b.blocker_id = auth.uid() and b.blocked_id = p_follower) or
      (b.blocker_id = p_follower and b.blocked_id = auth.uid()));
  if not found then raise exception 'Follow request not found'; end if;
end;
$$;

create or replace function public.social_set_private(p_private boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or p_private is null then raise exception 'Invalid request'; end if;
  update public.profiles set is_private = p_private where id = auth.uid();
  if not found then raise exception 'Profile not found'; end if;
end;
$$;

create or replace function public.social_search(p_query text)
returns table (id uuid, username text, first_name text, last_name text, display_name text, is_private boolean)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.username, p.first_name, p.last_name, p.display_name, p.is_private
  from public.profiles p
  where auth.uid() is not null and char_length(p_query) between 2 and 24
    and p_query ~ '^[a-zA-Z0-9_]+$'
    and position(lower(p_query) in lower(p.username)) > 0
    and p.id <> auth.uid()
    and not exists (select 1 from public.user_blocks b where
      (b.blocker_id = auth.uid() and b.blocked_id = p.id) or
      (b.blocker_id = p.id and b.blocked_id = auth.uid()))
  order by p.username limit 20;
$$;

create or replace function public.social_follow_list()
returns table (follower_id uuid, followed_id uuid, status text, username text, first_name text, last_name text, display_name text)
language sql stable security definer set search_path = ''
as $$
  select f.follower_id, f.followed_id, f.status, p.username, p.first_name, p.last_name, p.display_name
  from public.social_follows f
  join public.profiles p on p.id = case when f.follower_id = auth.uid() then f.followed_id else f.follower_id end
  where auth.uid() is not null and (f.follower_id = auth.uid() or f.followed_id = auth.uid())
    and not exists (select 1 from public.user_blocks b where
      (b.blocker_id = auth.uid() and b.blocked_id = p.id) or
      (b.blocker_id = p.id and b.blocked_id = auth.uid()))
  order by f.created_at desc;
$$;

revoke all on function public.social_follow(uuid), public.social_approve_follow(uuid),
  public.social_set_private(boolean), public.social_search(text), public.social_follow_list() from public, anon;
grant execute on function public.social_follow(uuid), public.social_approve_follow(uuid),
  public.social_set_private(boolean), public.social_search(text), public.social_follow_list() to authenticated;

drop policy if exists "Profiles are visible to signed-in users" on public.profiles;
drop policy if exists "Visible social profiles" on public.profiles;
create policy "Visible social profiles" on public.profiles for select to authenticated
  using (public.social_can_view(id));
drop policy if exists "Signed-in users read posts unless blocked" on public.posts;
drop policy if exists "Visible social posts" on public.posts;
create policy "Visible social posts" on public.posts for select to authenticated
  using (public.social_can_view(author_id));

-- A security definer keeps the object check independent of storage RLS.
create or replace function public.social_can_read_media(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and (
    split_part(p_name, '/', 1) = auth.uid()::text
    or exists (
      select 1 from public.posts p
      where split_part(p_name, '/', 1) = p.author_id::text
        and p.image_url = 'https://rwloomhfuxihcekhpatk.supabase.co/storage/v1/object/public/community-media/' || p_name
        and public.social_can_view(p.author_id)
    )
    or exists (
      select 1 from public.profiles p
      where split_part(p_name, '/', 1) = p.id::text
        and p.avatar_url = 'https://rwloomhfuxihcekhpatk.supabase.co/storage/v1/object/public/community-media/' || p_name
        and public.social_can_view(p.id)
    )
  );
$$;
revoke all on function public.social_can_read_media(text) from public, anon;
grant execute on function public.social_can_read_media(text) to authenticated;
update storage.buckets set public = false where id = 'community-media';
drop policy if exists "Visible community media" on storage.objects;
create policy "Visible community media" on storage.objects for select to authenticated
  using (bucket_id = 'community-media' and public.social_can_read_media(name));

create or replace function public.notify_social_activity()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'friendships' then
    insert into public.social_notifications (recipient_id, actor_id, kind)
    values (new.recipient_id, new.requester_id, 'friend_request');
  elsif tg_table_name = 'direct_messages' then
    insert into public.social_notifications (recipient_id, actor_id, kind)
    values (new.recipient_id, new.sender_id, 'message');
  elsif tg_table_name = 'social_follows' then
    if new.status = 'pending' then
      insert into public.social_notifications (recipient_id, actor_id, kind)
      values (new.followed_id, new.follower_id, 'follow_request');
    end if;
  elsif tg_table_name = 'posts' then
    insert into public.social_notifications (recipient_id, actor_id, kind)
    select candidates.user_id, new.author_id, 'post'
    from (
      select case when f.requester_id = new.author_id then f.recipient_id else f.requester_id end as user_id
      from public.friendships f where f.status = 'accepted'
        and (f.requester_id = new.author_id or f.recipient_id = new.author_id)
      union
      select f.follower_id from public.social_follows f
      where f.followed_id = new.author_id and f.status = 'accepted'
    ) candidates
    where not exists (select 1 from public.user_blocks b where
      (b.blocker_id = new.author_id and b.blocked_id = candidates.user_id) or
      (b.blocker_id = candidates.user_id and b.blocked_id = new.author_id));
  end if;
  return new;
end;
$$;
drop trigger if exists social_notify_follow on public.social_follows;
create trigger social_notify_follow after insert on public.social_follows
  for each row execute function public.notify_social_activity();

create or replace function public.social_block_cleanup()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.friendships where (requester_id = new.blocker_id and recipient_id = new.blocked_id)
    or (requester_id = new.blocked_id and recipient_id = new.blocker_id);
  delete from public.social_follows where (follower_id = new.blocker_id and followed_id = new.blocked_id)
    or (follower_id = new.blocked_id and followed_id = new.blocker_id);
  return new;
end;
$$;
commit;
