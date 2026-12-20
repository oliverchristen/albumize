/**
 * Photos shared to Albumize from another app (Web Share Target, installed app on Android). The service worker
 * (src/build/sw.ts) receives them, keeps them in Cache Storage and opens `./?shared`; the start page takes them from
 * there. The Android photo picker removes the GPS position from photos, a gallery app that shares them does not.
 */
export const SHARE_CACHE = 'albumize-share'
export const SHARE_PARAM = 'shared'

let taken: Promise<File[]> | null = null

/** The shared photos, once per page load (React may mount the start page twice). */
export function takeShared(): Promise<File[]> {
  taken ??= read().catch(() => [])
  return taken
}

async function read(): Promise<File[]> {
  if (typeof caches === 'undefined') return []
  const url = new URL(location.href)
  // On any other visit the copies of an earlier share are no longer needed.
  if (!url.searchParams.has(SHARE_PARAM)) { await caches.delete(SHARE_CACHE); return [] }
  url.searchParams.delete(SHARE_PARAM)
  history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  const cache = await caches.open(SHARE_CACHE)
  const keys = [...await cache.keys()].sort((a, b) => index(a) - index(b))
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
