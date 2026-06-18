/**
 * Lightweight structured telemetry.
 *
 * On Vercel the serverless filesystem is ephemeral, so writing to a log *file*
 * isn't durable. Instead we emit structured JSON lines to stdout/stderr, which
 * Vercel captures automatically and exposes in the runtime logs / log drains.
 * Each line is a single JSON object so it can be parsed by a drain or `vercel logs`.
 *
 * Set TELEMETRY_DISABLED=1 to silence output (e.g. in tests).
 */

type Level = 'info' | 'warn' | 'error'

type Fields = Record<string, unknown> | undefined

function emit(level: Level, event: string, fields?: Fields) {
  if (process.env.TELEMETRY_DISABLED === '1') return

  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    env: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? 'development',
    ...fields,
  }

  const line = JSON.stringify(entry)
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}

export const telemetry = {
  info: (event: string, fields?: Fields) => emit('info', event, fields),
  warn: (event: string, fields?: Fields) => emit('warn', event, fields),
  error: (event: string, fields?: Fields) => emit('error', event, fields),
}

function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : String(err)
}

/**
 * Next.js uses thrown errors for control flow (redirect(), notFound()). These
 * carry a `digest` like "NEXT_REDIRECT" / "NEXT_NOT_FOUND" and must not be
 * reported as failures.
 */
function isControlFlowError(err: unknown) {
  const digest = (err as { digest?: unknown } | null)?.digest
  return typeof digest === 'string' && digest.startsWith('NEXT_')
}

/**
 * Times an async operation, logging start + success/error with a duration in ms.
 * Re-throws on failure so behavior is unchanged. Use for page rendering / data
 * fetching where failures surface as thrown errors.
 */
export async function track<T>(
  name: string,
  fn: () => Promise<T>,
  meta?: Fields
): Promise<T> {
  const start = Date.now()
  emit('info', `${name}.start`, meta)
  try {
    const result = await fn()
    emit('info', `${name}.ok`, { ...meta, duration_ms: Date.now() - start })
    return result
  } catch (err) {
    if (isControlFlowError(err)) {
      emit('info', `${name}.ok`, {
        ...meta,
        duration_ms: Date.now() - start,
        control_flow: true,
      })
      throw err
    }
    emit('error', `${name}.threw`, {
      ...meta,
      duration_ms: Date.now() - start,
      error: errorMessage(err),
    })
    throw err
  }
}

/**
 * Like `track`, but for server actions that return a `{ ok }` / `{ error }`
 * result object instead of throwing. Logs the returned error as a failure.
 */
export async function trackAction<
  T extends { ok: true } | { error: string }
>(name: string, fn: () => Promise<T>, meta?: Fields): Promise<T> {
  const start = Date.now()
  emit('info', `${name}.start`, meta)
  try {
    const result = await fn()
    const duration_ms = Date.now() - start
    if ('error' in result) {
      emit('error', `${name}.failed`, { ...meta, duration_ms, error: result.error })
    } else {
      emit('info', `${name}.ok`, { ...meta, duration_ms })
    }
    return result
  } catch (err) {
    emit('error', `${name}.threw`, {
      ...meta,
      duration_ms: Date.now() - start,
      error: errorMessage(err),
    })
    throw err
  }
}
