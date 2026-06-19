import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

/**
 * Handles the redirect back from Google OAuth and from email-confirmation links.
 * Supabase sends a `code` that we exchange for a logged-in session.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error) {
      // Prefer an explicit canonical origin so we always redirect back to the
      // same host the session cookies were set on. Falls back to the proxy
      // host (Vercel) and finally to the request origin.
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '')
      const forwardedHost = request.headers.get('x-forwarded-host')
      const isLocalEnv = process.env.NODE_ENV === 'development'

      if (siteUrl && !isLocalEnv) {
        return NextResponse.redirect(`${siteUrl}${next}`)
      } else if (isLocalEnv) {
        return NextResponse.redirect(`${origin}${next}`)
      } else if (forwardedHost) {
        return NextResponse.redirect(`https://${forwardedHost}${next}`)
      } else {
        return NextResponse.redirect(`${origin}${next}`)
      }
    }
  }

  // Something went wrong — send the user back to login with an error flag.
  return NextResponse.redirect(`${origin}/login?error=auth_failed`)
}
