# Dolbom

**One tap a day keeps seniors living alone connected to the people who care.**

Every year, thousands of older people living alone die unnoticed for days or weeks. Dolbom is a daily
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
  ALERT_FROM_EMAIL="Dolbom <alerts@your-verified-domain.com>"
```

`ALERT_FROM_EMAIL` must use a domain verified in Resend; the default test sender only delivers to your own Resend account email.

Without these, alerts still appear live in the app.

## Demo script

Open the web app's home page: it shows **Grandma's phone on the left and her daughter Jiwon's phone on the right**,
already signed in with the demo accounts, plus a live feed of the Supabase Realtime events flowing between them.

1. **Grandma taps I'm OK.** Jiwon's phone shows "Mom checked in today", the weekly check-in strip and the activity timeline.
2. **A trot song from Jiwon.** Press the presenter button **Jiwon sends Mom a trot song** (or the same button on
   Jiwon's phone). Grandma's phone rings with a notification; she taps it and the YouTube video plays. After a few
   seconds of watching she is checked in automatically, and Jiwon's phone shows **Mom is OK!**
3. **Trot Time.** Grandma's daily music card glows at her music time (3:00 PM). Tapping a song plays a trot video on
   YouTube and shows up on Jiwon's timeline as "Listened to trot music".
4. **Warm messages.** Grandma sends one-tap replies ("I love you", "I ate well"); Jiwon replies, and her message pops up
   on Grandma's phone.
5. **Escalation.** Use the presenter control **Skip a day with no check-in**: the light turns yellow and Jiwon is alerted.
   **Skip to no response** turns it red and nearby volunteers are alerted. Jiwon taps **I'll check on her**.
6. **Recovery.** Grandma taps **I'm OK** and everything turns green again.

The time skip calls `demo_skip_time()`, which only moves the calling senior's own last check-in back.
The full app (sign up, invite codes, volunteers) is at `/login`.

On a fresh project, create the two demo accounts once at `/login` before opening the homepage
(password `CheckInDemo2026!` for both): sign up `grandma.kim@checkinlight.demo` as a senior, then sign up
`jiwon@checkinlight.demo` as a guardian and link Grandma with her invite code.
