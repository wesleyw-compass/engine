import { createClient } from '@/lib/supabase/server'
import { getAppUser } from '@/lib/data/calendar'
import { DEFAULT_COURSE_COLOR } from '@/lib/types'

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
  school_name: string | null
  hex_color: string
  syllabus: {
    syllabus_id: string
    file: string
    original_name: string | null
    signed_url: string | null
  } | null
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
      'hex_color, courses!inner(course_id, name, schools(name), syllabuses(syllabus_id, file, parsed_data, deleted_at))'
    )
    .eq('user_id', appUser.user_id)
    .is('deleted_at', null)

  const courses: CourseWithSyllabus[] = []
  for (const row of (enrollments ?? []) as any[]) {
    const c = row.courses
    const syl = c.syllabuses && !c.syllabuses.deleted_at ? c.syllabuses : null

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
      school_name: c.schools?.name ?? null,
      hex_color: row.hex_color ?? DEFAULT_COURSE_COLOR,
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
