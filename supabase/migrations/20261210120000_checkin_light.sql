-- CheckIn Light: daily check-ins for seniors living alone, with escalation to family and nearby volunteers.

create extension if not exists postgis with schema extensions;
create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('senior', 'guardian')),
  full_name text not null default '',
  phone text,
  location extensions.geography (point, 4326),
  -- Guardians only: willing to help any senior within volunteer_radius_m.
  is_volunteer boolean not null default false,
  volunteer_radius_m integer not null default 1000,
  -- Seniors only.
  invite_code text unique,
  checkin_interval_minutes integer not null default 1440 check (checkin_interval_minutes > 0),
  escalation_minutes integer not null default 60 check (escalation_minutes > 0),
  last_check_in_at timestamptz not null default now(),
  status text not null default 'green' check (status in ('green', 'yellow', 'red')),
  created_at timestamptz not null default now()
);

create index profiles_location_idx on public.profiles using gist (location);

create table public.guardianships (
  senior_id uuid not null references public.profiles (id) on delete cascade,
  guardian_id uuid not null references public.profiles (id) on delete cascade,
  relation text not null default 'family' check (relation in ('family', 'neighbor')),
  created_at timestamptz not null default now(),
  primary key (senior_id, guardian_id)
);

create index guardianships_guardian_idx on public.guardianships (guardian_id);

