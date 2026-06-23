'use server'

import { createClient } from '@/lib/supabase/server'
import { getAppUser } from '@/lib/data/calendar'
import { DEFAULT_COURSE_COLOR } from '@/lib/types'
import { revalidatePath } from 'next/cache'
import type { ParsedSummary, ProposedEvent } from './import-actions'

type Result = { ok: true; syllabus_id: string } | { error: string }

const now = () => new Date().toISOString()

/**
 * After the browser uploads the file to Storage, this records a syllabuses row
 * (file path + a small parsed_data placeholder) and points courses.syllabus_id
 * at it. The previous syllabus, if any, is soft-deleted.
 *
 * Actual parsing of the document into parsed_data / courseevents is a separate
 * step — here parsed_data just notes that the file was uploaded.
 */
export async function attachSyllabusToCourse(input: {
  course_id: string
  file_path: string
  file_name: string
  summary?: ParsedSummary | null
  proposed?: ProposedEvent[]
}): Promise<Result> {
  const supabase = await createClient()

  const hasParsed = input.summary !== undefined || input.proposed !== undefined
  const parsed_data: Record<string, unknown> = {
    status: hasParsed ? 'parsed' : 'uploaded',
    original_name: input.file_name,
    uploaded_at: now(),
  }
  if (input.summary !== undefined) parsed_data.summary = input.summary
  if (input.proposed !== undefined) {
    parsed_data.proposed = input.proposed
    parsed_data.parsed_at = now()
  }

  // 1. Create the syllabus row.
  const { data: syl, error: insErr } = await supabase
    .from('syllabuses')
    .insert({ file: input.file_path, parsed_data })
    .select('syllabus_id')
    .single()
  if (insErr || !syl) {
    return { error: insErr?.message ?? 'Could not create syllabus record.' }
  }

  // 2. Remember the previous syllabus so we can retire it.
  const { data: course } = await supabase
    .from('courses')
    .select('syllabus_id')
    .eq('course_id', input.course_id)
    .single()
  const previousId = course?.syllabus_id as string | undefined

  // 3. Point the course at the new syllabus.
  const { error: linkErr } = await supabase
    .from('courses')
    .update({ syllabus_id: syl.syllabus_id, updated_at: now() })
    .eq('course_id', input.course_id)
  if (linkErr) return { error: linkErr.message }

  // 4. Soft-delete the old syllabus row (no-op if it was a placeholder id).
  if (previousId && previousId !== syl.syllabus_id) {
    await supabase
      .from('syllabuses')
      .update({ deleted_at: now() })
      .eq('syllabus_id', previousId)
  }

  revalidatePath('/courses')
  return { ok: true, syllabus_id: syl.syllabus_id }
}

// ---------- Schools & courses ----------

type AddCourseResult = { ok: true; course_id: string } | { error: string }

type SupabaseClient = Awaited<ReturnType<typeof createClient>>
type MeetingInput = { days: number[]; start_time: string; end_time: string }
type ScheduleRow = { day_of_week: number; start_time: string; end_time: string }

/**
 * Resolves the school for a course: an existing one (school_id), or a newly
 * named one (new_school_name) — reusing a same-named school if present, else
 * creating it. Returns the resolved id or an error.
 */
async function resolveSchoolId(
  supabase: SupabaseClient,
  input: { school_id?: string | null; new_school_name?: string | null }
): Promise<{ schoolId: string } | { error: string }> {
  let schoolId = input.school_id?.trim() || null
  const newSchoolName = input.new_school_name?.trim() || null

  if (!schoolId && newSchoolName) {
    // Reuse an existing school with the same name (case-insensitive) if present.
    const { data: existing } = await supabase
      .from('schools')
      .select('school_id')
      .ilike('name', newSchoolName)
      .limit(1)
      .maybeSingle()

    if (existing?.school_id) {
      schoolId = existing.school_id as string
    } else {
      const { data: created, error: schoolErr } = await supabase
        .from('schools')
        .insert({ name: newSchoolName })
        .select('school_id')
        .single()
      if (schoolErr || !created) {
        return { error: schoolErr?.message ?? 'Could not create the school.' }
      }
      schoolId = created.school_id as string
    }
  }

  if (!schoolId) return { error: 'Please choose or add a school.' }
  return { schoolId }
}

/**
 * Flattens the form's weekly meeting slots into one normalized row per
 * (day, time), dropping incomplete or invalid entries.
 */
function normalizeMeetings(meetings?: MeetingInput[]): ScheduleRow[] {
  return (meetings ?? []).flatMap((m) => {
    if (!m.start_time || !m.end_time) return []
    if (m.end_time <= m.start_time) return []
    return m.days
      .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      .map((d) => ({
        day_of_week: d,
        start_time: m.start_time,
        end_time: m.end_time,
      }))
  })
}

/**
 * Creates a course for the signed-in user. The school is either an existing one
 * (school_id) or a newly named one (newSchoolName), in which case a matching
 * school is reused if one already exists or created otherwise. The user is then
 * enrolled via a usercourses row carrying their chosen color.
 */
