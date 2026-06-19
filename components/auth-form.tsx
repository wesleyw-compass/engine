'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

type Mode = 'signin' | 'signup'

// Use a single canonical origin for the whole OAuth round trip. Mismatched
// hosts (e.g. a Vercel preview URL vs. the production domain) cause the PKCE
// verifier cookie to be set on one host and read on another, which makes the
// first sign-in attempt fail and forces a second click.
function siteOrigin() {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ??
    (typeof window !== 'undefined' ? window.location.origin : '')
  )
}

export default function AuthForm() {
  const router = useRouter()
  const supabase = createClient()

  const [mode, setMode] = useState<Mode>('signin')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [message, setMessage] = useState<{
    type: 'error' | 'success'
    text: string
  } | null>(null)

  async function handlePasswordAuth(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setMessage(null)

    if (mode === 'signup') {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          // Passed through to your handle_new_user() trigger via raw_user_meta_data
          data: { first_name: firstName, last_name: lastName },
          emailRedirectTo: `${siteOrigin()}/auth/callback`,
        },
      })
      if (error) {
        setMessage({ type: 'error', text: error.message })
      } else {
        setMessage({
          type: 'success',
          text: 'Check your email to confirm your account, then sign in.',
        })
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })
      if (error) {
        setMessage({ type: 'error', text: error.message })
      } else {
        router.push('/')
        router.refresh()
      }
    }
    setLoading(false)
  }

  async function handleGoogle() {
    setGoogleLoading(true)
    setMessage(null)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${siteOrigin()}/auth/callback`,
      },
    })
    if (error) {
      setMessage({ type: 'error', text: error.message })
      setGoogleLoading(false)
    }
    // On success the browser redirects to Google, so no further code runs here.
  }

  return (
    <div className="auth-card">
      <div className="auth-head">
        <p className="eyebrow">
          {mode === 'signin' ? 'Welcome back' : 'Get started'}
        </p>
        <h1 className="auth-title">
          {mode === 'signin' ? 'Sign in to your planner' : 'Create your account'}
        </h1>
        <p className="auth-sub">
          {mode === 'signin'
            ? 'Pick up where your study schedule left off.'
            : 'Plan your courses, deadlines, and study blocks in one place.'}
        </p>
      </div>

      <button
        type="button"
        className="btn-google"
        onClick={handleGoogle}
        disabled={googleLoading}
      >
        <GoogleMark />
        {googleLoading ? 'Redirecting…' : 'Continue with Google'}
      </button>

      <div className="divider">
        <span>or use email</span>
      </div>

      <form onSubmit={handlePasswordAuth} className="auth-form">
        {mode === 'signup' && (
          <div className="name-row">
            <label className="field">
              <span>First name</span>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
                autoComplete="given-name"
                placeholder="Jane"
              />
            </label>
            <label className="field">
              <span>Last name</span>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                autoComplete="family-name"
                placeholder="Doe"
              />
            </label>
          </div>
        )}

        <label className="field">
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            placeholder="you@school.edu"
          />
        </label>

        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            autoComplete={
              mode === 'signin' ? 'current-password' : 'new-password'
            }
            placeholder={mode === 'signup' ? 'At least 8 characters' : '••••••••'}
          />
        </label>

        {message && (
          <div className={`notice notice-${message.type}`}>{message.text}</div>
        )}

        <button type="submit" className="btn-primary" disabled={loading}>
          {loading
            ? 'Working…'
            : mode === 'signin'
              ? 'Sign in'
              : 'Create account'}
        </button>
      </form>

      <p className="switch">
        {mode === 'signin' ? "Don't have an account?" : 'Already have one?'}{' '}
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin')
            setMessage(null)
          }}
        >
          {mode === 'signin' ? 'Sign up' : 'Sign in'}
        </button>
      </p>
    </div>
  )
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"
      />
    </svg>
  )
}
