'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateProfileSettings } from '@/app/profile/actions'

function timeZoneOptions(): string[] {
  // Prefer the full IANA list when the runtime supports it.
  const supported = (Intl as any).supportedValuesOf
  if (typeof supported === 'function') {
    try {
      return supported('timeZone') as string[]
    } catch {
      /* fall through */
    }
  }
  return [
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'America/Anchorage',
    'Pacific/Honolulu',
    'UTC',
    'Europe/London',
    'Europe/Paris',
    'Asia/Tokyo',
    'Australia/Sydney',
  ]
}

export default function ProfileForm({
  firstName,
  lastName,
  email,
  timeZone,
}: {
  firstName: string
  lastName: string
  email: string
  timeZone: string
}) {
  const router = useRouter()
  const [first, setFirst] = useState(firstName)
  const [last, setLast] = useState(lastName)
  const browserTz = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    []
  )
  const [tz, setTz] = useState(timeZone || browserTz)
  const zones = useMemo(timeZoneOptions, [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const dirty =
    first !== firstName || last !== lastName || tz !== (timeZone || browserTz)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(false)
    const res = await updateProfileSettings({
      first_name: first,
      last_name: last,
      time_zone: tz,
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

      <label className="field">
        <span>Time zone</span>
        <select
          value={tz}
          onChange={(e) => {
            setTz(e.target.value)
            setSaved(false)
          }}
        >
          {!zones.includes(tz) && <option value={tz}>{tz}</option>}
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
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
