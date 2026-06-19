'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { attachSyllabusToCourse } from '@/app/courses/actions'
import s from './courses.module.css'

const BUCKET = 'syllabuses'
const MAX_BYTES = 20 * 1024 * 1024 // 20 MB
const ACCEPT = '.pdf,.doc,.docx,.txt'

export default function SyllabusUpload({
  courseId,
  userId,
  hasExisting,
}: {
  courseId: string
  userId: string
  hasExisting: boolean
}) {
  const supabase = createClient()
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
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

    // Path is namespaced by auth user id so Storage RLS can scope access.
    const safeName = file.name.replace(/[^\w.\-]+/g, '_')
    const path = `${userId}/${courseId}/${Date.now()}-${safeName}`

    // Upload straight to Storage from the browser (skips the server entirely).
    const { error: upErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { upsert: false, contentType: file.type || undefined })

    if (upErr) {
      setBusy(false)
      setError(upErr.message)
      return
    }

    // Record the syllabus and link it to the course.
    const res = await attachSyllabusToCourse({
      course_id: courseId,
      file_path: path,
      file_name: file.name,
    })

    setBusy(false)
    if (inputRef.current) inputRef.current.value = ''

    if ('error' in res) {
      setError(res.error)
      return
    }
    router.refresh()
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
        className={`${s.uploadBtn} ${hasExisting ? '' : s.uploadBtnPrimary}`}
        onClick={() => inputRef.current?.click()}
        disabled={busy}
      >
        {busy
          ? 'Uploading…'
          : hasExisting
            ? 'Replace'
            : 'Upload syllabus'}
      </button>
      {error && <div className={s.err}>{error}</div>}
    </>
  )
}
