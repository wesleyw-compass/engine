'use client'

import { useRef, useState } from 'react'
import s from './calendar.module.css'
import type { CourseEvent, CourseMeeting, StudyBlock } from '@/lib/types'
import { useTooltip } from './tooltip'
import {
  EventDetails,
  MeetingDetails,
  StudyBlockDetails,
} from './item-details'

const START_HOUR = 7
const END_HOUR = 22
const HOUR_PX = 72
const SNAP_MIN = 15
const PX_PER_MIN = HOUR_PX / 60
const TOTAL_PX = (END_HOUR - START_HOUR) * HOUR_PX
// Default "work hours" band highlighted on the grid (8 AM – 5 PM).
const WORK_START_HOUR = 8
const WORK_END_HOUR = 17
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function ymd(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
function addDays(d: Date, n: number) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}
function minutesOfDay(iso: string) {
  const d = new Date(iso)
  return d.getHours() * 60 + d.getMinutes()
}
// Minutes-since-midnight for a "HH:MM" / "HH:MM:SS" wall-clock string.
function minutesOfClock(t: string) {
  const [h, m] = t.split(':')
  return Number(h) * 60 + Number(m)
}
function clockLabel(t: string) {
  const [h, m] = t.split(':')
  const d = new Date()
  d.setHours(Number(h), Number(m), 0, 0)
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}
function fmtHour(h: number) {
  const am = h < 12 || h === 24
  const hr = h % 12 === 0 ? 12 : h % 12
  return `${hr} ${am ? 'AM' : 'PM'}`
}
function fmtHalfHour(h: number) {
  const hr = h % 12 === 0 ? 12 : h % 12
  return `${hr}:30`
}
function snap(min: number) {
  return Math.round(min / SNAP_MIN) * SNAP_MIN
}

type DragState = {
  block: StudyBlock
  grabOffsetY: number
  moved: boolean
  topPx: number
  col: number
}

