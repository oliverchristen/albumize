/**
 * Photos shared to Albumize from another app (Web Share Target, installed app on Android). The service worker
 * (src/build/sw.ts) receives them, keeps them in Cache Storage and opens `./?shared`; the start page takes them from
 * there. Android removes the GPS position from shared photos too (Chrome lacks ACCESS_MEDIA_LOCATION).
 */
export const SHARE_CACHE = 'albumize-share'
export const SHARE_PARAM = 'shared'

/** The id of this page load's share; '' from an older service worker that kept all photos before it opened the page. */
const shareId = typeof location === 'undefined' ? null : new URL(location.href).searchParams.get(SHARE_PARAM)
/** How long the start page waits for the service worker to keep the shared photos. */
const WAIT_MS = 5 * 60_000

let taken: Promise<File[]> | null = null
let claimed = false

/**
 * The shared photos of this page load. Read once (React may mount the start page twice); the start page that starts
 * them claims them with `claimShared`, so going back to the start page later does not start them again.
 */
export function takeShared(): Promise<File[]> {
  taken ??= read().catch(() => [])
  return taken.then((files) => (claimed ? [] : files))
}

/** True when this page load got photos from a share. They may still arrive: `takeShared` waits for them. */
export const hasShared = () => shareId !== null && !claimed

/** True the first time only: the caller starts the shared photos. */
export function claimShared(): boolean {
  if (claimed) return false
  claimed = true
  return true
}

async function read(): Promise<File[]> {
  if (typeof caches === 'undefined') return []
  const url = new URL(location.href)
  // On any other visit the copies of an earlier share are no longer needed.
  if (!url.searchParams.has(SHARE_PARAM)) { await caches.delete(SHARE_CACHE); return [] }
  url.searchParams.delete(SHARE_PARAM)
  history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  const cache = await caches.open(SHARE_CACHE)
  if (shareId && !await arrived(cache, shareId)) return []
  // The service worker removed the photos of earlier shares before it kept these.
  const keys = [...await cache.keys()].filter((k) => !isDone(k))
  keys.sort((a, b) => index(a) - index(b))
  const files: File[] = []
  for (const key of keys) {
    const res = await cache.match(key)
    if (!res) continue
    const name = decodeURIComponent(res.headers.get('x-name') ?? '') || `photo-${index(key) + 1}.jpg`
    const lastModified = Number(res.headers.get('x-modified')) || Date.now()
    files.push(new File([await res.blob()], name, { type: res.headers.get('content-type') ?? '', lastModified }))
  }
  return files
}

const index = (r: Request) => Number(new URL(r.url).pathname.split('/').pop()) || 0

const isDone = (r: Request) => r.url.endsWith('/share/done')

/**
 * Waits until the service worker has kept all photos of this share. False if it gave up. The marker is looked up by
 * its full address, as the service worker's 'share/…' and the page's differ on a page in a language folder.
 */
async function arrived(cache: Cache, id: string): Promise<boolean> {
  const until = Date.now() + WAIT_MS
  while (Date.now() < until) {
    const key = (await cache.keys()).find(isDone)
    const done = key && await cache.match(key)
    if (done && done.headers.get('x-id') === id) return true
    await new Promise((r) => setTimeout(r, 200))
  }
  return false
}
