'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { COURSE_EVENT_TYPES } from '@/lib/types'
import { addCourseForUser, attachSyllabusToCourse } from './actions'

export type ProposedEvent = {
  title: string
  type: string
  due_date: string | null // ISO-ish string ("YYYY-MM-DD" or full datetime) or null
  grade_weight: number | null
}

// High-level course context extracted from the syllabus.
export type ParsedSummary = {
  instructor: string | null
  contact: string | null
  meeting_times: string | null
  location: string | null
  grading: string | null
  textbooks: string[]
  description: string | null
}

// A recurring weekly meeting slot extracted from the syllabus.
// days use the app's Monday-first indexing: 0 = Monday … 6 = Sunday.
export type ParsedMeeting = {
  days: number[]
  start_time: string // "HH:MM"
  end_time: string // "HH:MM"
}

// Course-level details extracted from the syllabus, enough to create a course.
export type ParsedCourse = {
  name: string | null
  school: string | null
  term_start: string | null // "YYYY-MM-DD"
  term_end: string | null // "YYYY-MM-DD"
  meetings: ParsedMeeting[]
}

// The full blob stored on syllabuses.parsed_data.
export type ParsedData = {
  status?: string
  original_name?: string | null
  uploaded_at?: string | null
  parsed_at?: string | null
  imported_at?: string | null
  imported_count?: number | null
  summary?: ParsedSummary | null
  proposed?: ProposedEvent[]
}

const EXTRACTION_PROMPT = `You are extracting key information from a course syllabus.
Return ONLY a JSON object (no prose, no markdown fences) with this exact shape:
{
  "course": {
    "name": string | null,           // the course title, e.g. "Intro to Computer Science"
    "school": string | null,         // the university / institution name
    "term_start": string | null,     // "YYYY-MM-DD" first day of the term, or null
    "term_end": string | null,       // "YYYY-MM-DD" last day of the term, or null
    "meetings": [                     // recurring weekly class meeting times
      {
        "days": number[],            // 0=Mon,1=Tue,2=Wed,3=Thu,4=Fri,5=Sat,6=Sun
        "start_time": string,        // "HH:MM" in 24-hour time
        "end_time": string           // "HH:MM" in 24-hour time
      }
    ]
  },
  "summary": {
    "instructor": string | null,     // instructor name(s)
    "contact": string | null,        // email or contact info
    "meeting_times": string | null,  // when the class meets, as written
    "location": string | null,       // room / building / online
    "grading": string | null,        // short grading breakdown or policy
    "textbooks": string[],           // required texts; [] if none stated
    "description": string | null     // 1-2 sentence course overview
  },
  "events": [
    {
      "title": string,               // e.g. "Midterm Exam 1", "Problem Set 3"
      "type": one of ${JSON.stringify(COURSE_EVENT_TYPES)},
      "due_date": string | null,     // "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm"; null if none
      "grade_weight": number | null  // percent of final grade as an integer, or null
    }
  ]
}
Rules:
- For "course.meetings", group days that share the same start/end time into a single entry. Use [] if no recurring meeting time is stated.
- For "course.name"/"course.school", use null if not clearly stated. Do NOT guess.
- For "events", include assignments, exams, quizzes, projects, and other graded or scheduled deliverables.
- Do NOT invent dates. If a date is not stated, use null.
- If the year is not explicit, infer it from the syllabus term if possible; otherwise null the date.
- Map each item to the closest "type" value; use "other" if none fit.
- Use null (or [] for arrays) for any field not present in the syllabus.
Return {"course": {...}, "summary": {...}, "events": []} if little is found.`

type SupabaseClient = Awaited<ReturnType<typeof createClient>>

type Extraction = {
  events: ProposedEvent[]
  summary: ParsedSummary
  course: ParsedCourse
}

/**
 * Downloads a syllabus file from Storage and turns it into the model "content"
 * blocks (a PDF document, or extracted text for .docx / .txt / .md).
 */
