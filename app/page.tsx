import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import ThemeToggle from '@/components/theme-toggle'

export default async function HomePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Middleware already guards this, but double-checking on the server is good practice.
  if (!user) {
    redirect('/login')
  }

  // Pull the linked app profile from your public.users table.
  const { data: profile } = await supabase
    .from('users')
    .select('first_name, last_name, email')
    .eq('auth_id', user.id)
    .single()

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
          You’re authenticated. This is where your course dashboard will go.
        </p>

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
