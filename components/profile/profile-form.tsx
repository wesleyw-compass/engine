'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateProfileSettings } from '@/app/profile/actions'

export default function ProfileForm({
  firstName,
  lastName,
  email,
}: {
  firstName: string
  lastName: string
  email: string
}) {
  const router = useRouter()
  const [first, setFirst] = useState(firstName)
  const [last, setLast] = useState(lastName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const dirty = first !== firstName || last !== lastName

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(false)
    const res = await updateProfileSettings({
      first_name: first,
      last_name: last,
    })
    setBusy(false)
    if ('error' in res) {
      setError(res.error)
      return
    }
    setSaved(true)
    router.refresh()
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <div className="name-row">
        <label className="field">
          <span>First name</span>
          <input
            value={first}
            onChange={(e) => {
              setFirst(e.target.value)
              setSaved(false)
            }}
            placeholder="First name"
            autoComplete="given-name"
          />
        </label>
        <label className="field">
          <span>Last name</span>
          <input
            value={last}
            onChange={(e) => {
              setLast(e.target.value)
              setSaved(false)
            }}
            placeholder="Last name"
            autoComplete="family-name"
          />
        </label>
      </div>

      <label className="field">
        <span>Email</span>
        <input value={email} disabled readOnly autoComplete="email" />
      </label>

      {error && <div className="notice notice-error">{error}</div>}
      {saved && !error && (
        <div className="notice notice-success">Profile updated.</div>
      )}

      <button
        type="submit"
        className="btn-primary"
        disabled={busy || !dirty}
        style={{ marginTop: '0.4rem' }}
      >
        {busy ? 'Saving…' : 'Save changes'}
      </button>
    </form>
  )
}
