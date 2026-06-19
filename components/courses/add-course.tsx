'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { addCourseForUser } from '@/app/courses/actions'
import { DEFAULT_COURSE_COLOR } from '@/lib/types'
import type { SchoolOption } from '@/lib/data/courses'
import s from './courses.module.css'

const NEW_SCHOOL = '__new__'

export default function AddCourse({ schools }: { schools: SchoolOption[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [schoolId, setSchoolId] = useState<string>(
    schools.length > 0 ? schools[0].school_id : NEW_SCHOOL
  )
  const [newSchool, setNewSchool] = useState('')
  const [name, setName] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [color, setColor] = useState(DEFAULT_COURSE_COLOR)

  const addingNewSchool = schoolId === NEW_SCHOOL

  function reset() {
    setSchoolId(schools.length > 0 ? schools[0].school_id : NEW_SCHOOL)
    setNewSchool('')
    setName('')
    setStartDate('')
    setEndDate('')
    setColor(DEFAULT_COURSE_COLOR)
    setError(null)
  }

  function close() {
    if (busy) return
    setOpen(false)
    reset()
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (!name.trim()) {
      setError('Please enter a course name.')
      return
    }
    if (addingNewSchool && !newSchool.trim()) {
      setError('Please enter the school name.')
      return
    }

    setBusy(true)
    const res = await addCourseForUser({
      school_id: addingNewSchool ? null : schoolId,
      new_school_name: addingNewSchool ? newSchool.trim() : null,
      name: name.trim(),
      start_date: startDate || null,
      end_date: endDate || null,
      hex_color: color,
    })
    setBusy(false)

    if ('error' in res) {
      setError(res.error)
      return
    }
    setOpen(false)
    reset()
    router.refresh()
  }

  return (
    <>
      <button
        type="button"
        className={`${s.uploadBtn} ${s.uploadBtnPrimary}`}
        onClick={() => setOpen(true)}
      >
        + Add course
      </button>

      {open && (
        <div className={s.overlay} onClick={close}>
          <div
            className={s.dialog}
            style={{ maxWidth: '32rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={s.dialogHead}>
              <div>
                <h2 className={s.dialogTitle}>Add a course</h2>
                <p className={s.dialogSub}>
                  Choose a school or add a new one, then name your course.
                </p>
              </div>
              <button
                type="button"
                className={s.close}
                onClick={close}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <form className={s.form} onSubmit={submit}>
              <label className={s.field}>
                <span className={s.fieldLabel}>School</span>
                <select
                  className={s.fieldInput}
                  value={schoolId}
                  onChange={(e) => setSchoolId(e.target.value)}
                >
                  {schools.map((sc) => (
                    <option key={sc.school_id} value={sc.school_id}>
                      {sc.name}
                    </option>
                  ))}
                  <option value={NEW_SCHOOL}>+ Add a new school…</option>
                </select>
              </label>

              {addingNewSchool && (
                <label className={s.field}>
                  <span className={s.fieldLabel}>New school name</span>
                  <input
                    className={s.fieldInput}
                    value={newSchool}
                    onChange={(e) => setNewSchool(e.target.value)}
                    placeholder="e.g. University of Example"
                    autoFocus
                  />
                </label>
              )}

              <label className={s.field}>
                <span className={s.fieldLabel}>Course name</span>
                <input
                  className={s.fieldInput}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Intro to Computer Science"
                />
              </label>

              <div className={s.fieldRow}>
                <label className={s.field}>
                  <span className={s.fieldLabel}>Start date</span>
                  <input
                    type="date"
                    className={s.fieldInput}
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </label>
                <label className={s.field}>
                  <span className={s.fieldLabel}>End date</span>
                  <input
                    type="date"
                    className={s.fieldInput}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </label>
                <label className={s.fieldColor}>
                  <span className={s.fieldLabel}>Color</span>
                  <input
                    type="color"
                    className={s.colorInput}
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                  />
                </label>
              </div>

              {error && <div className={s.err}>{error}</div>}

              <div className={s.previewActions}>
                <button
                  type="submit"
                  className={`${s.uploadBtn} ${s.uploadBtnPrimary}`}
                  disabled={busy}
                >
                  {busy ? 'Adding…' : 'Add course'}
                </button>
                <button
                  type="button"
                  className={s.uploadBtn}
                  onClick={close}
                  disabled={busy}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
