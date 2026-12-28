begin;

alter table public.posts
  add column if not exists tag text not null default 'Genel',
  add column if not exists visibility text not null default 'public',
  add column if not exists comments_enabled boolean not null default true,
  add column if not exists is_pinned boolean not null default false;

alter table public.posts drop constraint if exists posts_tag_check;
alter table public.posts add constraint posts_tag_check
  check (tag in ('Genel', 'Antrenman', 'Hedef', 'İlerleme'));
alter table public.posts drop constraint if exists posts_visibility_check;
alter table public.posts add constraint posts_visibility_check
  check (visibility in ('public', 'friends', 'followers'));
create unique index if not exists posts_one_pin_per_author_idx
  on public.posts (author_id) where is_pinned;

create or replace function public.social_can_view_post(p_post_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.posts p
    where p.id = p_post_id
      and public.social_can_view(p.author_id)
      and (
        p.author_id = auth.uid()
        or
        p.visibility = 'public'
        or (p.visibility = 'friends' and public.social_can_contact(p.author_id))
        or (p.visibility = 'followers' and (
          public.social_can_contact(p.author_id)
          or exists (select 1 from public.social_follows f
            where f.follower_id = auth.uid() and f.followed_id = p.author_id and f.status = 'accepted')
        ))
      )
  );
$$;
revoke all on function public.social_can_view_post(uuid) from public, anon;
grant execute on function public.social_can_view_post(uuid) to authenticated;

drop policy if exists "Visible social posts" on public.posts;
create policy "Visible social posts" on public.posts for select to authenticated
  using (public.social_can_view_post(id));

drop policy if exists "Users see likes on visible posts" on public.post_likes;
create policy "Users see likes on visible posts" on public.post_likes for select to authenticated
  using (public.social_can_view_post(post_id));
drop policy if exists "Users like visible posts" on public.post_likes;
create policy "Users like visible posts" on public.post_likes for insert to authenticated
  with check (user_id = auth.uid() and public.social_can_view_post(post_id));

drop policy if exists "Signed-in users read comments unless blocked" on public.comments;
create policy "Signed-in users read comments unless blocked" on public.comments
  for select to authenticated using (public.social_can_view_post(post_id));
drop policy if exists "Users comment as themselves" on public.comments;
create policy "Users comment as themselves" on public.comments for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (select 1 from public.posts p
      where p.id = post_id and p.comments_enabled and public.social_can_view_post(p.id))
  );

create or replace function public.update_own_post_options(
  p_post_id uuid,
  p_visibility text,
  p_tag text,
  p_comments_enabled boolean,
  p_is_pinned boolean
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare author uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if p_visibility not in ('public', 'friends', 'followers')
    or p_tag not in ('Genel', 'Antrenman', 'Hedef', 'İlerleme')
    or p_comments_enabled is null or p_is_pinned is null then
    raise exception 'Invalid post options';
  end if;
  select author_id into author from public.posts where id = p_post_id for update;
  if author is distinct from auth.uid() then raise exception 'Post not found'; end if;
  if p_is_pinned then
    update public.posts set is_pinned = false where author_id = author and is_pinned;
  end if;
  update public.posts
  set visibility = p_visibility, tag = p_tag,
      comments_enabled = p_comments_enabled, is_pinned = p_is_pinned
  where id = p_post_id and author_id = auth.uid();
end;
$$;
revoke all on function public.update_own_post_options(uuid, text, text, boolean, boolean) from public, anon;
grant execute on function public.update_own_post_options(uuid, text, text, boolean, boolean) to authenticated;

create or replace function public.social_can_read_media(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and (
    split_part(p_name, '/', 1) = auth.uid()::text
    or exists (
      select 1 from public.posts p
      where split_part(p_name, '/', 1) = p.author_id::text
        and p.image_url = 'https://rwloomhfuxihcekhpatk.supabase.co/storage/v1/object/public/community-media/' || p_name
        and public.social_can_view_post(p.id)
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

commit;
