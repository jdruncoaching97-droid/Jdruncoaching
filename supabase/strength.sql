-- Lets athletes tick off programmed strength sessions. Safe to run more than once.
create table if not exists public.session_done (
  plan_session_id uuid primary key references public.plan_sessions(id) on delete cascade,
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  done_at timestamptz not null default now()
);
create index if not exists session_done_athlete on public.session_done (athlete_id);
alter table public.session_done enable row level security;

drop policy if exists done_select on public.session_done;
create policy done_select on public.session_done for select using (athlete_id = auth.uid() or public.coaches_athlete(athlete_id));
-- an athlete can only tick a strength session from their own plan
drop policy if exists done_insert on public.session_done;
create policy done_insert on public.session_done for insert with check (
  athlete_id = auth.uid() and exists (
    select 1 from public.plan_sessions p where p.id = plan_session_id and p.athlete_id = auth.uid() and p.session_type = 'strength'));
drop policy if exists done_delete on public.session_done;
create policy done_delete on public.session_done for delete using (athlete_id = auth.uid());

-- let logged-in users reach the table through the portal (the policies above decide which rows)
grant select, insert, delete on public.session_done to authenticated;
notify pgrst, 'reload schema';
