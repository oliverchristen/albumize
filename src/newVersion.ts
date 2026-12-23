import { useSyncExternalStore } from 'react'
import { versionId } from './build/version'

/**
 * Tells when a newer Albumize is online than the one this page runs. A tab on a phone can stay open for days, and
 * only a reload brings the new version. The build writes its commit into `version.txt` (see vite.config.ts); the
 * page compares it with its own when it opens, comes back to the front or online, and every few minutes
 * while it is in front: a page that stays in front gets no other sign.
 */
const EVERY = 5 * 60_000
/** Switching between tabs does not ask again within this time. */
const PAUSE = 10_000
/** After a failed check: a phone just woken up often says it is online before its connection works. */
const RETRY = 15_000

/** The newer version in the answer, or null: the same one, or no commit (such as an error page). */
export function newerVersion(answer: string, own: string): string | null {
  const id = answer.trim()
  return /^[0-9a-f]{40}$/.test(id) && id !== versionId(own) ? id : null
}

let newer: string | null = null
/** The version whose note the user closed; the next one shows a note again. */
let closed: string | null = null
let last = -Infinity
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((fn) => fn())

let retry: ReturnType<typeof setTimeout> | undefined

async function check() {
  if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - last < PAUSE) return
  last = Date.now()
  clearTimeout(retry)
  try {
    const res = await fetch(new URL('version.txt', document.baseURI), { cache: 'no-store', signal: AbortSignal.timeout(RETRY) })
    if (!res.ok) return
    newer = newerVersion(await res.text(), __BUILD__)
    notify()
  } catch {
    last = -Infinity
    retry = setTimeout(() => void check(), RETRY)
  }
}

/** Starts the checks. */
export function watchVersion() {
  const run = () => void check()
  document.addEventListener('visibilitychange', run)
  addEventListener('pageshow', run)
  addEventListener('online', run)
  setInterval(run, EVERY)
  run()
}

/** Closes the note for this version. */
export function closeNewVersion() { closed = newer; notify() }

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

/** True while a newer version is online and its note has not been closed. */
export function useNewVersion(): boolean {
  return useSyncExternalStore(subscribe, () => newer !== null && newer !== closed, () => false)
}
