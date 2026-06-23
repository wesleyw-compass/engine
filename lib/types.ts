// Types mirror the Supabase tables this feature reads/writes.

export type Course = {
  course_id: string
  name: string
  start_date: string | null
  end_date: string | null
  school_name: string | null
  hex_color: string
}

export type CourseEvent = {
  courseevent_id: string
  course_id: string
  type: string
  title: string
  due_date: string | null // timestamptz ISO string
  grade_weight: number | null
  topic_info: unknown | null
}

export type StudyBlock = {
  studyblock_id: string
  courseevent_id: string
  course_id: string // flattened from the joined course event
  event_title: string | null
  scheduled_at: string // timestamptz ISO string
  duration_minutes: number
  block_type: string | null
  prompt: string | null
  completed_at: string | null
  points_awarded: number | null
}

export type CalendarData = {
  courses: Course[]
  events: CourseEvent[]
  studyBlocks: StudyBlock[]
  meetings: CourseMeeting[]
}

/**
 * A recurring weekly meeting time for a course (e.g. "Mon 10:00–10:50").
 * day_of_week is Monday-first: 0 = Monday … 6 = Sunday.
 */
export type CourseMeeting = {
  coursemeeting_id: string
  course_id: string
  day_of_week: number
  start_time: string // "HH:MM" or "HH:MM:SS"
  end_time: string
  location: string | null
}

// Monday-first weekday labels, indexed to day_of_week (0 = Monday).
export const WEEKDAY_LABELS = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
] as const

// Full weekday names, indexed to day_of_week (0 = Monday).
export const WEEKDAY_LABELS_FULL = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const


/**
 * IMPORTANT: courseevents.type and studyblocks.block_type are Postgres ENUMs
 * (USER-DEFINED) in your schema. These lists must match the values defined in
 * your database, or inserts will fail. Adjust them to your actual enum values.
 */
export const COURSE_EVENT_TYPES = [
  'assignment',
  'exam',
  'quiz',
  'project',
  'reading',
  'lecture',
  'other',
] as const

export const STUDY_BLOCK_TYPES = [
  'review',
  'practice',
  'reading',
  'flashcards',
  'problem_set',
  'other',
] as const

export const DEFAULT_COURSE_COLOR = '#6c4cf1'
export const COMPLETION_POINTS = 10
