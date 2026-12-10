# CheckIn Light

**One tap a day keeps seniors living alone connected to the people who care.**

Every year, thousands of older people living alone die unnoticed for days or weeks. CheckIn Light is a daily
check-in safety net built on Supabase: a senior taps one big "I'm OK" button, and if they go silent their family,
then nearby volunteer neighbors, are alerted within minutes.

| Light | Meaning | Who is alerted |
|---|---|---|
| Green | Checked in within the window | Nobody |
| Yellow | Missed the check-in window | Family and linked neighbors |
| Red | Still silent after the grace period | Family plus every volunteer within their radius of the senior |

A guardian taps **"I'll check on them"** to claim the visit, and everyone else sees who is on the way.
The senior's next check-in turns the light green and resolves all open alerts.

## How Supabase powers it

| Feature | Used for |
|---|---|
| **Auth** | Email sign-up with a `senior` or `guardian` role; a trigger creates the `profiles` row |
| **Postgres + RLS** | Seniors, guardians, check-ins and alerts; each user only sees people they are linked to or alerted about |
| **pg_cron** | Runs `evaluate_check_ins()` every 20 seconds to turn lights yellow/red and create alerts |
| **PostGIS** | Finds volunteer neighbors within `volunteer_radius_m` of a silent senior (`ST_DWithin`) |
| **Realtime** | Guardian dashboards update lights and alerts live; browser notifications on new alerts |
| **Edge Functions + pg_net** | `notify-alert` emails each alert recipient (via Resend when configured) |

```
Senior app ──check_in()──▶ Postgres ◀── pg_cron: evaluate_check_ins() every 20s
                              │  status: green → yellow → red
                              │  alerts + alert_recipients (family, neighbors, nearby volunteers)
                              ├──Realtime──▶ Guardian dashboard (live lights, "I'll check on them")
                              └──pg_net────▶ Edge Function notify-alert ──▶ email
```

## Project layout

- `web/` - Next.js 16 app (TypeScript, Tailwind) using `@supabase/supabase-js`
- `supabase/migrations/` - schema, RLS policies, RPCs, cron job, notify trigger
- `supabase/functions/notify-alert/` - Edge Function for alert emails

## Run it

Requirements: Node.js 20+, [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```bash
# 1. Database (hosted project)
supabase login
supabase link --project-ref <project-ref>
supabase db push --remote
supabase functions deploy notify-alert

# 2. Web app
cd web
cp .env.example .env.local   # fill in URL and anon key from Project Settings > API
npm install
npm run dev                  # http://localhost:3000
```

For a quick demo, turn off **Authentication > Sign In / Providers > Email > Confirm email** in the dashboard
so new accounts can sign in immediately.

### Optional: email alerts

```sql
-- In the SQL editor: let the trigger call the Edge Function
select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
select vault.create_secret('<service-role-key>', 'service_role_key');
```

```bash
supabase secrets set RESEND_API_KEY=<key> APP_URL=<deployed app url> \
  ALERT_FROM_EMAIL="CheckIn Light <alerts@your-verified-domain.com>"
```

`ALERT_FROM_EMAIL` must use a domain verified in Resend; the default test sender only delivers to your own Resend account email.

Without these, alerts still appear live in the app.

## Demo script

1. Sign up as a **senior** ("Grandma Kim") and pick the **Demo (1 min + 1 min)** preset. Note the invite code.
2. In another browser, sign up as a **guardian** ("Daughter Jiwon") and link the senior with the invite code.
3. In a third browser, sign up as a guardian, tick **I'm willing to help nearby seniors** and share your location
   (the senior shares theirs too).
4. Wait: after 1 minute the light turns **yellow** and the family is alerted; after 2 minutes it turns **red**
   and the nearby volunteer is alerted too.
5. The volunteer taps **I'll check on them**; the family sees who is going.
6. The senior taps **I'm OK**: the light turns green everywhere and the alerts resolve.
