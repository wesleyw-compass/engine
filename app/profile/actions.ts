'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

type Result = { ok: true } | { error: string }

const now = () => new Date().toISOString()

export type ProfileSettings = {
  first_name: string
  last_name: string
  email: string
  time_zone: string
}

export async function getProfileSettings(): Promise<
  ProfileSettings | { error: string }
> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in' }

  const { data, error } = await supabase
    .from('users')
    .select('first_name, last_name, email, time_zone')
    .eq('auth_id', user.id)
    .single()
  if (error) return { error: error.message }

  return {
    first_name: (data?.first_name as string) ?? '',
    last_name: (data?.last_name as string) ?? '',
    email: (data?.email as string) ?? user.email ?? '',
    time_zone: (data?.time_zone as string) ?? '',
  }
}

export async function updateProfileSettings(input: {
  first_name: string
  last_name: string
  time_zone: string
}): Promise<Result> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in' }

  const first_name = input.first_name.trim()
  const last_name = input.last_name.trim()
  const time_zone = input.time_zone.trim()
  if (!first_name) return { error: 'First name is required.' }

  const { error } = await supabase
    .from('users')
    .update({
      first_name,
      last_name,
      time_zone: time_zone || null,
      updated_at: now(),
    })
    .eq('auth_id', user.id)
  if (error) return { error: error.message }

  revalidatePath('/profile')
  revalidatePath('/calendar')
  revalidatePath('/')
  return { ok: true }
}
