-- Bounded settings, harder-to-guess invite codes, alert lifecycle fixes, and senior coordinates for visits.

-- Keeps volunteer matching within the radii the app offers and timer sums far from integer overflow.
alter table public.profiles
  add constraint profiles_volunteer_radius_range check (volunteer_radius_m between 100 and 10000),
  add constraint profiles_checkin_interval_max check (checkin_interval_minutes <= 10080),
  add constraint profiles_escalation_max check (escalation_minutes <= 10080);

-- 10 hex characters (~10^12 codes) instead of 6.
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
      then upper(substr(md5(gen_random_uuid()::text), 1, 10))
    end
  );
  return new;
end;
$$;

update public.profiles
set invite_code = upper(substr(md5(gen_random_uuid()::text), 1, 10))
where role = 'senior';

-- Computed columns so alert recipients know where to go: select profiles(full_name, lat, lng).
create or replace function public.lat (public.profiles)
returns double precision
language sql
stable
set search_path = ''
as $$ select extensions.st_y($1.location::extensions.geometry) $$;

create or replace function public.lng (public.profiles)
returns double precision
language sql
stable
set search_path = ''
as $$ select extensions.st_x($1.location::extensions.geometry) $$;

-- A guardian linked during an active alert joins it.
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

  insert into public.alert_recipients (alert_id, user_id, reason)
  select a.id, auth.uid(), p_relation
  from public.alerts a
  where a.senior_id = v_senior.id and a.status <> 'resolved'
  on conflict do nothing;

  return v_senior;
end;
$$;

-- Going back to green resolves open alerts; escalating keeps an existing visit claim.
create or replace function public.evaluate_check_ins ()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_prev public.alerts;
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

    if r.new_status = 'green' then
      update public.alerts
      set status = 'resolved', resolved_at = now()
      where senior_id = r.id and status <> 'resolved';
      continue;
    end if;

    select * into v_prev from public.alerts
    where senior_id = r.id and status = 'acknowledged'
    order by created_at desc
    limit 1;

    insert into public.alerts (senior_id, level, status, acknowledged_by, acknowledged_at)
    values (r.id, r.new_status, coalesce(v_prev.status, 'open'), v_prev.acknowledged_by, v_prev.acknowledged_at)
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
