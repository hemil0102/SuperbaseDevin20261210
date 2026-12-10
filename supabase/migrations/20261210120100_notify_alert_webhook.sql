-- Calls the notify-alert Edge Function for every new alert recipient.
-- Needs two Vault secrets (see README): project_url and service_role_key.
-- If they are missing the trigger does nothing, and in-app realtime alerts still work.

create extension if not exists pg_net with schema extensions;

create or replace function public.notify_alert_recipient ()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';
  if v_url is null or v_key is null then
    return new;
  end if;

  perform net.http_post(
    url := v_url || '/functions/v1/notify-alert',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := jsonb_build_object('alert_id', new.alert_id, 'user_id', new.user_id, 'reason', new.reason)
  );
  return new;
end;
$$;

revoke execute on function public.notify_alert_recipient () from public, anon, authenticated;

create trigger on_alert_recipient_created
after insert on public.alert_recipients
for each row execute function public.notify_alert_recipient ();
