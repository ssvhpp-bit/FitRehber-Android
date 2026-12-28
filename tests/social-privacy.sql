-- Run against an isolated PostgreSQL database after the Supabase migrations.
-- Requires a test database with Supabase auth/storage schemas and three test users.
\set ON_ERROR_STOP on
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner_id', true);
delete from public.social_follows where
  (follower_id = :'owner_id' and followed_id = :'viewer_id') or
  (follower_id = :'viewer_id' and followed_id = :'owner_id');
delete from public.friendships where
  (requester_id = :'owner_id' and recipient_id = :'viewer_id') or
  (requester_id = :'viewer_id' and recipient_id = :'owner_id');
delete from public.user_blocks where blocker_id = :'owner_id' and blocked_id = :'viewer_id';
select set_config('request.jwt.claim.sub', :'viewer_id', true);
delete from public.user_blocks where blocker_id = :'viewer_id' and blocked_id = :'owner_id';
select set_config('request.jwt.claim.sub', :'owner_id', true);
select public.social_set_private(true);
insert into public.posts (id, author_id, body, image_url, visibility, tag, comments_enabled, is_pinned)
values (:'post_id', :'owner_id', 'private',
  'https://rwloomhfuxihcekhpatk.supabase.co/storage/v1/object/public/community-media/' || :'owner_id' || '/test.jpg',
  'public', 'Genel', true, false);
select public.update_own_post_options(:'post_id', 'followers', 'Hedef', false, true);
select set_config('test.post_id', :'post_id', true);
do $$
begin
  if not exists (
    select 1 from public.posts
    where id = current_setting('test.post_id')::uuid
      and visibility = 'followers' and tag = 'Hedef'
      and not comments_enabled and is_pinned
  ) then
    raise exception 'Post options were not saved';
  end if;
end $$;

select set_config('request.jwt.claim.sub', :'viewer_id', true);
select public.social_follow(:'owner_id');
select set_config('test.owner_id', :'owner_id', true);
select set_config('test.viewer_id', :'viewer_id', true);
do $$
begin
  if exists (select 1 from public.posts where id = current_setting('test.post_id')::uuid) then
    raise exception 'Pending follower can read private post';
  end if;
  if public.social_can_read_media(current_setting('test.owner_id') || '/test.jpg') then
    raise exception 'Pending follower can read private image';
  end if;
end $$;

select set_config('request.jwt.claim.sub', :'owner_id', true);
select public.social_approve_follow(:'viewer_id');
select set_config('request.jwt.claim.sub', :'viewer_id', true);
do $$
begin
  if not exists (select 1 from public.posts where id = current_setting('test.post_id')::uuid) then
    raise exception 'Approved follower cannot read private post';
  end if;
  if not public.social_can_read_media(current_setting('test.owner_id') || '/test.jpg') then
    raise exception 'Approved follower cannot read private image';
  end if;
end $$;
select set_config('request.jwt.claim.sub', :'owner_id', true);
insert into public.user_blocks (blocker_id, blocked_id) values (:'owner_id', :'viewer_id');
select set_config('request.jwt.claim.sub', :'viewer_id', true);
do $$
begin
  if exists (select 1 from public.posts where id = current_setting('test.post_id')::uuid) then
    raise exception 'Blocked user can read private post';
  end if;
  if public.social_can_read_media(current_setting('test.owner_id') || '/test.jpg') then
    raise exception 'Blocked user can read private image';
  end if;
end $$;
rollback;
