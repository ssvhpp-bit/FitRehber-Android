begin;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'posts' and column_name = 'visibility'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'posts' and column_name = 'comments_enabled'
  ) then
    raise exception 'Apply 202612280006_social_feed_options.sql before this migration';
  end if;
end;
$$;

alter table public.social_notifications drop constraint if exists social_notifications_kind_check;
alter table public.social_notifications add constraint social_notifications_kind_check
  check (kind in ('friend_request', 'follow_request', 'message', 'message_request', 'mention', 'post'));

create table if not exists public.social_message_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create unique index if not exists social_message_requests_pending_pair_idx
  on public.social_message_requests (sender_id, recipient_id) where status = 'pending';
create index if not exists social_message_requests_participants_idx
  on public.social_message_requests (recipient_id, status, created_at desc);
alter table public.social_message_requests enable row level security;
revoke all on public.social_message_requests from public, anon, authenticated;
grant select on public.social_message_requests to authenticated;
drop policy if exists "Participants view message requests" on public.social_message_requests;
create policy "Participants view message requests" on public.social_message_requests
  for select to authenticated using (
    (sender_id = auth.uid() or recipient_id = auth.uid())
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = sender_id and b.blocked_id = recipient_id)
         or (b.blocker_id = recipient_id and b.blocked_id = sender_id)
    )
  );

create or replace function public.social_notification_count()
returns integer language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from public.social_notifications n
  where auth.uid() is not null and n.recipient_id = auth.uid()
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = n.actor_id)
         or (b.blocker_id = n.actor_id and b.blocked_id = auth.uid())
    );
$$;
revoke all on function public.social_notification_count() from public, anon;
grant execute on function public.social_notification_count() to authenticated;

create or replace function public.social_can_message(other_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and other_id <> auth.uid()
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = other_id)
         or (b.blocker_id = other_id and b.blocked_id = auth.uid())
    )
    and (
      public.social_can_contact(other_id)
      or exists (
        select 1 from public.social_message_requests r
        where r.status = 'accepted'
          and ((r.sender_id = auth.uid() and r.recipient_id = other_id)
            or (r.recipient_id = auth.uid() and r.sender_id = other_id))
      )
    );
$$;
revoke all on function public.social_can_message(uuid) from public, anon;
grant execute on function public.social_can_message(uuid) to authenticated;

drop policy if exists "Friends view messages" on public.direct_messages;
drop policy if exists "Friends send messages" on public.direct_messages;
create policy "Contacts view messages" on public.direct_messages
  for select to authenticated using (
    (sender_id = auth.uid() and public.social_can_message(recipient_id))
    or (recipient_id = auth.uid() and public.social_can_message(sender_id))
  );
create policy "Contacts send messages" on public.direct_messages
  for insert to authenticated with check (
    sender_id = auth.uid() and public.social_can_message(recipient_id)
  );

create or replace function public.request_social_message(p_recipient uuid, p_body text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare request_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if p_recipient is null or p_recipient = auth.uid() then raise exception 'Invalid recipient'; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 2000 then
    raise exception 'Message must be between 1 and 2000 characters';
  end if;
  if public.social_can_message(p_recipient) then raise exception 'You can already message this user'; end if;
  if exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = auth.uid() and b.blocked_id = p_recipient)
       or (b.blocker_id = p_recipient and b.blocked_id = auth.uid())
  ) then raise exception 'Messaging is unavailable'; end if;
  insert into public.social_message_requests (sender_id, recipient_id, body)
  values (auth.uid(), p_recipient, btrim(p_body))
  returning id into request_id;
  return request_id;
end;
$$;
revoke all on function public.request_social_message(uuid, text) from public, anon;
grant execute on function public.request_social_message(uuid, text) to authenticated;

create or replace function public.respond_social_message(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  update public.social_message_requests
    set status = case when p_accept then 'accepted' else 'declined' end
    where id = p_id and recipient_id = auth.uid() and status = 'pending'
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = sender_id and b.blocked_id = recipient_id)
           or (b.blocker_id = recipient_id and b.blocked_id = sender_id)
      );
  if not found then raise exception 'Message request not found'; end if;
