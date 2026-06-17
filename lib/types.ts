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
}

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

export const DEFAULT_COURSE_COLOR = '#2563eb'
export const COMPLETION_POINTS = 10
