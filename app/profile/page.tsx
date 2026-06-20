import { redirect } from 'next/navigation'
import Link from 'next/link'
import ThemeToggle from '@/components/theme-toggle'
import ProfileForm from '@/components/profile/profile-form'
import { getProfileSettings } from './actions'

export const metadata = { title: 'Profile settings — Syllabus' }

export const dynamic = 'force-dynamic'

export default async function ProfilePage() {
  const profile = await getProfileSettings()
  if ('error' in profile) redirect('/login')

  return (
    <main className="dash-shell">
      <div className="dash-card">
        <div className="dash-card-head">
          <ThemeToggle />
        </div>

        <p className="eyebrow">Account</p>
        <h1 className="dash-title">Profile settings</h1>
        <p className="dash-sub">
          Update the details we use across your schedule and courses.
        </p>

        <ProfileForm
          firstName={profile.first_name}
          lastName={profile.last_name}
          email={profile.email}
          timeZone={profile.time_zone}
        />

        <div style={{ marginTop: '1.6rem' }}>
          <Link
            href="/"
            className="btn-ghost"
            style={{ display: 'inline-flex', textDecoration: 'none' }}
          >
            ← Back to dashboard
          </Link>
        </div>
      </div>
    </main>
  )
}