end;
$$;
revoke all on function public.respond_social_message(uuid, boolean) from public, anon;
grant execute on function public.respond_social_message(uuid, boolean) to authenticated;

create or replace function public.notify_social_message_request()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.social_notifications (recipient_id, actor_id, kind)
  values (new.recipient_id, new.sender_id, 'message_request');
  return new;
end;
$$;
revoke all on function public.notify_social_message_request() from public, anon, authenticated;
drop trigger if exists social_notify_message_request on public.social_message_requests;
create trigger social_notify_message_request after insert on public.social_message_requests
  for each row execute function public.notify_social_message_request();

create or replace function public.social_user_can_view_post(p_viewer uuid, p_post uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_viewer is not null and exists (
    select 1 from public.posts p
    join public.profiles author on author.id = p.author_id
    where p.id = p_post
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = p_viewer and b.blocked_id = p.author_id)
           or (b.blocker_id = p.author_id and b.blocked_id = p_viewer)
      )
      and (
        p.author_id = p_viewer
        or (p.visibility = 'public' and not author.is_private)
        or exists (
          select 1 from public.friendships f
          where f.status = 'accepted'
            and ((f.requester_id = p_viewer and f.recipient_id = p.author_id)
              or (f.recipient_id = p_viewer and f.requester_id = p.author_id))
        )
        or (p.visibility in ('followers', 'public') and exists (
          select 1 from public.social_follows f
          where f.follower_id = p_viewer and f.followed_id = p.author_id and f.status = 'accepted'
        ))
      )
  );
$$;
revoke all on function public.social_user_can_view_post(uuid, uuid) from public, anon;
grant execute on function public.social_user_can_view_post(uuid, uuid) to authenticated;

create or replace function public.notify_social_mentions()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  target_post uuid;
  actor uuid;
  content text;
  previous_content text;
  mentioned record;
begin
  previous_content := null;
  if tg_table_name = 'posts' then
    target_post := new.id;
    actor := new.author_id;
    content := new.body;
    if tg_op = 'UPDATE' then previous_content := old.body; end if;
  else
    target_post := new.post_id;
    actor := new.author_id;
    content := new.body;
    if tg_op = 'UPDATE' then previous_content := old.body; end if;
    if not exists (select 1 from public.posts p where p.id = target_post and p.comments_enabled) then
      return new;
    end if;
  end if;

  for mentioned in
    select p.id
    from public.profiles p
    join (
      select distinct lower(captures[1]) as username
      from regexp_matches(content, '@([A-Za-z0-9_]{3,24})', 'g') as hits(captures)
    ) names on lower(p.username) = names.username
    where p.id <> actor and public.social_user_can_view_post(p.id, target_post)
      and (previous_content is null or not exists (
        select 1
        from regexp_matches(previous_content, '@([A-Za-z0-9_]{3,24})', 'g') as old_hits(captures)
        where lower(old_hits.captures[1]) = lower(p.username)
      ))
  loop
    insert into public.social_notifications (recipient_id, actor_id, kind)
    values (mentioned.id, actor, 'mention');
  end loop;
  return new;
end;
$$;
revoke all on function public.notify_social_mentions() from public, anon, authenticated;
drop trigger if exists social_notify_post_mentions on public.posts;
create trigger social_notify_post_mentions after insert or update of body on public.posts
  for each row execute function public.notify_social_mentions();
drop trigger if exists social_notify_comment_mentions on public.comments;
create trigger social_notify_comment_mentions after insert or update of body on public.comments
  for each row execute function public.notify_social_mentions();

create or replace function public.social_block_cleanup()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.friendships where (requester_id = new.blocker_id and recipient_id = new.blocked_id)
    or (requester_id = new.blocked_id and recipient_id = new.blocker_id);
  delete from public.social_follows where (follower_id = new.blocker_id and followed_id = new.blocked_id)
    or (follower_id = new.blocked_id and followed_id = new.blocker_id);
  delete from public.social_message_requests where (sender_id = new.blocker_id and recipient_id = new.blocked_id)
    or (sender_id = new.blocked_id and recipient_id = new.blocker_id);
  return new;
end;
$$;

commit;
