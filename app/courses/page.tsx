import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCoursesWithSyllabus, listSchools } from '@/lib/data/courses'
import SyllabusUpload from '@/components/courses/syllabus-upload'
import SyllabusImport from '@/components/courses/syllabus-import'
import AddCourse from '@/components/courses/add-course'
import CreateFromSyllabus from '@/components/courses/create-from-syllabus'
import EditCourse from '@/components/courses/edit-course'
import SyllabusPreview from '@/components/courses/syllabus-preview'
import s from '@/components/courses/courses.module.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Courses & syllabi — Syllabus' }

export default async function CoursesPage() {
  const { authUserId, courses } = await getCoursesWithSyllabus()
  if (!authUserId) redirect('/login')

  const schools = await listSchools()

  return (
    <main className={s.shell}>
      <Link
        href="/calendar"
        className="btn-ghost"
        style={{
          display: 'inline-flex',
          textDecoration: 'none',
          marginBottom: '1.25rem',
        }}
      >
        ← Back to calendar
      </Link>

      <div className={s.headRow}>
        <div>
          <h1 className={s.h1}>Courses &amp; syllabi</h1>
          <p className={s.sub}>
            Upload each course&rsquo;s syllabus to link it. Once linked, it can be
            parsed into deadlines and study sessions.
          </p>
        </div>
        <div className={s.headActions}>
          <CreateFromSyllabus userId={authUserId} schools={schools} />
          <AddCourse schools={schools} />
        </div>
      </div>

      {courses.length === 0 ? (
        <div className={s.empty}>
          You&rsquo;re not enrolled in any courses yet. Use{' '}
          <strong>Add course</strong> above to create your first one.
        </div>
      ) : (
        <ul className={s.list}>
          {courses.map((c) => (
            <li key={c.course_id} className={s.card}>
              <div className={s.cardHead}>
                <span
                  className={s.swatch}
                  style={{ background: c.hex_color }}
                />
                <div>
                  <div className={s.name}>{c.name}</div>
                  {c.school_name && (
                    <div className={s.school}>{c.school_name}</div>
                  )}
                  {c.schedule.length > 0 && (
                    <div className={s.scheduleList}>
                      {c.schedule.map((line, i) => (
                        <span key={i} className={s.scheduleChip}>
                          {line}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className={s.syl}>
                {c.syllabus ? (
                  <span className={s.attached}>
                    <span className={s.fileName}>
                      📄 {c.syllabus.original_name ?? 'Syllabus'}
                    </span>
                    {c.syllabus.signed_url && (
                      <a
                        className={s.view}
                        href={c.syllabus.signed_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View
                      </a>
                    )}
                  </span>
                ) : (
                  <span className={s.none}>No syllabus linked yet</span>
                )}

                <SyllabusUpload
                  courseId={c.course_id}
                  userId={authUserId}
                  hasExisting={!!c.syllabus}
                />

                {c.syllabus && <SyllabusImport courseId={c.course_id} />}

                {c.syllabus && <SyllabusPreview courseId={c.course_id} />}

                <EditCourse course={c} schools={schools} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <div
        style={{
          marginTop: '2rem',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <Link
          href="/calendar"
          className="btn-primary"
          style={{
            display: 'inline-flex',
            textDecoration: 'none',
            width: 'auto',
            padding: '0 1.4rem',
          }}
        >
          Done — back to calendar
        </Link>
      </div>
    </main>
  )
}
