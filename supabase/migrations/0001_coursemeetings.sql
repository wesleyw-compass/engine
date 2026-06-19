-- Course meeting schedule: recurring weekly class times for a course.
--
-- Run this in the Supabase SQL editor (or via the Supabase CLI). The app's
-- "Add course" flow writes one row per (day, time) a course meets.
--
-- day_of_week convention: 0 = Monday, 1 = Tuesday, ... 6 = Sunday
-- (Monday-first, matching the calendar UI).

create table if not exists public.coursemeetings (
  coursemeeting_id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (course_id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  location text,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  deleted_at timestamptz,
  check (end_time > start_time)
);

create index if not exists coursemeetings_course_id_idx
  on public.coursemeetings (course_id);

alter table public.coursemeetings enable row level security;

-- A user may read/write meetings for any course they are enrolled in
-- (via usercourses, resolved through public.users.auth_id = auth.uid()).
create policy "select own course meetings"
  on public.coursemeetings for select
  using (
    exists (
      select 1
      from public.usercourses uc
      join public.users u on u.user_id = uc.user_id
      where uc.course_id = coursemeetings.course_id
        and u.auth_id = auth.uid()
        and uc.deleted_at is null
    )
  );

create policy "insert own course meetings"
  on public.coursemeetings for insert
  with check (
    exists (
      select 1
      from public.usercourses uc
      join public.users u on u.user_id = uc.user_id
      where uc.course_id = coursemeetings.course_id
        and u.auth_id = auth.uid()
        and uc.deleted_at is null
    )
  );

create policy "update own course meetings"
  on public.coursemeetings for update
  using (
    exists (
      select 1
      from public.usercourses uc
      join public.users u on u.user_id = uc.user_id
      where uc.course_id = coursemeetings.course_id
        and u.auth_id = auth.uid()
        and uc.deleted_at is null
    )
  );
