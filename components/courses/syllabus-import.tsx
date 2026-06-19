'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import s from './courses.module.css'
import { COURSE_EVENT_TYPES } from '@/lib/types'
import {
  parseSyllabus,
  importCourseEvents,
  type ProposedEvent,
} from '@/app/courses/import-actions'

// Convert a stored due value to a datetime-local input value.
function toLocalInput(v: string | null): string {
  if (!v) return ''
  const d = new Date(v)
  if (isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(
    d.getHours()
  )}:${p(d.getMinutes())}`
}

export default function SyllabusImport({ courseId }: { courseId: string }) {
  const router = useRouter()
  const [phase, setPhase] = useState<'idle' | 'parsing' | 'review' | 'importing'>(
    'idle'
  )
  const [rows, setRows] = useState<ProposedEvent[]>([])
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  async function startParse() {
    setError(null)
    setDone(null)
    setPhase('parsing')
    const res = await parseSyllabus({ course_id: courseId })
    if ('error' in res) {
      setPhase('idle')
      setError(res.error)
      return
    }
    setRows(res.events.map((e) => ({ ...e, due_date: toLocalInput(e.due_date) })))
    setPhase('review')
  }

  function update(i: number, patch: Partial<ProposedEvent>) {
    setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)))
  }
  function remove(i: number) {
    setRows((r) => r.filter((_, idx) => idx !== i))
  }
  function addRow() {
    setRows((r) => [
      ...r,
      { title: '', type: 'assignment', due_date: '', grade_weight: null },
    ])
  }

  async function confirmImport() {
    setError(null)
    setPhase('importing')
    const res = await importCourseEvents({
      course_id: courseId,
      events: rows.map((r) => ({
        ...r,
        due_date: r.due_date ? new Date(r.due_date).toISOString() : null,
      })),
    })
    if ('error' in res) {
      setPhase('review')
      setError(res.error)
      return
    }
    setPhase('idle')
    setRows([])
    setDone(`Imported ${res.count} event${res.count === 1 ? '' : 's'}.`)
    router.refresh()
  }

  return (
    <>
      <button
        type="button"
        className={s.uploadBtn}
        onClick={startParse}
        disabled={phase === 'parsing'}
      >
        {phase === 'parsing' ? 'Reading syllabus…' : 'Import events'}
      </button>
      {error && <div className={s.err}>{error}</div>}
      {done && <div className={s.ok}>{done}</div>}

      {phase === 'review' || phase === 'importing' ? (
        <div className={s.overlay} onClick={() => phase === 'review' && setPhase('idle')}>
          <div className={s.dialog} onClick={(e) => e.stopPropagation()}>
            <div className={s.dialogHead}>
              <div>
                <h2 className={s.dialogTitle}>Verify before importing</h2>
                <p className={s.dialogSub}>
                  Review what we found in the syllabus. Edit, remove, or add rows
                  — nothing is saved until you import.
                </p>
              </div>
              <button
                className={s.close}
                onClick={() => setPhase('idle')}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {rows.length === 0 ? (
              <p className={s.none}>
                No events were found. You can add them manually below.
              </p>
            ) : (
              <div className={s.previewTable}>
                <div className={`${s.previewRow} ${s.previewHeadRow}`}>
                  <span>Title</span>
                  <span>Type</span>
                  <span>Due</span>
                  <span>Wt %</span>
                  <span />
                </div>
                {rows.map((row, i) => (
                  <div key={i} className={s.previewRow}>
                    <input
                      className={s.cellInput}
                      value={row.title}
                      placeholder="Title"
                      onChange={(e) => update(i, { title: e.target.value })}
                    />
                    <select
                      className={s.cellInput}
                      value={row.type}
                      onChange={(e) => update(i, { type: e.target.value })}
                    >
                      {COURSE_EVENT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <input
                      className={s.cellInput}
                      type="datetime-local"
                      value={row.due_date ?? ''}
                      onChange={(e) => update(i, { due_date: e.target.value })}
                    />
                    <input
                      className={s.cellInput}
                      type="number"
                      min={0}
                      max={100}
                      value={row.grade_weight ?? ''}
                      onChange={(e) =>
                        update(i, {
                          grade_weight:
                            e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                    />
                    <button
                      className={s.rowDel}
                      onClick={() => remove(i)}
                      aria-label="Remove row"
                      type="button"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className={s.previewActions}>
              <button type="button" className={s.addRow} onClick={addRow}>
                + Add row
              </button>
              <div style={{ flex: 1 }} />
              <button
                type="button"
                className={s.uploadBtn}
                onClick={() => setPhase('idle')}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`${s.uploadBtn} ${s.uploadBtnPrimary}`}
                onClick={confirmImport}
                disabled={phase === 'importing' || rows.length === 0}
              >
                {phase === 'importing'
                  ? 'Importing…'
                  : `Import ${rows.length} event${rows.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
