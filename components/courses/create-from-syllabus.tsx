'use client'

import { useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { parseSyllabusUpload } from '@/app/courses/import-actions'
import type {
  ParsedSummary,
  ProposedEvent,
} from '@/app/courses/import-actions'
import { DEFAULT_COURSE_COLOR } from '@/lib/types'
import type { SchoolOption } from '@/lib/data/courses'
import s from './courses.module.css'
import CourseDialog, {
  NEW_SCHOOL,
  emptyMeeting,
  type CourseInitial,
} from './course-dialog'

const BUCKET = 'syllabuses'
const MAX_BYTES = 20 * 1024 * 1024 // 20 MB
const ACCEPT = '.pdf,.doc,.docx,.txt'

type Pending = {
  initial: CourseInitial
  syllabus: {
    file_path: string
    file_name: string
    summary: ParsedSummary | null
    events: ProposedEvent[]
  }
}

/**
 * Lets the user create a course directly from a syllabus: the file is uploaded,
 * parsed for course details + schedule + events, then shown in the shared
 * course dialog (pre-filled) for review before anything is saved.
 */
export default function CreateFromSyllabus({
  userId,
  schools,
}: {
  userId: string
  schools: SchoolOption[]
}) {
  const supabase = createClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (inputRef.current) inputRef.current.value = ''
    if (!file) return
    setError(null)

    if (!/\.(pdf|docx?|txt)$/i.test(file.name)) {
      setError('Please upload a PDF, Word, or text file.')
      return
    }
    if (file.size > MAX_BYTES) {
      setError('File must be under 20 MB.')
      return
    }

    setBusy(true)

    // Upload to a per-user "pending" area; the file is linked to a course only
    // once the user confirms creation in the dialog.
    const safeName = file.name.replace(/[^\w.\-]+/g, '_')
    const path = `${userId}/_pending/${Date.now()}-${safeName}`

    const { error: upErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { upsert: false, contentType: file.type || undefined })
    if (upErr) {
      setBusy(false)
      setError(upErr.message)
      return
    }

    const res = await parseSyllabusUpload({ file_path: path })
    setBusy(false)
    if ('error' in res) {
      setError(res.error)
      return
    }

    setPending({
      initial: buildInitial(res.course, schools),
      syllabus: {
        file_path: path,
        file_name: file.name,
        summary: res.summary,
        events: res.events,
      },
    })
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className={s.hiddenInput}
        onChange={onFile}
      />
      <button
        type="button"
        className={s.uploadBtn}
        onClick={() => inputRef.current?.click()}
        disabled={busy}
      >
        {busy ? 'Reading syllabus…' : 'Create from syllabus'}
      </button>
      {error && <div className={s.err}>{error}</div>}

      {pending && (
        <CourseDialog
          mode="syllabus"
          schools={schools}
          initial={pending.initial}
          syllabus={pending.syllabus}
          onClose={() => setPending(null)}
        />
      )}
    </>
  )
}

// Map the parsed course details onto the dialog's initial form values, matching
// the extracted school name against the user's existing schools when possible.
function buildInitial(
  course: import('@/app/courses/import-actions').ParsedCourse,
  schools: SchoolOption[]
): CourseInitial {
  const matchedSchool = course.school
    ? schools.find(
        (sc) => sc.name.toLowerCase() === course.school!.toLowerCase()
      )
    : undefined

  const schoolId = matchedSchool
    ? matchedSchool.school_id
    : course.school
      ? NEW_SCHOOL
      : schools.length > 0
        ? schools[0].school_id
        : NEW_SCHOOL

  const meetings =
    course.meetings.length > 0
      ? course.meetings.map((m) => ({
          days: m.days,
          start: m.start_time,
          end: m.end_time,
        }))
      : [emptyMeeting()]

  return {
    schoolId,
    newSchool: matchedSchool ? '' : course.school ?? '',
    name: course.name ?? '',
    startDate: course.term_start ?? '',
    endDate: course.term_end ?? '',
    color: DEFAULT_COURSE_COLOR,
    meetings,
  }
}
