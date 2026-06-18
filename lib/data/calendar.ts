import { createClient } from '@/lib/supabase/server'
import {
  type CalendarData,
  type Course,
  DEFAULT_COURSE_COLOR,
} from '@/lib/types'
import { track, telemetry } from '@/lib/telemetry'

/**
 * Resolves the app profile row (public.users) for the currently signed-in
 * auth user. Returns null if not signed in or no profile exists yet.
 */
export async function getAppUser() {
  return track('data.getAppUser', async () => {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return null

    const { data: profile, error } = await supabase
      .from('users')
      .select('user_id, first_name, last_name')
      .eq('auth_id', user.id)
      .limit(1)
      .maybeSingle()

    if (error) telemetry.error('data.getAppUser.queryError', { error: error.message })
    else if (!profile)
      telemetry.warn('data.getAppUser.noRow', { auth_id: user.id })

    return profile
      ? {
          user_id: profile.user_id as string,
          first_name: (profile.first_name as string | null) ?? null,
          last_name: (profile.last_name as string | null) ?? null,
        }
      : null
  })
}

/**
 * Fetches every course the user is enrolled in, plus all of their (non-deleted)
 * course events and study blocks. RLS is expected to scope these tables to the
 * user; the explicit enrollment filter is belt-and-suspenders.
 */
export async function getCalendarData(): Promise<CalendarData> {
  return track('data.getCalendarData', async () => {
    const supabase = await createClient()
    const appUser = await getAppUser()
    if (!appUser) return { courses: [], events: [], studyBlocks: [] }

    // Enrolled courses, with the per-user color and school name.
    const { data: enrollments } = await supabase
      .from('usercourses')
      .select(
        'hex_color, courses!inner(course_id, name, start_date, end_date, schools(name))'
      )
      .eq('user_id', appUser.user_id)
      .is('deleted_at', null)

    const courses: Course[] = (enrollments ?? []).map((row: any) => ({
      course_id: row.courses.course_id,
      name: row.courses.name,
      start_date: row.courses.start_date,
      end_date: row.courses.end_date,
      school_name: row.courses.schools?.name ?? null,
      hex_color: row.hex_color ?? DEFAULT_COURSE_COLOR,
    }))

    const courseIds = courses.map((c) => c.course_id)
    if (courseIds.length === 0) {
      telemetry.info('data.getCalendarData.empty', { courses: 0 })
      return { courses, events: [], studyBlocks: [] }
    }

    // Course events (assignments, exams, etc.) for those courses.
    const { data: events } = await supabase
      .from('courseevents')
      .select(
        'courseevent_id, course_id, type, title, due_date, grade_weight, topic_info'
      )
      .in('course_id', courseIds)
      .is('deleted_at', null)

    // Study blocks join through course events to get the course_id.
    const { data: rawBlocks } = await supabase
      .from('studyblocks')
      .select(
        'studyblock_id, courseevent_id, scheduled_at, duration_minutes, block_type, prompt, completed_at, points_awarded, courseevents!inner(course_id, title)'
      )
      .in('courseevents.course_id', courseIds)
      .is('deleted_at', null)

    const studyBlocks = (rawBlocks ?? []).map((b: any) => ({
      studyblock_id: b.studyblock_id,
      courseevent_id: b.courseevent_id,
      course_id: b.courseevents.course_id,
      event_title: b.courseevents.title ?? null,
      scheduled_at: b.scheduled_at,
      duration_minutes: b.duration_minutes,
      block_type: b.block_type,
      prompt: b.prompt,
      completed_at: b.completed_at,
      points_awarded: b.points_awarded,
    }))

    telemetry.info('data.getCalendarData.counts', {
      courses: courses.length,
      events: events?.length ?? 0,
      studyBlocks: studyBlocks.length,
    })
    return { courses, events: events ?? [], studyBlocks }
  })
}
