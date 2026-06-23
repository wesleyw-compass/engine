-- Fixes "new row violates row-level security policy for table \"courses\"".
--
-- Run this in the Supabase SQL editor (or via the Supabase CLI).
--
-- The "Add course" flow (app/courses/actions.ts) does three writes in order:
--   1. insert into schools   (when the user names a brand-new school)
--   2. insert into courses
--   3. insert into usercourses  (enroll the signed-in user, with their color)
--
-- These run through the user-scoped client (anon key + session), so each
-- insert is subject to RLS. The course is created BEFORE the enrollment row
-- exists, so any courses-insert policy that checks usercourses can never pass
-- (chicken-and-egg). The policies below let an authenticated user create
-- schools/courses, and only enroll *themselves*.

-- ---------- schools ----------
alter table public.schools enable row level security;

-- Any authenticated user may read schools (they're shared lookup data).
drop policy if exists "select schools" on public.schools;
create policy "select schools"
  on public.schools for select
  to authenticated
  using (true);

-- Any authenticated user may add a school.
drop policy if exists "insert schools" on public.schools;
create policy "insert schools"
  on public.schools for insert
  to authenticated
  with check (true);

-- ---------- courses ----------
alter table public.courses enable row level security;

-- A user may read courses they're enrolled in.
drop policy if exists "select own courses" on public.courses;
create policy "select own courses"
  on public.courses for select
  to authenticated
  using (
    exists (
      select 1
      from public.usercourses uc
      join public.users u on u.user_id = uc.user_id
      where uc.course_id = courses.course_id
        and u.auth_id = auth.uid()
        and uc.deleted_at is null
    )
  );

-- Any authenticated user may create a course (enrollment happens right after).
drop policy if exists "insert courses" on public.courses;
create policy "insert courses"
  on public.courses for insert
  to authenticated
  with check (true);

-- A user may update courses they're enrolled in (e.g. to link a syllabus).
drop policy if exists "update own courses" on public.courses;
create policy "update own courses"
  on public.courses for update
  to authenticated
  using (
    exists (
      select 1
      from public.usercourses uc
      join public.users u on u.user_id = uc.user_id
      where uc.course_id = courses.course_id
        and u.auth_id = auth.uid()
        and uc.deleted_at is null
    )
  );

-- ---------- usercourses ----------
alter table public.usercourses enable row level security;

-- A user may read their own enrollments.
drop policy if exists "select own enrollments" on public.usercourses;
create policy "select own enrollments"
  on public.usercourses for select
  to authenticated
  using (
    exists (
      select 1 from public.users u
      where u.user_id = usercourses.user_id
        and u.auth_id = auth.uid()
    )
  );

-- A user may only enroll themselves.
drop policy if exists "insert own enrollments" on public.usercourses;
create policy "insert own enrollments"
  on public.usercourses for insert
  to authenticated
  with check (
    exists (
      select 1 from public.users u
      where u.user_id = usercourses.user_id
        and u.auth_id = auth.uid()
    )
  );

-- A user may update their own enrollments (e.g. change color, soft-delete).
drop policy if exists "update own enrollments" on public.usercourses;
create policy "update own enrollments"
  on public.usercourses for update
  to authenticated
  using (
    exists (
      select 1 from public.users u
      where u.user_id = usercourses.user_id
        and u.auth_id = auth.uid()
    )
  );
