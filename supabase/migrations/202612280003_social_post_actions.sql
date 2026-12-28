create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.post_likes enable row level security;
revoke all on public.post_likes from anon, authenticated;
grant select, insert, delete on public.post_likes to authenticated;

drop policy if exists "Users see likes on visible posts" on public.post_likes;
create policy "Users see likes on visible posts"
  on public.post_likes for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));

drop policy if exists "Users like visible posts" on public.post_likes;
create policy "Users like visible posts"
  on public.post_likes for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.posts p where p.id = post_id)
  );

drop policy if exists "Users remove their likes" on public.post_likes;
create policy "Users remove their likes"
  on public.post_likes for delete to authenticated
  using (user_id = auth.uid());

create or replace function public.edit_own_post(p_post_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if p_body is null or char_length(p_body) > 2000 then
    raise exception 'Invalid post text';
  end if;
  update public.posts
  set body = btrim(p_body)
  where id = p_post_id and author_id = auth.uid()
    and (btrim(p_body) <> '' or image_url is not null);
  if not found then raise exception 'Post not found or empty'; end if;
end;
$$;

revoke all on function public.edit_own_post(uuid, text) from public, anon;
grant execute on function public.edit_own_post(uuid, text) to authenticated;
