import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import ThemeToggle from '@/components/theme-toggle'
import { telemetry } from '@/lib/telemetry'

type HomePageProps = {
  searchParams?: { profile?: string }
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = searchParams ?? {}

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile, error } = await supabase
    .from('users')
    .select('first_name, last_name, email')
    .eq('auth_id', user.id)
    .limit(1)
    .maybeSingle()

  if (error) {
    telemetry.error('Profile query error: ' + error.message);
  } else if (!profile)
      telemetry.warn('data.getAppUser.noRow', { auth_id: user.id })


  telemetry.info('Profile user: ' + user.id);
  telemetry.info('Profile: ' + JSON.stringify(profile));

  async function updateProfile(formData: FormData) {
    'use server'

    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      redirect('/login')
    }

    const firstName = String(formData.get('first_name') ?? '').trim()
    const lastName = String(formData.get('last_name') ?? '').trim()

    if (!firstName) {
      redirect('/?profile=missing')
    }

    const { error } = await supabase
      .from('users')
      .update({ first_name: firstName, last_name: lastName || null })
      .eq('auth_id', user.id)

    if (error) {
      redirect('/?profile=error')
    }

    redirect('/?profile=updated')
  }

  const name = profile?.first_name ?? user.email?.split('@')[0]

  return (
    <main className="dash-shell">
      <div className="dash-card">
        <div className="dash-card-head">
          <ThemeToggle />
        </div>

        <p className="eyebrow">Signed in</p>
        <h1 className="dash-title">Hi {name} 👋</h1>
        <p className="dash-sub">
          You&rsquo;re authenticated. Jump into your schedule or manage your account.
        </p>

        <Link href="/calendar" className="btn-primary" style={{ marginBottom: '1.2rem', textDecoration: 'none' }}>
          Open calendar
        </Link>

        <section className="dash-section">
          <h2 className="dash-section-title">Profile</h2>
          <p className="dash-section-sub">Update how your name appears in the app.</p>

          {params.profile === 'updated' && (
            <p className="notice notice-success">Profile updated.</p>
          )}
          {params.profile === 'missing' && (
            <p className="notice notice-error">First name is required.</p>
          )}
          {params.profile === 'error' && (
            <p className="notice notice-error">Could not save profile right now. Try again.</p>
          )}

          <form action={updateProfile} className="auth-form" style={{ marginBottom: '1.8rem' }}>
            <div className="name-row">
              <label className="field">
                <span>First name</span>
                <input
                  type="text"
                  name="first_name"
                  required
                  defaultValue={profile?.first_name ?? ''}
                  autoComplete="given-name"
                  placeholder="First Name"
                />
              </label>
              <label className="field">
                <span>Last name</span>
                <input
                  type="text"
                  name="last_name"
                  defaultValue={profile?.last_name ?? ''}
                  autoComplete="family-name"
                  placeholder="Last Name"
                />
              </label>
            </div>

            <button type="submit" className="btn-primary">
              Save profile
            </button>
          </form>
        </section>

        <dl className="dash-meta">
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Provider</dt>
            <dd>{user.app_metadata?.provider ?? 'email'}</dd>
          </div>
          <div>
            <dt>User ID</dt>
            <dd className="mono">{user.id}</dd>
          </div>
        </dl>

        <form action="/auth/signout" method="post">
          <button type="submit" className="btn-ghost">
            Sign out
          </button>
        </form>
      </div>
    </main>
  )
}
