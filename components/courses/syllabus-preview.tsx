'use client'

import { useState } from 'react'
import s from './courses.module.css'
import { getParsedSyllabus, type ParsedData } from '@/app/courses/import-actions'

function fmtDue(v: string | null): string {
  if (!v) return '—'
  const d = new Date(v)
  if (isNaN(d.getTime())) return v
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export default function SyllabusPreview({ courseId }: { courseId: string }) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<ParsedData | null>(null)

  async function openPreview() {
    setOpen(true)
    setLoading(true)
    setError(null)
    const res = await getParsedSyllabus({ course_id: courseId })
    setLoading(false)
    if ('error' in res) {
      setError(res.error)
      return
    }
    setData(res.data)
  }

  const summary = data?.summary ?? null
  const events = data?.proposed ?? []
  const hasContent =
    !!summary &&
    (summary.instructor ||
      summary.contact ||
      summary.meeting_times ||
      summary.location ||
      summary.grading ||
      summary.description ||
      summary.textbooks.length > 0)

  return (
    <>
      <button type="button" className={s.editBtn} onClick={openPreview}>
        Preview
      </button>

      {open && (
        <div className={s.overlay} onClick={() => setOpen(false)}>
          <div className={s.dialog} onClick={(e) => e.stopPropagation()}>
            <div className={s.dialogHead}>
              <div>
                <h2 className={s.dialogTitle}>Parsed syllabus</h2>
                <p className={s.dialogSub}>
                  {data?.parsed_at
                    ? `Extracted ${new Date(
                        data.parsed_at
                      ).toLocaleString()}`
                    : 'Context and key dates extracted from the uploaded file.'}
                </p>
              </div>
              <button
                className={s.close}
                onClick={() => setOpen(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {loading ? (
              <p className={s.none}>Loading…</p>
            ) : error ? (
              <div className={s.err}>{error}</div>
            ) : !data || (!hasContent && events.length === 0) ? (
              <p className={s.none}>
                Nothing has been parsed yet. Use <strong>Import events</strong>{' '}
                to read the syllabus first.
              </p>
            ) : (
              <>
                {hasContent && summary && (
                  <div className={s.kvList}>
                    {summary.description && (
                      <p className={s.kvDesc}>{summary.description}</p>
                    )}
                    {summary.instructor && (
                      <div className={s.kvRow}>
                        <span className={s.kvKey}>Instructor</span>
                        <span className={s.kvVal}>{summary.instructor}</span>
                      </div>
                    )}
                    {summary.contact && (
                      <div className={s.kvRow}>
                        <span className={s.kvKey}>Contact</span>
                        <span className={s.kvVal}>{summary.contact}</span>
                      </div>
                    )}
                    {summary.meeting_times && (
                      <div className={s.kvRow}>
                        <span className={s.kvKey}>Meets</span>
                        <span className={s.kvVal}>{summary.meeting_times}</span>
                      </div>
                    )}
                    {summary.location && (
                      <div className={s.kvRow}>
                        <span className={s.kvKey}>Location</span>
                        <span className={s.kvVal}>{summary.location}</span>
                      </div>
                    )}
                    {summary.grading && (
                      <div className={s.kvRow}>
                        <span className={s.kvKey}>Grading</span>
                        <span className={s.kvVal}>{summary.grading}</span>
                      </div>
                    )}
                    {summary.textbooks.length > 0 && (
                      <div className={s.kvRow}>
                        <span className={s.kvKey}>Textbooks</span>
                        <span className={s.kvVal}>
                          {summary.textbooks.join('; ')}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className={s.previewSection}>
                  <span className={s.fieldLabel}>
                    Key dates &amp; graded items ({events.length})
                  </span>
                  {events.length === 0 ? (
                    <p className={s.none}>No events were found.</p>
                  ) : (
                    <div className={s.previewTable}>
                      <div className={`${s.previewRow} ${s.previewHeadRow}`}>
                        <span>Title</span>
                        <span>Type</span>
                        <span>Due</span>
                        <span>Wt %</span>
                      </div>
                      {events.map((e, i) => (
                        <div key={i} className={s.previewRow}>
                          <span className={s.previewCell}>{e.title}</span>
                          <span className={s.previewCell}>{e.type}</span>
                          <span className={s.previewCell}>
                            {fmtDue(e.due_date)}
                          </span>
                          <span className={s.previewCell}>
                            {e.grade_weight ?? '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {data?.status === 'imported' && (
                  <p className={s.ok}>
                    These {data.imported_count ?? events.length} event
                    {(data.imported_count ?? events.length) === 1
                      ? ''
                      : 's'}{' '}
                    have already been imported to your calendar.
                  </p>
                )}
              </>
            )}

            <div className={s.previewActions}>
              <div style={{ flex: 1 }} />
              <button
                type="button"
                className={s.uploadBtn}
                onClick={() => setOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