export async function addCourseForUser(input: {
  school_id?: string | null
  new_school_name?: string | null
  name: string
  start_date?: string | null
  end_date?: string | null
  hex_color?: string | null
  meetings?: MeetingInput[]
}): Promise<AddCourseResult> {
  const courseName = input.name.trim()
  if (!courseName) return { error: 'Course name is required.' }

  const supabase = await createClient()
  const appUser = await getAppUser()
  if (!appUser) return { error: 'Not signed in.' }

  // 1. Resolve the school.
  const school = await resolveSchoolId(supabase, input)
  if ('error' in school) return school
  const schoolId = school.schoolId

  // Normalize the weekly meeting slots once, reused for the NOT-NULL
  // courses.meeting_schedule column and the coursemeetings rows below.
  const meetingSchedule = normalizeMeetings(input.meetings)

  // 2. Create the course.
  //
  // We generate the id ourselves and DO NOT call .select() here. Returning the
  // inserted row would force PostgREST to evaluate the SELECT policy on the new
  // course before the user's enrollment row exists, which fails RLS. Since we
  // already know the id, we can skip the round-trip entirely.
  const courseId = crypto.randomUUID()
  const { error: courseErr } = await supabase.from('courses').insert({
    course_id: courseId,
    name: courseName,
    school_id: schoolId,
    start_date: input.start_date || null,
    end_date: input.end_date || null,
    meeting_schedule: meetingSchedule,
  })
  if (courseErr) {
    return { error: courseErr.message ?? 'Could not create the course.' }
  }

  // 3. Enroll the user in the course.
  const { error: enrollErr } = await supabase.from('usercourses').insert({
    user_id: appUser.user_id,
    course_id: courseId,
    hex_color: input.hex_color?.trim() || DEFAULT_COURSE_COLOR,
  })
  if (enrollErr) return { error: enrollErr.message }

  // 4. Record the weekly meeting schedule (one row per day a slot meets).
  const meetingRows = meetingSchedule.map((m) => ({
    course_id: courseId,
    day_of_week: m.day_of_week,
    start_time: m.start_time,
    end_time: m.end_time,
  }))

  if (meetingRows.length > 0) {
    const { error: meetErr } = await supabase
      .from('coursemeetings')
      .insert(meetingRows)
    if (meetErr) return { error: meetErr.message }
  }

  revalidatePath('/courses')
  revalidatePath('/calendar')
  return { ok: true, course_id: courseId }
}

/**
 * Updates an existing course the signed-in user is enrolled in: its name,
 * school, term dates, the user's color, and the weekly meeting schedule. The
 * old meeting rows are soft-deleted and replaced with the new set.
 */
export async function updateCourseForUser(input: {
  course_id: string
  school_id?: string | null
  new_school_name?: string | null
  name: string
  start_date?: string | null
  end_date?: string | null
  hex_color?: string | null
  meetings?: MeetingInput[]
}): Promise<AddCourseResult> {
  const courseName = input.name.trim()
  if (!courseName) return { error: 'Course name is required.' }
  if (!input.course_id) return { error: 'Missing course.' }

  const supabase = await createClient()
  const appUser = await getAppUser()
  if (!appUser) return { error: 'Not signed in.' }

  // Confirm the user is actually enrolled in this course before editing it.
  const { data: enrollment } = await supabase
    .from('usercourses')
    .select('user_id')
    .eq('course_id', input.course_id)
    .eq('user_id', appUser.user_id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!enrollment) return { error: 'You are not enrolled in this course.' }

  // 1. Resolve the school.
  const school = await resolveSchoolId(supabase, input)
  if ('error' in school) return school
  const schoolId = school.schoolId

  const meetingSchedule = normalizeMeetings(input.meetings)

  // 2. Update the course record.
  const { error: courseErr } = await supabase
    .from('courses')
    .update({
      name: courseName,
      school_id: schoolId,
      start_date: input.start_date || null,
      end_date: input.end_date || null,
      meeting_schedule: meetingSchedule,
      updated_at: now(),
    })
    .eq('course_id', input.course_id)
  if (courseErr) return { error: courseErr.message }

  // 3. Update the user's color for this course.
  const { error: enrollErr } = await supabase
    .from('usercourses')
    .update({ hex_color: input.hex_color?.trim() || DEFAULT_COURSE_COLOR })
    .eq('course_id', input.course_id)
    .eq('user_id', appUser.user_id)
  if (enrollErr) return { error: enrollErr.message }

  // 4. Replace the weekly schedule: soft-delete the old rows, insert the new.
  const { error: delErr } = await supabase
    .from('coursemeetings')
    .update({ deleted_at: now() })
    .eq('course_id', input.course_id)
    .is('deleted_at', null)
  if (delErr) return { error: delErr.message }

  const meetingRows = meetingSchedule.map((m) => ({
    course_id: input.course_id,
    day_of_week: m.day_of_week,
    start_time: m.start_time,
    end_time: m.end_time,
  }))
  if (meetingRows.length > 0) {
    const { error: meetErr } = await supabase
      .from('coursemeetings')
      .insert(meetingRows)
    if (meetErr) return { error: meetErr.message }
  }

  revalidatePath('/courses')
  revalidatePath('/calendar')
  return { ok: true, course_id: input.course_id }
}


