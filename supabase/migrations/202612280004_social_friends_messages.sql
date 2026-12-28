create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester_id <> recipient_id)
);
create unique index if not exists friendships_pair_idx
  on public.friendships (least(requester_id, recipient_id), greatest(requester_id, recipient_id));

create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index if not exists direct_messages_sender_recipient_idx
  on public.direct_messages (sender_id, recipient_id, created_at desc);
create index if not exists direct_messages_recipient_sender_idx
  on public.direct_messages (recipient_id, sender_id, created_at desc);

create or replace function public.social_can_contact(other_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null and other_id <> auth.uid()
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.requester_id = auth.uid() and f.recipient_id = other_id)
          or (f.recipient_id = auth.uid() and f.requester_id = other_id))
    )
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = other_id)
         or (b.blocker_id = other_id and b.blocked_id = auth.uid())
    );
$$;
revoke all on function public.social_can_contact(uuid) from public, anon;
grant execute on function public.social_can_contact(uuid) to authenticated;

alter table public.friendships enable row level security;
alter table public.direct_messages enable row level security;
revoke all on public.friendships, public.direct_messages from anon, authenticated;
grant select, insert, delete on public.friendships to authenticated;
grant update (status) on public.friendships to authenticated;
grant select, insert, delete on public.direct_messages to authenticated;

drop policy if exists "Participants view friendships" on public.friendships;
create policy "Participants view friendships" on public.friendships
  for select to authenticated using (requester_id = auth.uid() or recipient_id = auth.uid());
drop policy if exists "Users request friendship" on public.friendships;
create policy "Users request friendship" on public.friendships
  for insert to authenticated with check (
    requester_id = auth.uid() and status = 'pending'
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = recipient_id)
         or (b.blocker_id = recipient_id and b.blocked_id = auth.uid())
    )
  );
drop policy if exists "Recipients accept friendship" on public.friendships;
create policy "Recipients accept friendship" on public.friendships
  for update to authenticated using (recipient_id = auth.uid() and status = 'pending')
  with check (
    recipient_id = auth.uid() and status = 'accepted'
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = requester_id)
         or (b.blocker_id = requester_id and b.blocked_id = auth.uid())
    )
  );
drop policy if exists "Participants remove friendships" on public.friendships;
create policy "Participants remove friendships" on public.friendships
  for delete to authenticated using (requester_id = auth.uid() or recipient_id = auth.uid());

drop policy if exists "Friends view messages" on public.direct_messages;
create policy "Friends view messages" on public.direct_messages
  for select to authenticated using (
    (sender_id = auth.uid() and public.social_can_contact(recipient_id))
    or (recipient_id = auth.uid() and public.social_can_contact(sender_id))
  );
drop policy if exists "Friends send messages" on public.direct_messages;
create policy "Friends send messages" on public.direct_messages
  for insert to authenticated with check (
    sender_id = auth.uid() and public.social_can_contact(recipient_id)
  );
drop policy if exists "Senders delete messages" on public.direct_messages;
create policy "Senders delete messages" on public.direct_messages
  for delete to authenticated using (sender_id = auth.uid());

create or replace function public.accept_friend_request(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.friendships set status = 'accepted'
  where id = p_id and recipient_id = auth.uid() and status = 'pending';
  if not found then raise exception 'Friend request not found'; end if;
end;
$$;
revoke all on function public.accept_friend_request(uuid) from public, anon;
grant execute on function public.accept_friend_request(uuid) to authenticated;

create table if not exists public.social_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  last_seen timestamptz not null default now()
);
alter table public.social_presence enable row level security;
revoke all on public.social_presence from public, anon, authenticated;
grant select, delete on public.social_presence to authenticated;
drop policy if exists "Friends view presence" on public.social_presence;
create policy "Friends view presence" on public.social_presence
  for select to authenticated using (user_id = auth.uid() or public.social_can_contact(user_id));
drop policy if exists "Users clear their presence" on public.social_presence;
create policy "Users clear their presence" on public.social_presence
  for delete to authenticated using (user_id = auth.uid());

create or replace function public.social_heartbeat()
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  insert into public.social_presence (user_id, last_seen) values (auth.uid(), now())
  on conflict (user_id) do update set last_seen = excluded.last_seen;
end;
$$;
revoke all on function public.social_heartbeat() from public, anon;
grant execute on function public.social_heartbeat() to authenticated;

create table if not exists public.social_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('friend_request', 'message', 'post')),
  created_at timestamptz not null default now()
);
create index if not exists social_notifications_recipient_idx
  on public.social_notifications (recipient_id, created_at desc);
alter table public.social_notifications enable row level security;
revoke all on public.social_notifications from public, anon, authenticated;
grant select, delete on public.social_notifications to authenticated;
drop policy if exists "Users view their notifications" on public.social_notifications;
create policy "Users view their notifications" on public.social_notifications
  for select to authenticated using (
    recipient_id = auth.uid()
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = actor_id)
         or (b.blocker_id = actor_id and b.blocked_id = auth.uid())
    )
  );
drop policy if exists "Users remove their notifications" on public.social_notifications;
create policy "Users remove their notifications" on public.social_notifications
  for delete to authenticated using (recipient_id = auth.uid());

create or replace function public.notify_social_activity()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'friendships' then
    insert into public.social_notifications (recipient_id, actor_id, kind)
    values (new.recipient_id, new.requester_id, 'friend_request');
  elsif tg_table_name = 'direct_messages' then
    insert into public.social_notifications (recipient_id, actor_id, kind)
    values (new.recipient_id, new.sender_id, 'message');
  elsif tg_table_name = 'posts' then
    insert into public.social_notifications (recipient_id, actor_id, kind)
    select case when f.requester_id = new.author_id then f.recipient_id else f.requester_id end,
           new.author_id, 'post'
    from public.friendships f
    where f.status = 'accepted'
      and (f.requester_id = new.author_id or f.recipient_id = new.author_id)
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = f.requester_id and b.blocked_id = f.recipient_id)
           or (b.blocker_id = f.recipient_id and b.blocked_id = f.requester_id)
      );
  end if;
  return new;
end;
$$;
revoke all on function public.notify_social_activity() from public, anon, authenticated;
drop trigger if exists social_notify_request on public.friendships;
create trigger social_notify_request after insert on public.friendships
  for each row execute function public.notify_social_activity();
drop trigger if exists social_notify_message on public.direct_messages;
create trigger social_notify_message after insert on public.direct_messages
  for each row execute function public.notify_social_activity();
drop trigger if exists social_notify_post on public.posts;
create trigger social_notify_post after insert on public.posts
  for each row execute function public.notify_social_activity();

create or replace function public.social_block_cleanup()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.friendships
  where (requester_id = new.blocker_id and recipient_id = new.blocked_id)
     or (requester_id = new.blocked_id and recipient_id = new.blocker_id);
  return new;
end;
$$;
revoke all on function public.social_block_cleanup() from public, anon, authenticated;
drop trigger if exists social_cleanup_block on public.user_blocks;
create trigger social_cleanup_block after insert on public.user_blocks
  for each row execute function public.social_block_cleanup();
