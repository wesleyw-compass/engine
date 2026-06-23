'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import ThemeToggle from '@/components/theme-toggle'
import s from './calendar.module.css'
import EntryModal, { type ModalState } from './entry-modal'
import WeekGrid from './week-grid'
import { updateStudyBlock } from '@/app/calendar/actions'
import type { Course, CourseEvent, CourseMeeting, StudyBlock } from '@/lib/types'
import { useTooltip } from './tooltip'
import {
  EventDetails,
  MeetingDetails,
  StudyBlockDetails,
} from './item-details'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function ymd(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
function keyOf(iso: string) {
  return ymd(new Date(iso))
}
function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
}
// Formats a "HH:MM" / "HH:MM:SS" wall-clock time into a friendly label.
function clockLabel(t: string) {
  const [h, m] = t.split(':')
  const d = new Date()
  d.setHours(Number(h), Number(m), 0, 0)
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}
// Is the day (YYYY-MM-DD) within a course's [start, end] window? Either bound
// may be null/open. start_date / end_date are date-only strings.
function dayInRange(
  dayYmd: string,
  start: string | null,
  end: string | null
) {
  if (start && dayYmd < start.slice(0, 10)) return false
  if (end && dayYmd > end.slice(0, 10)) return false
  return true
}
// Monday-first weekday index (0 = Monday … 6 = Sunday).
function mondayIndex(d: Date) {
  return (d.getDay() + 6) % 7
}
function startOfMonthGrid(cursor: Date) {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
  const start = new Date(first)
  start.setDate(first.getDate() - mondayIndex(first))
  return start
}
function startOfWeek(cursor: Date) {
  const d = new Date(cursor)
  // Sunday-first week (0 = Sunday … 6 = Saturday).
  d.setDate(d.getDate() - d.getDay())
  d.setHours(0, 0, 0, 0)
  return d
}
function addDays(d: Date, n: number) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export default function CalendarView({
  courses,
  events,
  studyBlocks,
  meetings,
  userName,
}: {
  courses: Course[]
  events: CourseEvent[]
  studyBlocks: StudyBlock[]
  meetings: CourseMeeting[]
  userName?: string
}) {
  const router = useRouter()
  const [view, setView] = useState<'month' | 'week'>('week')
  const [cursor, setCursor] = useState(() => new Date())
  const [modal, setModal] = useState<ModalState | null>(null)
  const tip = useTooltip()

  // Hover handlers that pop the shared details card for any calendar item.
  const hover = (content: React.ReactNode) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) =>
      tip?.show(content, e.currentTarget.getBoundingClientRect()),
    onMouseLeave: () => tip?.hide(),
    onFocus: (e: React.FocusEvent<HTMLElement>) =>
      tip?.show(content, e.currentTarget.getBoundingClientRect()),
    onBlur: () => tip?.hide(),
  })

  const colorOf = useMemo(() => {
    const m = new Map(courses.map((c) => [c.course_id, c.hex_color]))
    return (id: string) => m.get(id) ?? 'var(--violet)'
  }, [courses])

  const nameOf = useMemo(() => {
    const m = new Map(courses.map((c) => [c.course_id, c.name]))
    return (id: string) => m.get(id) ?? 'Class'
  }, [courses])

  // True when a course is in session on the given day (YYYY-MM-DD), based on
  // its start/end dates. Used to hide class times outside the term.
  const activeOn = useMemo(() => {
    const m = new Map(
      courses.map((c) => [c.course_id, { start: c.start_date, end: c.end_date }])
    )
    return (courseId: string, dayYmd: string) => {
      const r = m.get(courseId)
      if (!r) return true
      return dayInRange(dayYmd, r.start, r.end)
    }
  }, [courses])

  // Group entries by local day.
  const byDay = useMemo(() => {
    const map = new Map<string, { events: CourseEvent[]; blocks: StudyBlock[] }>()
    const bucket = (k: string) => {
      if (!map.has(k)) map.set(k, { events: [], blocks: [] })
      return map.get(k)!
    }
    for (const ev of events) if (ev.due_date) bucket(keyOf(ev.due_date)).events.push(ev)
    for (const b of studyBlocks) bucket(keyOf(b.scheduled_at)).blocks.push(b)
    for (const v of map.values())
      v.blocks.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
    return map
  }, [events, studyBlocks])

  const todayKey = ymd(new Date())
  const refresh = () => router.refresh()

  async function handleReschedule(block: StudyBlock, newIso: string) {
    await updateStudyBlock({
      studyblock_id: block.studyblock_id,
      scheduled_at: newIso,
      duration_minutes: block.duration_minutes,
      block_type: block.block_type,
      prompt: block.prompt,
    })
    router.refresh()
  }

  const monthLabel = cursor.toLocaleDateString([], {
    month: 'long',
    year: 'numeric',
  })
  const weekStart = startOfWeek(cursor)
  const weekLabel = `${weekStart.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  })} – ${addDays(weekStart, 6).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`

  function step(dir: number) {
    const d = new Date(cursor)
    if (view === 'month') d.setMonth(d.getMonth() + dir)
    else d.setDate(d.getDate() + dir * 7)
    setCursor(d)
  }

  function renderChip(entry: {
    type: 'block' | 'event' | 'meeting'
    data: any
    date?: Date
  }) {
    if (entry.type === 'meeting') {
      const m: CourseMeeting = entry.data
      return (
        <span
          key={`m-${m.coursemeeting_id}`}
          className={`${s.chip} ${s.chipMeeting}`}
          style={{ ['--chip-color' as any]: colorOf(m.course_id) }}
          {...hover(
            <MeetingDetails
              meeting={m}
              courseName={nameOf(m.course_id)}
              color={colorOf(m.course_id)}
              date={entry.date}
            />
          )}
        >
          <span className={s.chipTime}>{clockLabel(m.start_time)}</span>
          <span className={s.chipLabel}>{nameOf(m.course_id)}</span>
        </span>
      )
    }
    if (entry.type === 'event') {
      const ev: CourseEvent = entry.data
      return (
        <button
          key={`e-${ev.courseevent_id}`}
          className={`${s.chip} ${s.chipDeadline}`}
          style={{ ['--chip-color' as any]: colorOf(ev.course_id) }}
          onClick={(e) => {
            e.stopPropagation()
            setModal({ kind: 'event', event: ev })
          }}
          {...hover(
            <EventDetails
              ev={ev}
              courseName={nameOf(ev.course_id)}
              color={colorOf(ev.course_id)}
            />
          )}
        >
          <span className={s.dot} />
          <span className={s.chipLabel}>{ev.title}</span>
        </button>
      )
    }
    const b: StudyBlock = entry.data
    return (
      <button
        key={`b-${b.studyblock_id}`}
        className={`${s.chip} ${b.completed_at ? s.chipDone : ''}`}
        style={{ ['--chip-color' as any]: colorOf(b.course_id) }}
        onClick={(e) => {
          e.stopPropagation()
          setModal({ kind: 'study', block: b })
        }}
        {...hover(
          <StudyBlockDetails
            block={b}
            courseName={nameOf(b.course_id)}
            color={colorOf(b.course_id)}
          />
        )}
      >
        <span className={s.chipTime}>{timeLabel(b.scheduled_at)}</span>
        <span className={s.chipLabel}>
          {b.completed_at ? '✓ ' : ''}
          {b.event_title ?? 'Study'}
        </span>
      </button>
    )
  }

  return (
    <div className={s.shell}>
      <nav className={s.appNav}>
        <Link href="/courses" className={s.navLink}>
          Courses &amp; syllabi
        </Link>
        <Link href="/profile" className={s.navLink}>
          Profile
        </Link>
        <div className={s.spacer} />
        <ThemeToggle />
        <form action="/auth/signout" method="post">
          <button type="submit" className={s.navLink}>
            Sign out
          </button>
        </form>
      </nav>

      <Toolbar
        title={userName ? `${userName}’s calendar` : 'Calendar'}
        view={view}
        setView={setView}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
        onToday={() => setCursor(new Date())}
        onAdd={() => setModal({ kind: courses.length === 0 ? 'event' : 'study' })}
        label={view === 'month' ? monthLabel : weekLabel}
      />

      {courses.length === 0 && (
        <div className={s.emptyBanner}>
          No courses yet — once you’re enrolled, your events and study sessions
          will show up on this calendar.
        </div>
      )}

      {view === 'month' ? (
        <>
          <div className={s.weekHead}>
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className={s.grid}>
            {Array.from({ length: 42 }).map((_, i) => {
              const day = addDays(startOfMonthGrid(cursor), i)
              const key = ymd(day)
              const inMonth = day.getMonth() === cursor.getMonth()
              const data = byDay.get(key)
              const dow = (day.getDay() + 6) % 7
              const dayMeetings = meetings.filter(
                (m) => m.day_of_week === dow && activeOn(m.course_id, key)
              )
              const items = [
                ...dayMeetings.map((d) => ({
                  type: 'meeting' as const,
                  data: d,
                  date: day,
                })),
                ...(data?.events ?? []).map((d) => ({ type: 'event' as const, data: d })),
                ...(data?.blocks ?? []).map((d) => ({ type: 'block' as const, data: d })),
              ]
              const shown = items.slice(0, 3)
              const extra = items.length - shown.length
              return (
                <div
                  key={key}
                  className={`${s.cell} ${inMonth ? '' : s.cellMuted} ${
                    key === todayKey ? s.today : ''
                  }`}
                  onClick={() =>
                    setModal({ kind: 'study', date: day.toISOString() })
                  }
                >
                  <span className={s.dayNum}>{day.getDate()}</span>
                  <div className={s.chips}>
                    {shown.map((it) => renderChip(it))}
                    {extra > 0 && (
                      <button
                        className={s.more}
                        onClick={(e) => {
                          e.stopPropagation()
                          setCursor(day)
                          setView('week')
                        }}
                      >
                        +{extra} more
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      ) : (
        <WeekGrid
          weekStart={weekStart}
          events={events}
          studyBlocks={studyBlocks}
          meetings={meetings}
          colorOf={colorOf}
          nameOf={nameOf}
          activeOn={activeOn}
          onOpenBlock={(b) => setModal({ kind: 'study', block: b })}
          onOpenEvent={(ev) => setModal({ kind: 'event', event: ev })}
          onCreateAt={(iso) => setModal({ kind: 'study', date: iso })}
          onReschedule={handleReschedule}
        />
      )}

      {courses.length > 0 && (
        <div className={s.legend}>
          {courses.map((c) => (
            <span key={c.course_id} className={s.legendItem}>
              <span
                className={s.legendSwatch}
                style={{ background: c.hex_color }}
              />
              {c.name}
            </span>
          ))}
        </div>
      )}

      {modal && (
        <EntryModal
          state={modal}
          courses={courses}
          events={events}
          onClose={() => setModal(null)}
          onSaved={refresh}
        />
      )}
    </div>
  )
}

function Toolbar({
  title,
  label,
  view,
  setView,
  onPrev,
  onNext,
  onToday,
  onAdd,
}: {
  title: string
  label: string
  view: 'month' | 'week'
  setView: (v: 'month' | 'week') => void
  onPrev: () => void
  onNext: () => void
  onToday: () => void
  onAdd: () => void
}) {
  return (
    <div className={s.toolbar}>
      <h1 className={s.title}>{title}</h1>
      <div className={s.nav}>
        <button className={s.iconBtn} onClick={onPrev} aria-label="Previous">
          ‹
        </button>
        <button className={s.todayBtn} onClick={onToday}>
          Today
        </button>
        <button className={s.iconBtn} onClick={onNext} aria-label="Next">
          ›
        </button>
        {label && <strong style={{ marginLeft: '0.4rem' }}>{label}</strong>}
      </div>
      <div className={s.spacer} />
      <div className={s.segmented}>
        <button data-active={view === 'month'} onClick={() => setView('month')}>
          Month
        </button>
        <button data-active={view === 'week'} onClick={() => setView('week')}>
          Week
        </button>
      </div>
      <button className={s.addBtn} onClick={onAdd}>
        + Add
      </button>
    </div>
  )
}
