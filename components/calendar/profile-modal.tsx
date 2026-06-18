'use client'

import { useState } from 'react'
import s from './calendar.module.css'
import { updateProfile } from '@/app/calendar/actions'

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
  const [error, setError] = useState<string | null>(null)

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
              />
            </label>
          </div>

          {error && <div className={s.err}>{error}</div>}

          <div className={s.actions}>
            <button className={s.primary} type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