async function buildContentFromFile(
  supabase: SupabaseClient,
  filePath: string
): Promise<{ content: any[] } | { error: string }> {
  const { data: blob, error: dlErr } = await supabase.storage
    .from('syllabuses')
    .download(filePath)
  if (dlErr || !blob) {
    return { error: dlErr?.message ?? 'Could not download the syllabus file.' }
  }

  const buf = Buffer.from(await blob.arrayBuffer())
  const lower = filePath.toLowerCase()

  const content: any[] = []
  if (lower.endsWith('.pdf')) {
    content.push({
      type: 'document',
      source: {
        type: 'base64',
        media_type: 'application/pdf',
        data: buf.toString('base64'),
      },
    })
  } else if (/\.(txt|md)$/.test(lower)) {
    content.push({
      type: 'text',
      text: `Syllabus contents:\n\n${buf.toString('utf-8')}`,
    })
  } else if (lower.endsWith('.docx')) {
    // Extract the raw text from the Word document, then treat it as text.
    let docText = ''
    try {
      const mammoth = (await import('mammoth')).default
      const result = await mammoth.extractRawText({ buffer: buf })
      docText = result.value ?? ''
    } catch (e: any) {
      return {
        error: `Could not read the Word document: ${e?.message ?? 'unknown'}`,
      }
    }
    if (!docText.trim()) {
      return { error: 'The Word document appears to be empty or unreadable.' }
    }
    content.push({
      type: 'text',
      text: `Syllabus contents:\n\n${docText}`,
    })
  } else {
    return {
      error:
        'Automatic parsing supports PDF, Word (.docx), or text syllabi. Legacy .doc files are not supported — please save as .docx or PDF.',
    }
  }
  content.push({ type: 'text', text: EXTRACTION_PROMPT })
  return { content }
}

/**
 * Sends the prepared content to Claude and normalizes the JSON it returns into
 * the course details, summary, and proposed events.
 */
async function runExtraction(
  content: any[]
): Promise<Extraction | { error: string }> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return {
      error:
        'ANTHROPIC_API_KEY is not set. Add it to your environment to enable parsing.',
    }
  }

  let resp: Response
  try {
    resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 4000,
        messages: [{ role: 'user', content }],
      }),
    })
  } catch (e: any) {
    return { error: `Request to the model failed: ${e?.message ?? 'unknown'}` }
  }

  if (!resp.ok) {
    const t = await resp.text()
    return { error: `Parsing failed (${resp.status}). ${t.slice(0, 200)}` }
  }

  const data = await resp.json()
  const text: string = (data.content ?? [])
    .filter((b: any) => b.type === 'text')
    .map((b: any) => b.text)
    .join('\n')

  let obj: any = {}
  try {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    obj = JSON.parse(text.slice(start, end + 1))
  } catch {
    return { error: 'Could not read valid data from the syllabus.' }
  }

  const rawEvents = Array.isArray(obj.events) ? obj.events : []
  const events = rawEvents
    .map((e: any) => normalize(e))
    .filter((e: ProposedEvent | null): e is ProposedEvent => !!e && !!e.title)

  return {
    events,
    summary: normalizeSummary(obj.summary),
    course: normalizeCourse(obj.course),
  }
}

/**
 * Reads the syllabus file linked to a course, asks Claude to extract a list of
 * proposed course events, stores them on syllabuses.parsed_data, and returns
 * them for the user to verify. Does NOT create any courseevents.
 */
