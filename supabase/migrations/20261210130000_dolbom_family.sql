-- Dolbom: family messages, a daily trot-music time for seniors, and a demo time-skip.

alter table public.profiles add column music_time time not null default '15:00';
grant update (music_time) on public.profiles to authenticated;

create table public.messages (
  id bigint generated always as identity primary key,
  senior_id uuid not null references public.profiles (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create index messages_senior_idx on public.messages (senior_id, created_at desc);

alter table public.messages enable row level security;

create policy "Family reads its messages"
on public.messages for select to authenticated
using (senior_id = (select auth.uid()) or public.is_guardian_of(senior_id));

create policy "Family sends messages as themselves"
on public.messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and (senior_id = (select auth.uid()) or public.is_guardian_of(senior_id))
);

alter publication supabase_realtime add table public.messages, public.check_ins;

-- Lets a senior pretend time passed so a demo can show yellow/red without waiting.
create or replace function public.demo_skip_time (p_minutes integer)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
begin
  if p_minutes not between 1 and 2880 then
    raise exception 'Skip between 1 and 2880 minutes';
  end if;

  update public.profiles
  set last_check_in_at = last_check_in_at - make_interval(mins => p_minutes)
  where id = auth.uid() and role = 'senior';

  perform public.evaluate_check_ins();

  select * into v_profile from public.profiles where id = auth.uid();
  return v_profile;
end;
$$;

revoke execute on function public.demo_skip_time (integer) from public, anon;
grant execute on function public.demo_skip_time (integer) to authenticated;
