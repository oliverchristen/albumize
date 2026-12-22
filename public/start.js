// Starts the page again when the app's script does not load, for example while a new version is being published: the
// page then still names a file that is gone. Without this, only the plain text for search engines shows.
// A plain script of its own: it must work when the app's files do not.
(() => {
  const KEY = 'albumize/start-retries'
  /** Wait before each new try, in ms. A deployment needs some seconds to reach every server. */
  const WAITS = [500, 3000, 8000]
  /** After this time without a start (slow or stuck connection) the button shows; the app can still start. */
  const SLOW = 20000
  let failed = false

  const waiting = () => document.querySelector('main.static')
  const offerReload = () => {
    const note = document.getElementById('start-failed')
    if (!note || !waiting()) return
    note.hidden = false
    note.querySelector('button').onclick = () => location.reload()
  }
  const whenParsed = (run) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', run) : run())

  function retry() {
    if (failed) return
    failed = true
    let tries
    try {
      tries = Number(sessionStorage.getItem(KEY)) || 0
      if (tries < WAITS.length) sessionStorage.setItem(KEY, String(tries + 1))
    } catch {
      // Without a counter the page could reload forever.
      tries = WAITS.length
    }
    if (!navigator.onLine) {
      addEventListener('online', () => location.reload(), { once: true })
      whenParsed(offerReload)
    } else if (tries < WAITS.length) setTimeout(() => location.reload(), WAITS[tries])
    else whenParsed(offerReload)
  }

  // Errors of a file do not bubble, so this listens in the capture phase. Only the app's own script and style count.
  // Once the app runs, nothing here may reload the page: the user's work would be lost.
  addEventListener('error', (e) => {
    if (document.readyState === 'complete' && !waiting()) return
    const el = e.target
    if ((el instanceof HTMLScriptElement && el.type === 'module') || (el instanceof HTMLLinkElement && el.rel === 'stylesheet')) retry()
  }, true)

  whenParsed(() => {
    // The app replaces the static text when it starts: the next failure counts from zero again.
    const started = () => {
      if (waiting() || failed) return false
      try { sessionStorage.removeItem(KEY) } catch { /* no storage, no counter */ }
      return true
    }
    if (started()) return
    const observer = new MutationObserver(() => { if (started()) observer.disconnect() })
    observer.observe(document.getElementById('root'), { childList: true })
  })
  // Not in whenParsed: a script that hangs holds DOMContentLoaded back.
  setTimeout(offerReload, SLOW)
})()
