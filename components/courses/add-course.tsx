'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { addCourseForUser } from '@/app/courses/actions'
import { DEFAULT_COURSE_COLOR, WEEKDAY_LABELS } from '@/lib/types'
import type { SchoolOption } from '@/lib/data/courses'
import s from './courses.module.css'

const NEW_SCHOOL = '__new__'

type MeetingRow = { days: number[]; start: string; end: string }

const emptyMeeting = (): MeetingRow => ({ days: [], start: '', end: '' })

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
  const [meetings, setMeetings] = useState<MeetingRow[]>([emptyMeeting()])

  const addingNewSchool = schoolId === NEW_SCHOOL

  function reset() {
    setSchoolId(schools.length > 0 ? schools[0].school_id : NEW_SCHOOL)
    setNewSchool('')
    setName('')
    setStartDate('')
    setEndDate('')
    setColor(DEFAULT_COURSE_COLOR)
    setMeetings([emptyMeeting()])
    setError(null)
  }

  function close() {
    if (busy) return
    setOpen(false)
    reset()
  }

  function toggleDay(rowIndex: number, day: number) {
    setMeetings((rows) =>
      rows.map((r, i) => {
        if (i !== rowIndex) return r
        const days = r.days.includes(day)
          ? r.days.filter((d) => d !== day)
          : [...r.days, day].sort((a, b) => a - b)
        return { ...r, days }
      })
    )
  }

  function updateMeeting(rowIndex: number, patch: Partial<MeetingRow>) {
    setMeetings((rows) =>
      rows.map((r, i) => (i === rowIndex ? { ...r, ...patch } : r))
    )
  }

  function addMeeting() {
    setMeetings((rows) => [...rows, emptyMeeting()])
  }

  function removeMeeting(rowIndex: number) {
    setMeetings((rows) =>
      rows.length === 1 ? [emptyMeeting()] : rows.filter((_, i) => i !== rowIndex)
    )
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

    // Keep only meaningful rows; validate the ones the user actually filled in.
    const filled = meetings.filter(
      (m) => m.days.length > 0 || m.start || m.end
    )
    for (const m of filled) {
      if (m.days.length === 0) {
        setError('Pick at least one day for each meeting time.')
        return
      }
      if (!m.start || !m.end) {
        setError('Enter both a start and end time for each meeting time.')
        return
      }
      if (m.end <= m.start) {
        setError('Each meeting time must end after it starts.')
        return
      }
    }

    setBusy(true)
    const res = await addCourseForUser({
      school_id: addingNewSchool ? null : schoolId,
      new_school_name: addingNewSchool ? newSchool.trim() : null,
      name: name.trim(),
      start_date: startDate || null,
      end_date: endDate || null,
      hex_color: color,
      meetings: filled.map((m) => ({
        days: m.days,
        start_time: m.start,
        end_time: m.end,
      })),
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
                  <span className={s.fieldLabel}>Term starts</span>
                  <input
                    type="date"
                    className={s.fieldInput}
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </label>
                <label className={s.field}>
                  <span className={s.fieldLabel}>Term ends</span>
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

              <div className={s.schedule}>
                <span className={s.fieldLabel}>Weekly schedule</span>
                {meetings.map((m, i) => (
                  <div key={i} className={s.meetingRow}>
                    <div className={s.dayPicker}>
                      {WEEKDAY_LABELS.map((label, day) => (
                        <button
                          key={day}
                          type="button"
                          className={`${s.dayBtn} ${
                            m.days.includes(day) ? s.dayBtnOn : ''
                          }`}
                          onClick={() => toggleDay(i, day)}
                          aria-pressed={m.days.includes(day)}
                        >
                          {label[0]}
                        </button>
                      ))}
                    </div>
                    <div className={s.meetingTimes}>
                      <input
                        type="time"
                        className={s.timeInput}
                        value={m.start}
                        onChange={(e) =>
                          updateMeeting(i, { start: e.target.value })
                        }
                        aria-label="Start time"
                      />
                      <span className={s.timeDash}>–</span>
                      <input
                        type="time"
                        className={s.timeInput}
                        value={m.end}
                        onChange={(e) =>
                          updateMeeting(i, { end: e.target.value })
                        }
                        aria-label="End time"
                      />
                      <button
                        type="button"
                        className={s.rowDel}
                        onClick={() => removeMeeting(i)}
                        aria-label="Remove meeting time"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  className={s.addRow}
                  onClick={addMeeting}
                >
                  + Add another meeting time
                </button>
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