export async function parseSyllabus(input: {
  course_id: string
}): Promise<{ events: ProposedEvent[]; summary: ParsedSummary } | { error: string }> {
  const supabase = await createClient()

  const { data: course } = await supabase
    .from('courses')
    .select('syllabus_id')
    .eq('course_id', input.course_id)
    .single()
  if (!course?.syllabus_id) return { error: 'No syllabus linked to this course.' }

  const { data: syl } = await supabase
    .from('syllabuses')
    .select('file, parsed_data')
    .eq('syllabus_id', course.syllabus_id)
    .single()
  if (!syl?.file) return { error: 'Syllabus file not found.' }

  const built = await buildContentFromFile(supabase, syl.file)
  if ('error' in built) return built

  const result = await runExtraction(built.content)
  if ('error' in result) return result
  const { events, summary } = result

  // Persist proposals + context so they survive a reload (still not imported).
  await supabase
    .from('syllabuses')
    .update({
      parsed_data: {
        ...((syl.parsed_data as ParsedData) ?? {}),
        status: 'parsed',
        proposed: events,
        summary,
        parsed_at: new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    })
    .eq('syllabus_id', course.syllabus_id)

  return { events, summary }
}

/**
 * Parses an already-uploaded syllabus file (by Storage path) that is NOT yet
 * linked to any course, returning the course details, context, and proposed
 * events so the user can review them before a course is created. Writes nothing.
 */
export async function parseSyllabusUpload(input: {
  file_path: string
}): Promise<Extraction | { error: string }> {
  const supabase = await createClient()

  const built = await buildContentFromFile(supabase, input.file_path)
  if ('error' in built) return built

  return runExtraction(built.content)
}

function normalizeCourse(c: any): ParsedCourse {
  const str = (v: any) =>
    typeof v === 'string' && v.trim() ? v.trim() : null
  const date = (v: any) => {
    if (typeof v !== 'string') return null
    const t = v.trim()
    return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null
  }
  const meetings = Array.isArray(c?.meetings)
    ? c.meetings
        .map((m: any) => normalizeParsedMeeting(m))
        .filter((m: ParsedMeeting | null): m is ParsedMeeting => !!m)
    : []
  return {
    name: str(c?.name),
    school: str(c?.school),
    term_start: date(c?.term_start),
    term_end: date(c?.term_end),
    meetings,
  }
}

function normalizeParsedMeeting(m: any): ParsedMeeting | null {
  const time = (v: any): string | null => {
    if (typeof v !== 'string') return null
    const match = /^(\d{1,2}):(\d{2})/.exec(v.trim())
    if (!match) return null
    const hh = String(Math.min(23, Math.max(0, Number(match[1])))).padStart(2, '0')
    return `${hh}:${match[2]}`
  }
  const start_time = time(m?.start_time)
  const end_time = time(m?.end_time)
  if (!start_time || !end_time || end_time <= start_time) return null

  const days = Array.isArray(m?.days)
    ? (Array.from(
        new Set(
          m.days
            .map((d: any) => Number(d))
            .filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6)
        )
      ) as number[]).sort((a, b) => a - b)
    : []
  if (days.length === 0) return null

  return { days, start_time, end_time }
}

function normalizeSummary(s: any): ParsedSummary {
  const str = (v: any) =>
    typeof v === 'string' && v.trim() ? v.trim() : null
  const textbooks = Array.isArray(s?.textbooks)
    ? s.textbooks
        .filter((b: any) => typeof b === 'string' && b.trim())
        .map((b: string) => b.trim())
    : []
  return {
    instructor: str(s?.instructor),
    contact: str(s?.contact),
    meeting_times: str(s?.meeting_times),
    location: str(s?.location),
    grading: str(s?.grading),
    textbooks,
    description: str(s?.description),
  }
}

function normalize(e: any): ProposedEvent | null {
  if (!e || typeof e.title !== 'string') return null
  const type = (COURSE_EVENT_TYPES as readonly string[]).includes(e.type)
    ? e.type
    : 'other'
  let due: string | null = null
  if (typeof e.due_date === 'string' && e.due_date.trim()) {
    due = /^\d{4}-\d{2}-\d{2}$/.test(e.due_date.trim())
      ? `${e.due_date.trim()}T23:59`
      : e.due_date.trim()
  }
  const weight =
    e.grade_weight === null || e.grade_weight === undefined
      ? null
      : Number(e.grade_weight)
  return {
    title: e.title.trim(),
    type,
    due_date: due,
    grade_weight: Number.isFinite(weight as number) ? (weight as number) : null,
  }
}

/**
 * Creates the approved (user-verified) events as courseevents rows.
 */
