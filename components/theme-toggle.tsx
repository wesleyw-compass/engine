'use client'

import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'

type Option = { value: 'light' | 'dark' | 'system'; label: string }

const OPTIONS: Option[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

export default function ThemeToggle({
  className = '',
}: {
  className?: string
}) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  // Until mounted, we don't know the resolved theme on the client, so render
  // a placeholder of the same size to avoid a hydration mismatch / layout shift.
  useEffect(() => setMounted(true), [])

  if (!mounted) {
    return (
      <div
        className={`theme-toggle ${className}`}
        style={{ visibility: 'hidden' }}
        aria-hidden="true"
      >
        {OPTIONS.map((o) => (
          <button key={o.value} type="button" tabIndex={-1}>
            <Icon name={o.value} />
            <span>{o.label}</span>
          </button>
        ))}
      </div>
    )
  }

  return (
    <div className={`theme-toggle ${className}`} role="radiogroup" aria-label="Color theme">
      {OPTIONS.map((o) => {
        const active = theme === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-pressed={active}
            aria-label={`${o.label} theme`}
            onClick={() => setTheme(o.value)}
          >
            <Icon name={o.value} />
            <span>{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

function Icon({ name }: { name: Option['value'] }) {
  if (name === 'light') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" strokeLinecap="round" />
      </svg>
    )
  }
  if (name === 'dark') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" strokeLinecap="round" />
    </svg>
  )
}
