-- Only the public demo accounts may fake elapsed time, and the skip no longer
-- runs the evaluator inside its own transaction (avoids lock-order deadlocks with pg_cron).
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

  if not exists (
    select 1 from auth.users
    where id = auth.uid() and email like '%@checkinlight.demo'
  ) then
    raise exception 'Time skip is only available to demo accounts';
  end if;

  update public.profiles
  set last_check_in_at = last_check_in_at - make_interval(mins => p_minutes)
  where id = auth.uid() and role = 'senior'
  returning * into v_profile;

  return v_profile;
end;
$$;
