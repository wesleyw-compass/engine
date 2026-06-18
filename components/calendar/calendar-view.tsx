'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import s from './calendar.module.css'
import EntryModal, { type ModalState } from './entry-modal'
import ProfileModal from './profile-modal'
import type { Course, CourseEvent, StudyBlock } from '@/lib/types'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const HOURS = Array.from({ length: 24 }, (_, h) => h)
const HOUR_HEIGHT = 48 // px per hour in the week time grid

function hourLabel(h: number) {
  const ampm = h < 12 ? 'AM' : 'PM'
  const hr = h % 12 === 0 ? 12 : h % 12
  return `${hr} ${ampm}`
}
function minutesOfDay(iso: string) {
  const d = new Date(iso)
  return d.getHours() * 60 + d.getMinutes()
}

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
  d.setDate(d.getDate() - mondayIndex(d))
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
  userName,
  firstName = '',
  lastName = '',
  hasProfile = false,
}: {
  courses: Course[]
  events: CourseEvent[]
  studyBlocks: StudyBlock[]
  userName?: string
  firstName?: string
  lastName?: string
  hasProfile?: boolean
}) {
  const router = useRouter()
  const [view, setView] = useState<'month' | 'week'>('month')
  const [cursor, setCursor] = useState(() => new Date())
  const [modal, setModal] = useState<ModalState | null>(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const weekBodyRef = useRef<HTMLDivElement>(null)

  // When the week view opens, scroll to a sensible part of the day.
  useEffect(() => {
    if (view === 'week' && weekBodyRef.current) {
      weekBodyRef.current.scrollTop = 7 * HOUR_HEIGHT
    }
  }, [view, cursor])

  const colorOf = useMemo(() => {
    const m = new Map(courses.map((c) => [c.course_id, c.hex_color]))
    return (id: string) => m.get(id) ?? 'var(--violet)'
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
  })}`

  function step(dir: number) {
    const d = new Date(cursor)
    if (view === 'month') d.setMonth(d.getMonth() + dir)
    else d.setDate(d.getDate() + dir * 7)
    setCursor(d)
  }

  function renderChip(entry: { type: 'block' | 'event'; data: any }) {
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
          title={`${ev.title} (${ev.type})`}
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
        title={b.event_title ?? 'Study session'}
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
      <Toolbar
        title={userName ? `${userName}’s calendar` : 'Calendar'}
        view={view}
        setView={setView}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
        onToday={() => setCursor(new Date())}
        onAdd={() => setModal({ kind: 'study' })}
        onProfile={hasProfile ? () => setProfileOpen(true) : undefined}
        label={view === 'month' ? monthLabel : weekLabel}
      />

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
              const items = [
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
        <div className={s.weekTime}>
          <div className={s.weekTimeHead}>
            <div className={s.gutterCorner} />
            {Array.from({ length: 7 }).map((_, i) => {
              const day = addDays(weekStart, i)
              const key = ymd(day)
              return (
                <div
                  key={key}
                  className={`${s.weekTimeHeadCell} ${
                    key === todayKey ? s.weekColToday : ''
                  }`}
                >
                  <small>{WEEKDAYS[i]}</small>
                  <strong>{day.getDate()}</strong>
                </div>
              )
            })}
          </div>
          <div className={s.weekTimeBody} ref={weekBodyRef}>
            <div className={s.gutter} style={{ height: 24 * HOUR_HEIGHT }}>
              {HOURS.map((h) => (
                <div
                  key={h}
                  className={s.gutterHour}
                  style={{ height: HOUR_HEIGHT }}
                >
                  {h > 0 && <span>{hourLabel(h)}</span>}
                </div>
              ))}
            </div>
            {Array.from({ length: 7 }).map((_, i) => {
              const day = addDays(weekStart, i)
              const key = ymd(day)
              const data = byDay.get(key)
              const items = [
                ...(data?.events ?? []).map((d) => ({
                  type: 'event' as const,
                  data: d,
                })),
                ...(data?.blocks ?? []).map((d) => ({
                  type: 'block' as const,
                  data: d,
                })),
              ]
              return (
                <div
                  key={key}
                  className={`${s.dayCol} ${key === todayKey ? s.dayColToday : ''}`}
                  style={{ height: 24 * HOUR_HEIGHT }}
                >
                  {HOURS.map((h) => (
                    <div
                      key={h}
                      className={s.hourLine}
                      style={{ height: HOUR_HEIGHT }}
                      onClick={() => {
                        const slot = new Date(day)
                        slot.setHours(h, 0, 0, 0)
                        setModal({ kind: 'study', date: slot.toISOString() })
                      }}
                    />
                  ))}
                  {items.map((it) => {
                    const iso =
                      it.type === 'event'
                        ? (it.data as CourseEvent).due_date
                        : (it.data as StudyBlock).scheduled_at
                    if (!iso) return null
                    const top = (minutesOfDay(iso) / 60) * HOUR_HEIGHT
                    const minutes =
                      it.type === 'block'
                        ? (it.data as StudyBlock).duration_minutes || 30
                        : 30
                    const height = Math.max(
                      22,
                      (minutes / 60) * HOUR_HEIGHT
                    )
                    return (
                      <div
                        key={
                          it.type === 'event'
                            ? `e-${(it.data as CourseEvent).courseevent_id}`
                            : `b-${(it.data as StudyBlock).studyblock_id}`
                        }
                        className={s.weekEvent}
                        style={{ top, height }}
                      >
                        {renderChip(it)}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      )}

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

      {modal && (
        <EntryModal
          state={modal}
          courses={courses}
          events={events}
          onClose={() => setModal(null)}
          onSaved={refresh}
        />
      )}

      {profileOpen && (
        <ProfileModal
          firstName={firstName}
          lastName={lastName}
          onClose={() => setProfileOpen(false)}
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
  onProfile,
}: {
  title: string
  label: string
  view: 'month' | 'week'
  setView: (v: 'month' | 'week') => void
  onPrev: () => void
  onNext: () => void
  onToday: () => void
  onAdd: () => void
  onProfile?: () => void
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
      {onProfile && (
        <button className={s.todayBtn} onClick={onProfile}>
          Profile
        </button>
      )}
      <button className={s.addBtn} onClick={onAdd}>
        + Add
      </button>
    </div>
  )
}
