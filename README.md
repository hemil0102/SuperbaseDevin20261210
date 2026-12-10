# SuperbaseDevin20261210

Supabase project. Configuration lives in [`supabase/config.jsonc`](supabase/config.jsonc).

## Requirements

- [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) (`brew install supabase/tap/supabase`)
- Docker (for the local stack)

## Local development

```bash
supabase start          # start local stack (API :54321, DB :54322, Studio :54323)
supabase status         # show local URLs and keys
supabase stop
```

## Connect to a hosted project

```bash
cp .env.example .env    # fill in URL and keys
supabase login
supabase link --project-ref <project-ref>
```

## Database changes

```bash
supabase migration new <name>   # creates supabase/migrations/<timestamp>_<name>.sql
supabase db reset               # re-apply migrations + seed locally
supabase db push                # apply migrations to the linked project
```
