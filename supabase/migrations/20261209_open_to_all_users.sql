-- Applied to project lcmnkcpkbkrktediyvpo on 2026-12-09.
-- The hub opens to every account: each one sees and changes only its own rows (user_id = auth.uid()).
-- is_hub_owner() stays: the assistant function asks it to decide whether the project's own AI keys
-- (Supabase secrets) may be used. Other accounts bring their own keys in Settings.
-- The Kitapp storage bucket and the book/receipt functions stay owner-only (they run on the owner's keys).

drop policy "owner manages own items" on public.items;
create policy "users manage own items"
  on public.items for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy "owner manages own profile" on public.til_profile;
create policy "users manage own profile"
  on public.til_profile for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy "owner reads own reviews" on public.review_log;
create policy "users read own reviews"
  on public.review_log for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy "owner logs own reviews" on public.review_log;
create policy "users log own reviews"
  on public.review_log for insert to authenticated
  with check ((select auth.uid()) = user_id and exists (select 1 from public.items i where i.id = review_log.word_id and i.user_id = (select auth.uid())));

drop policy "owner undoes a recent review" on public.review_log;
create policy "users undo a recent review"
  on public.review_log for delete to authenticated
  using ((select auth.uid()) = user_id and reviewed_at > now() - interval '10 minutes');

drop policy "owner manages own attempts" on public.attempts;
create policy "users manage own attempts"
  on public.attempts for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- The scheduler (service role) needs to know which account is the owner, to give only it the project's keys.
create function public.hub_owner_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id from auth.users u order by u.created_at limit 1;
$$;
revoke execute on function public.hub_owner_id() from public, anon, authenticated;
grant execute on function public.hub_owner_id() to service_role;
