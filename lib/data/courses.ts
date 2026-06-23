import { createClient } from '@/lib/supabase/server'
import { getAppUser } from '@/lib/data/calendar'
import { DEFAULT_COURSE_COLOR, WEEKDAY_LABELS } from '@/lib/types'

export type SchoolOption = {
  school_id: string
  name: string
}

/**
 * Lists every school so the user can pick an existing one when adding a course.
 */
export async function listSchools(): Promise<SchoolOption[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('schools')
    .select('school_id, name')
    .order('name', { ascending: true })

  return (data ?? []).map((s: any) => ({
    school_id: s.school_id as string,
    name: s.name as string,
  }))
}

export type CourseWithSyllabus = {
  course_id: string
  name: string
  school_id: string | null
  school_name: string | null
  start_date: string | null
  end_date: string | null
  hex_color: string
  schedule: string[]
  meetings: { days: number[]; start: string; end: string }[]
  syllabus: {
    syllabus_id: string
    file: string
    original_name: string | null
    signed_url: string | null
  } | null
}

/** Trims a "HH:MM:SS" / "HH:MM" time string down to "HH:MM". */
function hhmm(t: string | null | undefined): string {
  if (!t) return ''
  return t.slice(0, 5)
}

/**
 * Turns raw coursemeetings rows into human-friendly lines, grouping days that
 * share the same time range, e.g. ["Mon, Wed, Fri · 10:00–10:50"].
 */
function formatSchedule(
  rows: { day_of_week: number; start_time: string; end_time: string }[]
): string[] {
  const groups = new Map<string, number[]>()
  for (const r of rows) {
    const key = `${hhmm(r.start_time)}-${hhmm(r.end_time)}`
    const list = groups.get(key) ?? []
    list.push(r.day_of_week)
    groups.set(key, list)
  }

  return Array.from(groups.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([range, days]) => {
      const [start, end] = range.split('-')
      const label = days
        .filter((d) => d >= 0 && d <= 6)
        .sort((a, b) => a - b)
        .map((d) => WEEKDAY_LABELS[d])
        .join(', ')
      return `${label} · ${start}–${end}`
    })
}

/**
 * Groups raw coursemeetings rows back into the form's shape: one entry per
 * shared time range carrying the days it meets.
 */
function groupMeetings(
  rows: { day_of_week: number; start_time: string; end_time: string }[]
): { days: number[]; start: string; end: string }[] {
  const groups = new Map<string, number[]>()
  for (const r of rows) {
    const key = `${hhmm(r.start_time)}-${hhmm(r.end_time)}`
    const list = groups.get(key) ?? []
    list.push(r.day_of_week)
    groups.set(key, list)
  }
  return Array.from(groups.entries()).map(([range, days]) => {
    const [start, end] = range.split('-')
    return { days: days.sort((a, b) => a - b), start, end }
  })
}

/**
 * Lists the user's enrolled courses and, for each, the linked syllabus (if any),
 * including a short-lived signed URL so the private file can be viewed.
 */
export async function getCoursesWithSyllabus(): Promise<{
  authUserId: string | null
  courses: CourseWithSyllabus[]
}> {
  const supabase = await createClient()
  const appUser = await getAppUser()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!appUser || !user) return { authUserId: null, courses: [] }

  const { data: enrollments } = await supabase
    .from('usercourses')
    .select(
      'hex_color, courses!inner(course_id, name, school_id, start_date, end_date, schools(name), coursemeetings(day_of_week, start_time, end_time, deleted_at), syllabuses(syllabus_id, file, parsed_data, deleted_at))'
    )
    .eq('user_id', appUser.user_id)
    .is('deleted_at', null)

  const courses: CourseWithSyllabus[] = []
  for (const row of (enrollments ?? []) as any[]) {
    const c = row.courses
    const syl = c.syllabuses && !c.syllabuses.deleted_at ? c.syllabuses : null

    const meetingRows = ((c.coursemeetings ?? []) as any[]).filter(
      (m) => !m.deleted_at
    )
    const schedule = formatSchedule(meetingRows)

    let signed: string | null = null
    let originalName: string | null = null
    if (syl?.file) {
      originalName =
        syl.parsed_data?.original_name ?? syl.file.split('/').pop() ?? null
      const { data: signedData } = await supabase.storage
        .from('syllabuses')
        .createSignedUrl(syl.file, 3600)
      signed = signedData?.signedUrl ?? null
    }

    courses.push({
      course_id: c.course_id,
      name: c.name,
      school_id: c.school_id ?? null,
      school_name: c.schools?.name ?? null,
      start_date: c.start_date ?? null,
      end_date: c.end_date ?? null,
      hex_color: row.hex_color ?? DEFAULT_COURSE_COLOR,
      schedule,
      meetings: groupMeetings(meetingRows),
      syllabus: syl
        ? {
            syllabus_id: syl.syllabus_id,
            file: syl.file,
            original_name: originalName,
            signed_url: signed,
          }
        : null,
    })
  }

  return { authUserId: user.id, courses }
}
