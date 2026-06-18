# Compass AI Planner — Auth Starter

A base Next.js (App Router) web app with Supabase authentication:
email/password **and** Google OAuth, wired to the `public.users` profile table
via the `handle_new_user()` trigger.

## What's included

| Path | Purpose |
|------|---------|
| `lib/supabase/client.ts` | Browser Supabase client |
| `lib/supabase/server.ts` | Server Supabase client (cookie-based session) |
| `lib/supabase/middleware.ts` | Session refresh + route guard |
| `middleware.ts` | Hooks the guard into every request |
| `components/auth-form.tsx` | Sign in / sign up UI (password + Google) |
| `app/login/page.tsx` | Login screen with brand panel |
| `app/auth/callback/route.ts` | Exchanges OAuth / email code for a session |
| `app/auth/signout/route.ts` | Sign-out handler |
| `app/page.tsx` | Protected dashboard placeholder |

## Setup

### 1. Install
```bash
npm install
```

### 2. Environment variables
```bash
cp .env.local.example .env.local
```
Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from
**Supabase Dashboard → Project Settings → API**.

### 3. Database prerequisites
In the Supabase SQL Editor, make sure you've run (from earlier steps):
- `ALTER TABLE public.users ADD COLUMN auth_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE;`
- The `handle_new_user()` function + `on_auth_user_created` trigger.
- RLS policies on `public.users`.

The sign-up form passes `first_name` / `last_name` through
`raw_user_meta_data`, which the trigger reads.

### 4. Enable Google OAuth
1. **Supabase Dashboard → Authentication → Providers → Google** → enable.
2. In **Google Cloud Console**, create an OAuth client and add this redirect URL:
   ```
   https://<your-project-ref>.supabase.co/auth/v1/callback
   ```
3. Paste the Client ID + Secret into Supabase.
4. Under **Authentication → URL Configuration**, add your site URL
   (`http://localhost:3000` for dev) to the redirect allow-list.

### 5. Run
```bash
npm run dev
```
Open http://localhost:3000 — you'll be redirected to `/login`.

## How auth flows

1. User signs in (password or Google) → Supabase Auth issues a session cookie.
2. `middleware.ts` refreshes that session on every request and redirects
   signed-out users away from protected pages.
3. Server Components read the user with `supabase.auth.getUser()` and join to
   `public.users` via `auth_id`.

## Sharing auth with your mobile app

Both apps point at the **same Supabase project**, so a user who signs up on web
can sign in on mobile with the same credentials. The mobile app uses
`supabase-flutter` / `supabase-js` (React Native) with the same project URL and
anon key — the `auth.users` identities and your RLS policies are shared.