create table public.check_ins (
  id bigint generated always as identity primary key,
  senior_id uuid not null references public.profiles (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);

create index check_ins_senior_idx on public.check_ins (senior_id, created_at desc);

create table public.alerts (
  id bigint generated always as identity primary key,
  senior_id uuid not null references public.profiles (id) on delete cascade,
  level text not null check (level in ('yellow', 'red')),
  status text not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  acknowledged_by uuid references public.profiles (id) on delete set null,
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index alerts_senior_idx on public.alerts (senior_id, created_at desc);

create table public.alert_recipients (
  alert_id bigint not null references public.alerts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('family', 'neighbor', 'volunteer')),
  created_at timestamptz not null default now(),
  primary key (alert_id, user_id)
);

create index alert_recipients_user_idx on public.alert_recipients (user_id);

-- ---------------------------------------------------------------------------
-- Helpers (security definer so RLS policies can use them without recursion)
-- ---------------------------------------------------------------------------

create or replace function public.is_guardian_of (p_senior uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.guardianships g
    where g.senior_id = p_senior and g.guardian_id = auth.uid()
  );
$$;

create or replace function public.is_alerted_about (p_senior uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.alert_recipients r
    join public.alerts a on a.id = r.alert_id
    where a.senior_id = p_senior and r.user_id = auth.uid()
  );
$$;

create or replace function public.is_alert_visible (p_alert bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.alerts a
    where a.id = p_alert
      and (a.senior_id = auth.uid() or public.is_guardian_of(a.senior_id))
  ) or exists (
    select 1 from public.alert_recipients r
    where r.alert_id = p_alert and r.user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- New user -> profile
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user ()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := coalesce(new.raw_user_meta_data ->> 'role', 'guardian');
begin
  insert into public.profiles (id, role, full_name, invite_code)
  values (
    new.id,
    v_role,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when v_role = 'senior'
      then upper(substr(md5(gen_random_uuid()::text), 1, 6))
    end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user ();

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

create or replace function public.check_in (p_note text default null)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'senior') then
    raise exception 'Only seniors can check in';
  end if;

  insert into public.check_ins (senior_id, note) values (auth.uid(), p_note);

  update public.alerts
  set status = 'resolved', resolved_at = now()
  where senior_id = auth.uid() and status <> 'resolved';

  update public.profiles
  set last_check_in_at = now(), status = 'green'
  where id = auth.uid()
  returning * into v_profile;

  return v_profile;
end;
$$;

create or replace function public.link_senior (p_invite_code text, p_relation text default 'family')
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_senior public.profiles;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'guardian') then
    raise exception 'Only guardians can link a senior';
  end if;

  select * into v_senior from public.profiles
  where invite_code = upper(trim(p_invite_code)) and role = 'senior';

  if v_senior.id is null then
    raise exception 'Invalid invite code';
  end if;

  insert into public.guardianships (senior_id, guardian_id, relation)
  values (v_senior.id, auth.uid(), p_relation)
  on conflict (senior_id, guardian_id) do update set relation = excluded.relation;

  return v_senior;
end;
$$;

create or replace function public.set_my_location (p_lat double precision, p_lng double precision)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles
  set location = extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
  where id = auth.uid();
$$;

create or replace function public.acknowledge_alert (p_alert bigint)
returns public.alerts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alert public.alerts;
begin
  if not exists (
    select 1 from public.alert_recipients where alert_id = p_alert and user_id = auth.uid()
  ) then
    raise exception 'Not a recipient of this alert';
  end if;

  update public.alerts
  set status = 'acknowledged', acknowledged_by = auth.uid(), acknowledged_at = now()
  where id = p_alert and status = 'open'
  returning * into v_alert;

  if v_alert.id is null then
    select * into v_alert from public.alerts where id = p_alert;
  end if;

  return v_alert;
end;
$$;

-- Recomputes every senior's light and escalates on transitions.
--   green  -> yellow: no check-in within checkin_interval_minutes; family is alerted.
--   yellow -> red:    still nothing after escalation_minutes more; family plus
--                     volunteers within their radius of the senior are alerted.
create or replace function public.evaluate_check_ins ()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_alert_id bigint;
  v_changed integer := 0;
begin
  for r in
    select p.id, p.location, p.status as old_status,
      case
        when now() - p.last_check_in_at
          >= make_interval(mins => p.checkin_interval_minutes + p.escalation_minutes) then 'red'
        when now() - p.last_check_in_at
          >= make_interval(mins => p.checkin_interval_minutes) then 'yellow'
        else 'green'
      end as new_status
    from public.profiles p
    where p.role = 'senior'
    for update of p
  loop
    continue when r.new_status = r.old_status;

    update public.profiles set status = r.new_status where id = r.id;
    v_changed := v_changed + 1;

    continue when r.new_status = 'green';

    insert into public.alerts (senior_id, level)
    values (r.id, r.new_status)
    returning id into v_alert_id;

    insert into public.alert_recipients (alert_id, user_id, reason)
    select v_alert_id, g.guardian_id, g.relation
    from public.guardianships g
    where g.senior_id = r.id
    on conflict do nothing;

    if r.new_status = 'red' and r.location is not null then
      insert into public.alert_recipients (alert_id, user_id, reason)
      select v_alert_id, v.id, 'volunteer'
      from public.profiles v
      where v.role = 'guardian'
        and v.is_volunteer
        and v.location is not null
        and extensions.st_dwithin(v.location, r.location, v.volunteer_radius_m)
      on conflict do nothing;
    end if;
  end loop;

  return v_changed;
end;
$$;

revoke execute on function public.evaluate_check_ins () from public, anon;
grant execute on function public.evaluate_check_ins () to authenticated;
revoke execute on function public.handle_new_user () from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.guardianships enable row level security;
alter table public.check_ins enable row level security;
alter table public.alerts enable row level security;
alter table public.alert_recipients enable row level security;

create policy "Read own, guarded, or alerted-about profiles"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or public.is_guardian_of(id)
  or public.is_alerted_about(id)
  or exists (
    select 1 from public.guardianships g
    where g.guardian_id = profiles.id and g.senior_id = (select auth.uid())
  )
  or exists (
    select 1 from public.alerts a
    where a.acknowledged_by = profiles.id and public.is_alert_visible(a.id)
  )
);

create policy "Update own profile"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- Status, timers and invite code are only changed by the RPCs above.
revoke update on public.profiles from authenticated;
grant update (full_name, phone, is_volunteer, volunteer_radius_m, checkin_interval_minutes, escalation_minutes)
on public.profiles to authenticated;

create policy "Read own guardianships"
on public.guardianships for select to authenticated
using (guardian_id = (select auth.uid()) or senior_id = (select auth.uid()));

create policy "Guardian removes own link"
on public.guardianships for delete to authenticated
using (guardian_id = (select auth.uid()));

create policy "Read check-ins of self or guarded seniors"
on public.check_ins for select to authenticated
using (senior_id = (select auth.uid()) or public.is_guardian_of(senior_id) or public.is_alerted_about(senior_id));

create policy "Read visible alerts"
on public.alerts for select to authenticated
using (public.is_alert_visible(id));

create policy "Read own alert recipients"
on public.alert_recipients for select to authenticated
using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Realtime + scheduler
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.profiles, public.alerts, public.alert_recipients;

select cron.schedule('evaluate-check-ins', '20 seconds', 'select public.evaluate_check_ins()');
