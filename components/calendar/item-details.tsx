import s from './calendar.module.css'
import {
  WEEKDAY_LABELS_FULL,
  type CourseEvent,
  type CourseMeeting,
  type StudyBlock,
} from '@/lib/types'

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function clockLabel(t: string) {
  const [h, m] = t.split(':')
  const d = new Date()
  d.setHours(Number(h), Number(m), 0, 0)
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function fmtDate(d: Date) {
  return d.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function Head({ color, title }: { color: string; title: string }) {
  return (
    <div className={s.hoverHead}>
      <span className={s.hoverDot} style={{ background: color }} />
      <span className={s.hoverTitle}>{title}</span>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className={s.hoverRow}>
      <span className={s.hoverLabel}>{label}</span>
      <span className={s.hoverValue}>{value}</span>
    </div>
  )
}

export function EventDetails({
  ev,
  courseName,
  color,
}: {
  ev: CourseEvent
  courseName: string
  color: string
}) {
  return (
    <>
      <Head color={color} title={ev.title} />
      {ev.type && <span className={s.hoverBadge}>{ev.type}</span>}
      <div className={s.hoverMeta}>
        <Row label="Course" value={courseName} />
        {ev.due_date && <Row label="Due" value={fmtDateTime(ev.due_date)} />}
        {ev.grade_weight != null && (
          <Row label="Weight" value={`${ev.grade_weight}%`} />
        )}
      </div>
    </>
  )
}

export function StudyBlockDetails({
  block,
  courseName,
  color,
}: {
  block: StudyBlock
  courseName: string
  color: string
}) {
  return (
    <>
      <Head color={color} title={block.event_title ?? 'Study session'} />
      {block.block_type && (
        <span className={s.hoverBadge}>{block.block_type}</span>
      )}
      <div className={s.hoverMeta}>
        <Row label="Course" value={courseName} />
        <Row label="When" value={fmtDateTime(block.scheduled_at)} />
        <Row label="Duration" value={`${block.duration_minutes} min`} />
        <Row
          label="Status"
          value={
            block.completed_at
              ? `Completed${
                  block.points_awarded != null
                    ? ` (+${block.points_awarded} pts)`
                    : ''
                }`
              : 'Scheduled'
          }
        />
      </div>
      {block.prompt && <p className={s.hoverPrompt}>{block.prompt}</p>}
    </>
  )
}

export function MeetingDetails({
  meeting,
  courseName,
  color,
  date,
}: {
  meeting: CourseMeeting
  courseName: string
  color: string
  date?: Date
}) {
  return (
    <>
      <Head color={color} title={courseName} />
      <span className={s.hoverBadge}>Class meeting</span>
      <div className={s.hoverMeta}>
        <Row
          label="Date"
          value={date ? fmtDate(date) : WEEKDAY_LABELS_FULL[meeting.day_of_week]}
        />
        <Row
          label="Time"
          value={`${clockLabel(meeting.start_time)}–${clockLabel(
            meeting.end_time
          )}`}
        />
        {meeting.location && <Row label="Location" value={meeting.location} />}
      </div>
    </>
  )
}
