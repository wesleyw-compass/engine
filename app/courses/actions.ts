'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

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
}): Promise<Result> {
  const supabase = await createClient()

  const parsed_data = {
    status: 'uploaded',
    original_name: input.file_name,
    uploaded_at: now(),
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
