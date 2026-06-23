'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { COURSE_EVENT_TYPES } from '@/lib/types'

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
- For "events", include assignments, exams, quizzes, projects, and other graded or scheduled deliverables.
- Do NOT invent dates. If a date is not stated, use null.
- If the year is not explicit, infer it from the syllabus term if possible; otherwise null the date.
- Map each item to the closest "type" value; use "other" if none fit.
- Use null (or [] for textbooks) for any field not present in the syllabus.
Return {"summary": {...}, "events": []} if little is found.`

/**
 * Reads the syllabus file linked to a course, asks Claude to extract a list of
 * proposed course events, stores them on syllabuses.parsed_data, and returns
 * them for the user to verify. Does NOT create any courseevents.
 */
export async function parseSyllabus(input: {
  course_id: string
}): Promise<{ events: ProposedEvent[]; summary: ParsedSummary } | { error: string }> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return {
      error:
        'ANTHROPIC_API_KEY is not set. Add it to your environment to enable parsing.',
    }
  }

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

  const { data: blob, error: dlErr } = await supabase.storage
    .from('syllabuses')
    .download(syl.file)
  if (dlErr || !blob) {
    return { error: dlErr?.message ?? 'Could not download the syllabus file.' }
  }

  const buf = Buffer.from(await blob.arrayBuffer())
  const lower = syl.file.toLowerCase()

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
  const summary = normalizeSummary(obj.summary)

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