export async function importCourseEvents(input: {
  course_id: string
  events: ProposedEvent[]
}): Promise<{ ok: true; count: number } | { error: string }> {
  const supabase = await createClient()

  const rows = input.events
    .filter((e) => e.title.trim())
    .map((e) => ({
      course_id: input.course_id,
      type: e.type,
      title: e.title.trim(),
      due_date: e.due_date ? new Date(e.due_date).toISOString() : null,
      grade_weight: e.grade_weight ?? null,
    }))

  if (rows.length === 0) return { error: 'No events selected to import.' }

  const { error } = await supabase.from('courseevents').insert(rows)
  if (error) return { error: error.message }

  // Mark the syllabus as imported (preserving the parsed context/proposals).
  const { data: course } = await supabase
    .from('courses')
    .select('syllabus_id')
    .eq('course_id', input.course_id)
    .single()
  if (course?.syllabus_id) {
    const { data: sylRow } = await supabase
      .from('syllabuses')
      .select('parsed_data')
      .eq('syllabus_id', course.syllabus_id)
      .single()
    await supabase
      .from('syllabuses')
      .update({
        parsed_data: {
          ...((sylRow?.parsed_data as ParsedData) ?? {}),
          status: 'imported',
          imported_count: rows.length,
          imported_at: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      })
      .eq('syllabus_id', course.syllabus_id)
  }

  revalidatePath('/courses')
  revalidatePath('/calendar')
  return { ok: true, count: rows.length }
}

/**
 * Returns the stored parsed_data blob for a course's syllabus so the user can
 * preview the extracted context and proposed events at any time.
 */
export async function getParsedSyllabus(input: {
  course_id: string
}): Promise<{ data: ParsedData | null } | { error: string }> {
  const supabase = await createClient()

  const { data: course } = await supabase
    .from('courses')
    .select('syllabus_id')
    .eq('course_id', input.course_id)
    .single()
  if (!course?.syllabus_id) return { error: 'No syllabus linked to this course.' }

  const { data: syl } = await supabase
    .from('syllabuses')
    .select('parsed_data')
    .eq('syllabus_id', course.syllabus_id)
    .single()

  return { data: (syl?.parsed_data as ParsedData) ?? null }
}

/**
 * Creates a brand-new course (plus its weekly schedule) directly from an
 * already-uploaded syllabus file, links the file to it, and optionally imports
 * the verified events — all in one step. Used by the "Create from syllabus"
 * flow where the user never filled in the manual add-course form.
 */
export async function createCourseFromSyllabus(input: {
  file_path: string
  file_name: string
  name: string
  school_id?: string | null
  new_school_name?: string | null
  start_date?: string | null
  end_date?: string | null
  hex_color?: string | null
  meetings?: { days: number[]; start_time: string; end_time: string }[]
  events: ProposedEvent[]
  summary?: ParsedSummary | null
}): Promise<
  { ok: true; course_id: string; imported: number } | { error: string }
> {
  // 1. Create the course and its weekly meeting schedule.
  const created = await addCourseForUser({
    school_id: input.school_id ?? null,
    new_school_name: input.new_school_name ?? null,
    name: input.name,
    start_date: input.start_date ?? null,
    end_date: input.end_date ?? null,
    hex_color: input.hex_color ?? null,
    meetings: input.meetings,
  })
  if ('error' in created) return created

  // 2. Link the uploaded file, carrying the parsed context/proposals so the
  //    Preview view works without re-running the model.
  const attached = await attachSyllabusToCourse({
    course_id: created.course_id,
    file_path: input.file_path,
    file_name: input.file_name,
    summary: input.summary ?? null,
    proposed: input.events,
  })
  if ('error' in attached) return attached

  // 3. Optionally import the verified events as courseevents.
  let imported = 0
  const events = input.events.filter((e) => e.title.trim())
  if (events.length > 0) {
    const res = await importCourseEvents({
      course_id: created.course_id,
      events,
    })
    if ('error' in res) return res
    imported = res.count
  }

  revalidatePath('/courses')
  revalidatePath('/calendar')
  return { ok: true, course_id: created.course_id, imported }
}
