'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { COMPLETION_POINTS } from '@/lib/types'
import { telemetry, trackAction } from '@/lib/telemetry'

type Result = { ok: true } | { error: string }

const now = () => new Date().toISOString()

// ---------- Profile ----------

export async function getProfile(): Promise<
  { first_name: string; last_name: string } | { error: string }
> {
  const start = Date.now()
  telemetry.info('getProfile.start')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    telemetry.warn('getProfile.unauthenticated')
    return { error: 'Not signed in.' }
  }

  const { data, error } = await supabase
    .from('users')
    .select('first_name, last_name')
    .eq('auth_id', user.id)
    .limit(1)
    .maybeSingle()
  if (error) {
    telemetry.error('getProfile.failed', {
      duration_ms: Date.now() - start,
      error: error.message,
    })
    return { error: error.message }
  }

  telemetry.info('getProfile.ok', {
    duration_ms: Date.now() - start,
    found: Boolean(data),
  })
  return {
    first_name: (data?.first_name as string | null) ?? '',
    last_name: (data?.last_name as string | null) ?? '',
  }
}

export async function updateProfile(input: {
  first_name: string
  last_name: string
}): Promise<Result> {
  return trackAction('updateProfile', async () => {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return { error: 'Not signed in.' }

    const fields = {
      first_name: input.first_name.trim() || null,
      last_name: input.last_name.trim() || null,
    }

    // Update the current user's profile row, returning the affected rows so we
    // can tell whether a profile already existed.
    const { data: updated, error: updateError } = await supabase
      .from('users')
      .update({ ...fields, updated_at: now() })
      .eq('auth_id', user.id)
      .select('user_id')
    if (updateError) return { error: updateError.message }

    // No existing profile row — create one for this auth user.
    if (!updated || updated.length === 0) {
      telemetry.info('updateProfile.insert', { auth_id: user.id })
      const { error: insertError } = await supabase
        .from('users')
        .insert({ auth_id: user.id, ...fields })
      if (insertError) return { error: insertError.message }
    }

    revalidatePath('/calendar')
    return { ok: true }
  })
}

// ---------- Study blocks ----------

export async function createStudyBlock(input: {
  courseevent_id: string
  scheduled_at: string // ISO
  duration_minutes: number
  block_type?: string | null
  prompt?: string | null
}): Promise<Result> {
  return trackAction(
    'createStudyBlock',
    async () => {
      const supabase = await createClient()
      const { error } = await supabase.from('studyblocks').insert({
        courseevent_id: input.courseevent_id,
        scheduled_at: input.scheduled_at,
        duration_minutes: input.duration_minutes,
        block_type: input.block_type || null,
        prompt: input.prompt || null,
      })
      if (error) return { error: error.message }
      revalidatePath('/calendar')
      return { ok: true }
    },
    { courseevent_id: input.courseevent_id }
  )
}

export async function updateStudyBlock(input: {
  studyblock_id: string
  scheduled_at: string
  duration_minutes: number
  block_type?: string | null
  prompt?: string | null
}): Promise<Result> {
  return trackAction(
    'updateStudyBlock',
    async () => {
      const supabase = await createClient()
      const { error } = await supabase
        .from('studyblocks')
        .update({
          scheduled_at: input.scheduled_at,
          duration_minutes: input.duration_minutes,
          block_type: input.block_type || null,
          prompt: input.prompt || null,
          updated_at: now(),
        })
        .eq('studyblock_id', input.studyblock_id)
      if (error) return { error: error.message }
      revalidatePath('/calendar')
      return { ok: true }
    },
    { studyblock_id: input.studyblock_id }
  )
}

export async function setStudyBlockCompleted(input: {
  studyblock_id: string
  completed: boolean
}): Promise<Result> {
  return trackAction(
    'setStudyBlockCompleted',
    async () => {
      const supabase = await createClient()
      const { error } = await supabase
        .from('studyblocks')
        .update({
          completed_at: input.completed ? now() : null,
          points_awarded: input.completed ? COMPLETION_POINTS : 0,
          updated_at: now(),
        })
        .eq('studyblock_id', input.studyblock_id)
      if (error) return { error: error.message }
      revalidatePath('/calendar')
      return { ok: true }
    },
    { studyblock_id: input.studyblock_id, completed: input.completed }
  )
}

export async function deleteStudyBlock(studyblock_id: string): Promise<Result> {
  return trackAction(
    'deleteStudyBlock',
    async () => {
      const supabase = await createClient()
      // Soft delete to match the schema's deleted_at convention.
      const { error } = await supabase
        .from('studyblocks')
        .update({ deleted_at: now() })
        .eq('studyblock_id', studyblock_id)
      if (error) return { error: error.message }
      revalidatePath('/calendar')
      return { ok: true }
    },
    { studyblock_id }
  )
}

// ---------- Course events ----------

export async function createCourseEvent(input: {
  course_id: string
  type: string
  title: string
  due_date?: string | null
  grade_weight?: number | null
}): Promise<Result> {
  return trackAction(
    'createCourseEvent',
    async () => {
      const supabase = await createClient()
      const { error } = await supabase.from('courseevents').insert({
        course_id: input.course_id,
        type: input.type,
        title: input.title,
        due_date: input.due_date || null,
        grade_weight: input.grade_weight ?? null,
      })
      if (error) return { error: error.message }
      revalidatePath('/calendar')
      return { ok: true }
    },
    { course_id: input.course_id, type: input.type }
  )
}

export async function updateCourseEvent(input: {
  courseevent_id: string
  type: string
  title: string
  due_date?: string | null
  grade_weight?: number | null
}): Promise<Result> {
  return trackAction(
    'updateCourseEvent',
    async () => {
      const supabase = await createClient()
      const { error } = await supabase
        .from('courseevents')
        .update({
          type: input.type,
          title: input.title,
          due_date: input.due_date || null,
          grade_weight: input.grade_weight ?? null,
          updated_at: now(),
        })
        .eq('courseevent_id', input.courseevent_id)
      if (error) return { error: error.message }
      revalidatePath('/calendar')
      return { ok: true }
    },
    { courseevent_id: input.courseevent_id, type: input.type }
  )
}

export async function deleteCourseEvent(
  courseevent_id: string
): Promise<Result> {
  return trackAction(
    'deleteCourseEvent',
    async () => {
      const supabase = await createClient()
      const { error } = await supabase
        .from('courseevents')
        .update({ deleted_at: now() })
        .eq('courseevent_id', courseevent_id)
      if (error) return { error: error.message }
      revalidatePath('/calendar')
      return { ok: true }
    },
    { courseevent_id }
  )
}
