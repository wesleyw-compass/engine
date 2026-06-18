import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAppUser, getCalendarData } from '@/lib/data/calendar'
import { telemetry, track } from '@/lib/telemetry'
import CalendarView from '@/components/calendar/calendar-view'

export const metadata = { title: 'Calendar — CoursePilot' }

// Always render fresh data (study blocks change often).
export const dynamic = 'force-dynamic'

export default async function CalendarPage() {
  return track('page.calendar.render', async () => {
    // Guard on the actual authenticated user, not the profile row. A missing or
    // unreadable `public.users` profile should not be treated as "signed out" —
    // otherwise opening the calendar bounces a logged-in user back to /login.
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      telemetry.info('page.calendar.redirectLogin')
      redirect('/login')
    }

    const appUser = await getAppUser()
    const { courses, events, studyBlocks } = await getCalendarData()

    const userName =
      appUser?.first_name ?? user.email?.split('@')[0] ?? 'there'

    return (
      <CalendarView
        courses={courses}
        events={events}
        studyBlocks={studyBlocks}
        userName={userName}
        firstName={appUser?.first_name ?? ''}
        lastName={appUser?.last_name ?? ''}
        hasProfile={Boolean(appUser)}
      />
    )
  })
}
