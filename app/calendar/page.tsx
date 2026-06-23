import { redirect } from 'next/navigation'
import { getAppUser, getCalendarData } from '@/lib/data/calendar'
import CalendarView from '@/components/calendar/calendar-view'
import { TooltipProvider } from '@/components/calendar/tooltip'

export const metadata = { title: 'Calendar — Syllabus' }

// Always render fresh data (study blocks change often).
export const dynamic = 'force-dynamic'

export default async function CalendarPage() {
  const appUser = await getAppUser()
  if (!appUser) redirect('/login')

  const { courses, events, studyBlocks, meetings } = await getCalendarData()

  return (
    <TooltipProvider>
      <CalendarView
        courses={courses}
        events={events}
        studyBlocks={studyBlocks}
        meetings={meetings}
        userName={appUser.first_name}
      />
    </TooltipProvider>
  )
}