export default function WeekGrid({
  weekStart,
  events,
  studyBlocks,
  meetings,
  colorOf,
  nameOf,
  activeOn,
  onOpenBlock,
  onOpenEvent,
  onCreateAt,
  onReschedule,
}: {
  weekStart: Date
  events: CourseEvent[]
  studyBlocks: StudyBlock[]
  meetings: CourseMeeting[]
  colorOf: (courseId: string) => string
  nameOf: (courseId: string) => string
  activeOn: (courseId: string, dayYmd: string) => boolean
  onOpenBlock: (b: StudyBlock) => void
  onOpenEvent: (e: CourseEvent) => void
  onCreateAt: (iso: string) => void
  onReschedule: (b: StudyBlock, newIso: string) => void
}) {
  const colsRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const dragRef = useRef<DragState | null>(null)
  dragRef.current = drag

  const tip = useTooltip()
  // Hover handlers that pop the shared details card for any calendar item.
  const hover = (content: React.ReactNode) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) =>
      tip?.show(content, e.currentTarget.getBoundingClientRect()),
    onMouseLeave: () => tip?.hide(),
  })

  const todayKey = ymd(new Date())
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  function dayKey(d: Date) {
    return ymd(d)
  }
  function blocksFor(d: Date) {
    const k = dayKey(d)
    return studyBlocks.filter((b) => ymd(new Date(b.scheduled_at)) === k)
  }
  function deadlinesFor(d: Date) {
    const k = dayKey(d)
    return events.filter((e) => e.due_date && ymd(new Date(e.due_date)) === k)
  }
  // Recurring class times land on a weekday (Monday-first 0–6 in the data),
  // and only while the course is in session (start/end dates).
  function meetingsFor(d: Date) {
    const dow = (d.getDay() + 6) % 7
    const k = ymd(d)
    return meetings.filter(
      (m) => m.day_of_week === dow && activeOn(m.course_id, k)
    )
  }

  function colFromX(clientX: number) {
    const rect = colsRef.current!.getBoundingClientRect()
    const w = rect.width / 7
    return Math.max(0, Math.min(6, Math.floor((clientX - rect.left) / w)))
  }
  function topFromY(clientY: number, grabOffsetY: number, height: number) {
    const rect = colsRef.current!.getBoundingClientRect()
    let top = clientY - rect.top - grabOffsetY
    top = Math.max(0, Math.min(TOTAL_PX - height, top))
    return top
  }

  function startBlockDrag(e: React.PointerEvent, block: StudyBlock) {
    e.stopPropagation()
    tip?.hide()
    const target = e.currentTarget as HTMLElement
    const rect = target.getBoundingClientRect()
    const grabOffsetY = e.clientY - rect.top
    const startMin = minutesOfDay(block.scheduled_at) - START_HOUR * 60
    setDrag({
      block,
      grabOffsetY,
      moved: false,
      topPx: startMin * PX_PER_MIN,
      col: days.findIndex((d) => ymd(d) === ymd(new Date(block.scheduled_at))),
    })
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  function onMove(e: PointerEvent) {
    const d = dragRef.current
    if (!d) return
    const height = d.block.duration_minutes * PX_PER_MIN
    const topPx = topFromY(e.clientY, d.grabOffsetY, height)
    const col = colFromX(e.clientX)
    const next = { ...d, topPx, col, moved: true }
    dragRef.current = next
    setDrag(next)
  }

  function onUp() {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    const d = dragRef.current
    if (!d) return
    if (!d.moved) {
      onOpenBlock(d.block)
      setDrag(null)
      return
    }
    const newMin = START_HOUR * 60 + snap(d.topPx / PX_PER_MIN)
    const target = addDays(weekStart, d.col)
    target.setHours(Math.floor(newMin / 60), newMin % 60, 0, 0)
    onReschedule(d.block, target.toISOString())
    setDrag(null)
  }

  function onColumnClick(e: React.MouseEvent, day: Date) {
    // Ignore clicks that originated on a block (handled by the block itself).
    if ((e.target as HTMLElement).closest('[data-block]')) return
    const rect = colsRef.current!.getBoundingClientRect()
    const y = e.clientY - rect.top
    const min = START_HOUR * 60 + snap(y / PX_PER_MIN)
    const target = new Date(day)
    target.setHours(Math.floor(min / 60), min % 60, 0, 0)
    onCreateAt(target.toISOString())
  }

  const hours = Array.from(
    { length: END_HOUR - START_HOUR + 1 },
    (_, i) => START_HOUR + i
  )

  return (
    <div className={s.hourWrap}>
      {/* Day headers + all-day deadlines */}
      <div className={s.hourHead}>
        <div className={s.gutterHead} />
        {days.map((d, i) => (
          <div
            key={i}
            className={`${s.dayHead} ${ymd(d) === todayKey ? s.dayHeadToday : ''} ${
              i === 0 || i === 6 ? s.weekendHead : ''
            }`}
          >
            <small>{WEEKDAYS[i]}</small>
            <strong>{d.getDate()}</strong>
            <div className={s.allDay}>
              {deadlinesFor(d).map((ev) => (
                <button
                  key={ev.courseevent_id}
                  className={`${s.chip} ${s.chipDeadline}`}
                  style={{ ['--chip-color' as any]: colorOf(ev.course_id) }}
                  onClick={() => onOpenEvent(ev)}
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
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Scrollable time grid */}
      <div className={s.hourBody}>
        <div className={s.gutter}>
          {hours.map((h) => (
            <div key={h} className={s.gutterCell} style={{ height: HOUR_PX }}>
              <span>{fmtHour(h)}</span>
              <span className={s.gutterHalf}>{fmtHalfHour(h)}</span>
            </div>
          ))}
        </div>

        <div className={s.cols} ref={colsRef} style={{ height: TOTAL_PX }}>
          {/* default work-hours highlight (8 AM – 5 PM) */}
          <div
            className={s.workHours}
            style={{
              top: (WORK_START_HOUR - START_HOUR) * HOUR_PX,
              height: (WORK_END_HOUR - WORK_START_HOUR) * HOUR_PX,
            }}
          />
          {/* hour lines */}
          {hours.slice(0, -1).map((h, i) => (
            <div
              key={h}
              className={s.hourLine}
              style={{ top: (i + 1) * HOUR_PX }}
            />
          ))}
          {/* half-hour lines */}
          {hours.slice(0, -1).map((h, i) => (
            <div
              key={`half-${h}`}
              className={s.halfHourLine}
              style={{ top: i * HOUR_PX + HOUR_PX / 2 }}
            />
          ))}
          {/* quarter-hour lines (:15 and :45) */}
          {hours.slice(0, -1).flatMap((h, i) => [
            <div
              key={`q1-${h}`}
              className={s.quarterHourLine}
              style={{ top: i * HOUR_PX + HOUR_PX / 4 }}
            />,
            <div
              key={`q3-${h}`}
              className={s.quarterHourLine}
              style={{ top: i * HOUR_PX + (HOUR_PX * 3) / 4 }}
            />,
          ])}

          {days.map((day, ci) => (
            <div
              key={ci}
              className={`${s.dayCol} ${ci === 0 || ci === 6 ? s.weekendCol : ''} ${
                ymd(day) === todayKey ? s.todayCol : ''
              }`}
              onClick={(e) => onColumnClick(e, day)}
            >
              {meetingsFor(day).map((m) => {
                const startMin = minutesOfClock(m.start_time)
                const endMin = minutesOfClock(m.end_time)
                if (endMin <= START_HOUR * 60 || startMin >= END_HOUR * 60) {
                  return null
                }
                const top =
                  (Math.max(startMin, START_HOUR * 60) - START_HOUR * 60) *
                  PX_PER_MIN
                const bottom = Math.min(endMin, END_HOUR * 60)
                const height =
                  (bottom - Math.max(startMin, START_HOUR * 60)) * PX_PER_MIN
                return (
                  <div
                    key={m.coursemeeting_id}
                    className={s.meetingTile}
                    style={{
                      top,
                      height: Math.max(height, 18),
                      ['--chip-color' as any]: colorOf(m.course_id),
                    }}
                    {...hover(
                      <MeetingDetails
                        meeting={m}
                        courseName={nameOf(m.course_id)}
                        color={colorOf(m.course_id)}
                        date={day}
                      />
                    )}
                  >
                    <span className={s.tileTime}>{clockLabel(m.start_time)}</span>
                    <span className={s.tileLabel}>{nameOf(m.course_id)}</span>
                  </div>
                )
              })}
              {blocksFor(day).map((b) => {
                const isDragging = drag?.block.studyblock_id === b.studyblock_id
                const height = b.duration_minutes * PX_PER_MIN
                const top = isDragging
                  ? drag!.topPx
                  : (minutesOfDay(b.scheduled_at) - START_HOUR * 60) * PX_PER_MIN
                const leftCol = isDragging ? drag!.col : ci
                // When dragging across columns, render via translateX offset.
                const colShift = isDragging ? leftCol - ci : 0
                return (
                  <div
                    key={b.studyblock_id}
                    data-block
                    className={`${s.tile} ${b.completed_at ? s.tileDone : ''} ${
                      isDragging ? s.tileDragging : ''
                    }`}
                    style={{
                      top,
                      height: Math.max(height, 18),
                      ['--chip-color' as any]: colorOf(b.course_id),
                      transform: colShift
                        ? `translateX(${colShift * 100}%)`
                        : undefined,
                    }}
                    onPointerDown={(e) => startBlockDrag(e, b)}
                    {...hover(
                      <StudyBlockDetails
                        block={b}
                        courseName={nameOf(b.course_id)}
                        color={colorOf(b.course_id)}
                      />
                    )}
                  >
                    <span className={s.tileTime}>
                      {new Date(b.scheduled_at).toLocaleTimeString([], {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className={s.tileLabel}>
                      {b.completed_at ? '✓ ' : ''}
                      {b.event_title ?? 'Study'}
                    </span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <p className={s.dragHint}>Tip: drag a study block to reschedule it. Click an empty slot to add one.</p>
    </div>
  )
}
