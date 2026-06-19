import AuthForm from '@/components/auth-form'
import ThemeToggle from '@/components/theme-toggle'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function LoginPage() {
  // If the session is already established (e.g. right after the OAuth round
  // trip), don't show the form again — send the user straight into the app.
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (user) {
    redirect('/')
  }

  return (
    <main className="login-shell">
      {/* Brand / signature panel */}
      <aside className="brand-panel">
        <div className="brand-top">
          <div className="brand-mark">
            <span className="brand-dot" />
            CoursePilot
          </div>
        </div>

        <div className="brand-body">
          <h2 className="brand-headline">
            Turn a CoursePilot into a plan you'll actually follow.
          </h2>
          <p className="brand-text">
            Import your courses, track every deadline, and let study blocks fill
            your week — so nothing sneaks up on you.
          </p>

          {/* Signature element: a week strip with scheduled study blocks */}
          <div className="week-strip" aria-hidden="true">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <div className="week-col" key={i}>
                <span className="week-label">{d}</span>
                <div className="week-track">
                  {SCHEDULE[i].map((b, j) => (
                    <span
                      key={j}
                      className={`block block-${b.kind}`}
                      style={{ top: `${b.top}%`, height: `${b.h}%` }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="week-caption">This week · 6 study blocks · 320 pts</p>
        </div>

        <div className="brand-foot">
          Built for students juggling more than one course.
        </div>
      </aside>

      {/* Auth panel */}
      <section className="auth-panel">
        <div className="theme-toggle-wrap">
          <ThemeToggle />
        </div>
        <AuthForm />
      </section>
    </main>
  )
}

// Static decorative schedule for the signature visual (top %, height %).
const SCHEDULE: { kind: string; top: number; h: number }[][] = [
  [{ kind: 'study', top: 20, h: 22 }, { kind: 'exam', top: 60, h: 14 }],
  [{ kind: 'study', top: 40, h: 18 }],
  [{ kind: 'study', top: 15, h: 16 }, { kind: 'study', top: 55, h: 26 }],
  [{ kind: 'exam', top: 30, h: 20 }],
  [{ kind: 'study', top: 48, h: 22 }],
  [{ kind: 'study', top: 25, h: 14 }],
  [],
]
