-- Adds a per-user IANA time zone (e.g. "America/New_York").
--
-- Run this in the Supabase SQL editor (or via the Supabase CLI). The profile
-- settings page lets the user pick their time zone; it's used to render their
-- schedule in the correct local time.

alter table public.users
  add column if not exists time_zone text;
