'use client'

import { useState } from 'react'
import s from './calendar.module.css'
import {
  type Course,
  type CourseEvent,
  type StudyBlock,
  COURSE_EVENT_TYPES,
  STUDY_BLOCK_TYPES,
} from '@/lib/types'
import {
  createStudyBlock,
  updateStudyBlock,
  deleteStudyBlock,
  setStudyBlockCompleted,
  createCourseEvent,
  updateCourseEvent,
  deleteCourseEvent,
} from '@/app/calendar/actions'

export type ModalState = {
  kind: 'study' | 'event'
  block?: StudyBlock
  event?: CourseEvent
  date?: string // ISO date for the clicked day (create mode)
}

// Convert an ISO timestamp to the value a <input type="datetime-local"> expects,
// in the user's local time.
function toLocalInput(iso?: string | null, fallbackDate?: string) {
  const d = iso ? new Date(iso) : fallbackDate ? new Date(fallbackDate) : new Date()
  if (!iso && fallbackDate) d.setHours(9, 0, 0, 0) // default new entries to 9:00
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`
}

export default function EntryModal({
  state,
  courses,
  events,
  onClose,
  onSaved,
}: {
  state: ModalState
  courses: Course[]
  events: CourseEvent[]
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = Boolean(state.block || state.event)
  const [kind, setKind] = useState<'study' | 'event'>(state.kind)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Study-block fields
  const [courseId, setCourseId] = useState<string>(
    state.block?.course_id ?? state.event?.course_id ?? courses[0]?.course_id ?? ''
  )
  const [eventId, setEventId] = useState<string>(
    state.block?.courseevent_id ?? ''
  )
  const [when, setWhen] = useState(
    toLocalInput(state.block?.scheduled_at, state.date)
  )
  const [duration, setDuration] = useState(state.block?.duration_minutes ?? 60)
  const [blockType, setBlockType] = useState(state.block?.block_type ?? '')
  const [prompt, setPrompt] = useState(state.block?.prompt ?? '')

  // Course-event fields
  const [evTitle, setEvTitle] = useState(state.event?.title ?? '')
  const [evType, setEvType] = useState(state.event?.type ?? COURSE_EVENT_TYPES[0])
  const [evDue, setEvDue] = useState(
    toLocalInput(state.event?.due_date, state.date)
  )
  const [evWeight, setEvWeight] = useState<string>(
    state.event?.grade_weight != null ? String(state.event.grade_weight) : ''
  )

  // Events selectable when scheduling a study block (filtered by chosen course).
  const courseEvents = events.filter((e) => e.course_id === courseId)

  async function run(fn: () => Promise<{ ok: true } | { error: string }>) {
    setBusy(true)
    setError(null)
    const res = await fn()
    setBusy(false)
    if ('error' in res) {
      setError(res.error)
      return
    }
    onSaved()
    onClose()
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (kind === 'study') {
      const scheduled_at = new Date(when).toISOString()
      if (state.block) {
        run(() =>
          updateStudyBlock({
            studyblock_id: state.block!.studyblock_id,
            scheduled_at,
            duration_minutes: Number(duration),
            block_type: blockType || null,
            prompt: prompt || null,
          })
        )
      } else {
        if (!eventId) {
          setError('Pick which course event this study session is for.')
          return
        }
        run(() =>
          createStudyBlock({
            courseevent_id: eventId,
            scheduled_at,
            duration_minutes: Number(duration),
            block_type: blockType || null,
            prompt: prompt || null,
          })
        )
      }
    } else {
      const due_date = evDue ? new Date(evDue).toISOString() : null
      const grade_weight = evWeight === '' ? null : Number(evWeight)
      if (state.event) {
        run(() =>
          updateCourseEvent({
            courseevent_id: state.event!.courseevent_id,
            type: evType,
            title: evTitle,
            due_date,
            grade_weight,
          })
        )
      } else {
        if (!courseId) {
          setError('Choose a course.')
          return
        }
        run(() =>
          createCourseEvent({
            course_id: courseId,
            type: evType,
            title: evTitle,
            due_date,
            grade_weight,
          })
        )
      }
    }
  }

  return (
    <div className={s.overlay} onClick={onClose}>
      <div className={s.dialog} onClick={(e) => e.stopPropagation()}>
        <div className={s.dialogHead}>
          <h2 className={s.dialogTitle}>
            {isEdit
              ? kind === 'study'
                ? 'Edit study session'
                : 'Edit course event'
              : 'Add to calendar'}
          </h2>
          <button className={s.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {!isEdit && (
          <div className={s.kindToggle}>
            <button
              type="button"
              data-active={kind === 'study'}
              onClick={() => setKind('study')}
            >
              Study session
            </button>
            <button
              type="button"
              data-active={kind === 'event'}
              onClick={() => setKind('event')}
            >
              Course event
            </button>
          </div>
        )}

        <form className={s.form} onSubmit={submit}>
          {kind === 'study' ? (
            <>
              {!state.block && (
                <>
                  <label className={s.label}>
                    Course
                    <select
                      className={s.select}
                      value={courseId}
                      onChange={(e) => {
                        setCourseId(e.target.value)
                        setEventId('')
                      }}
                    >
                      {courses.map((c) => (
                        <option key={c.course_id} value={c.course_id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={s.label}>
                    Studying for
                    <select
                      className={s.select}
                      value={eventId}
                      onChange={(e) => setEventId(e.target.value)}
                    >
                      <option value="">Select a course event…</option>
                      {courseEvents.map((ev) => (
                        <option key={ev.courseevent_id} value={ev.courseevent_id}>
                          {ev.title} ({ev.type})
                        </option>
                      ))}
                    </select>
                  </label>
                  {courseEvents.length === 0 && (
                    <p className={s.meta}>
                      This course has no events yet — add a course event first,
                      then schedule study time for it.
                    </p>
                  )}
                </>
              )}

              <div className={s.row}>
                <label className={s.label}>
                  When
                  <input
                    className={s.input}
                    type="datetime-local"
                    value={when}
                    onChange={(e) => setWhen(e.target.value)}
                    required
                  />
                </label>
                <label className={s.label}>
                  Minutes
                  <input
                    className={s.input}
                    type="number"
                    min={5}
                    max={600}
                    step={5}
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                    required
                  />
                </label>
              </div>

              <label className={s.label}>
                Focus (optional)
                <select
                  className={s.select}
                  value={blockType}
                  onChange={(e) => setBlockType(e.target.value)}
                >
                  <option value="">No type</option>
                  {STUDY_BLOCK_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </label>

              <label className={s.label}>
                Prompt / notes (optional)
                <textarea
                  className={s.textarea}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g. Review chapters 3–4, redo problem set 2"
                />
              </label>
            </>
          ) : (
            <>
              {!state.event && (
                <label className={s.label}>
                  Course
                  <select
                    className={s.select}
                    value={courseId}
                    onChange={(e) => setCourseId(e.target.value)}
                  >
                    {courses.map((c) => (
                      <option key={c.course_id} value={c.course_id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className={s.label}>
                Title
                <input
                  className={s.input}
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="e.g. Midterm exam"
                  required
                />
              </label>
              <div className={s.row}>
                <label className={s.label}>
                  Type
                  <select
                    className={s.select}
                    value={evType}
                    onChange={(e) => setEvType(e.target.value)}
                  >
                    {COURSE_EVENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={s.label}>
                  Weight % (optional)
                  <input
                    className={s.input}
                    type="number"
                    min={0}
                    max={100}
                    value={evWeight}
                    onChange={(e) => setEvWeight(e.target.value)}
                  />
                </label>
              </div>
              <label className={s.label}>
                Due (optional)
                <input
                  className={s.input}
                  type="datetime-local"
                  value={evDue}
                  onChange={(e) => setEvDue(e.target.value)}
                />
              </label>
            </>
          )}

          {error && <div className={s.err}>{error}</div>}

          <div className={s.actions}>
            <button className={s.primary} type="submit" disabled={busy}>
              {busy ? 'Saving…' : isEdit ? 'Save changes' : 'Add'}
            </button>

            {state.block && (
              <button
                type="button"
                className={s.completeBtn}
                disabled={busy}
                onClick={() =>
                  run(() =>
                    setStudyBlockCompleted({
                      studyblock_id: state.block!.studyblock_id,
                      completed: !state.block!.completed_at,
                    })
                  )
                }
              >
                {state.block.completed_at ? 'Mark undone' : 'Mark done'}
              </button>
            )}
          </div>

          {isEdit && (
            <button
              type="button"
              className={s.danger}
              disabled={busy}
              onClick={() => {
                if (state.block) {
                  run(() => deleteStudyBlock(state.block!.studyblock_id))
                } else if (state.event) {
                  run(() => deleteCourseEvent(state.event!.courseevent_id))
                }
              }}
            >
              Delete
            </button>
          )}
        </form>
      </div>
    </div>
  )
}
