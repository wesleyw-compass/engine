'use client'

import { useEffect, useState } from 'react'
import s from './calendar.module.css'
import { getProfile, updateProfile } from '@/app/calendar/actions'

export default function ProfileModal({
  firstName,
  lastName,
  onClose,
  onSaved,
}: {
  firstName: string
  lastName: string
  onClose: () => void
  onSaved: () => void
}) {
  const [first, setFirst] = useState(firstName)
  const [last, setLast] = useState(lastName)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Read the current values from the users table so the inputs always reflect
  // what's stored in the database when the modal opens.
  useEffect(() => {
    let active = true
    getProfile().then((res) => {
      if (!active) return
      if (!('error' in res)) {
        setFirst(res.first_name)
        setLast(res.last_name)
      }
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await updateProfile({ first_name: first, last_name: last })
    setBusy(false)
    if ('error' in res) {
      setError(res.error)
      return
    }
    onSaved()
    onClose()
  }

  return (
    <div className={s.overlay} onClick={onClose}>
      <div className={s.dialog} onClick={(e) => e.stopPropagation()}>
        <div className={s.dialogHead}>
          <h2 className={s.dialogTitle}>Your profile</h2>
          <button className={s.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <form className={s.form} onSubmit={submit}>
          <div className={s.row}>
            <label className={s.label}>
              First name
              <input
                className={s.input}
                value={first}
                onChange={(e) => setFirst(e.target.value)}
                placeholder="First name"
                disabled={loading}
                autoFocus
              />
            </label>
            <label className={s.label}>
              Last name
              <input
                className={s.input}
                value={last}
                onChange={(e) => setLast(e.target.value)}
                placeholder="Last name"
                disabled={loading}
              />
            </label>
          </div>

          {error && <div className={s.err}>{error}</div>}

          <div className={s.actions}>
            <button
              className={s.primary}
              type="submit"
              disabled={busy || loading}
            >
              {loading ? 'Loading…' : busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
