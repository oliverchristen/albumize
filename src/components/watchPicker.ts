/** After this long without `change` or `cancel`, no photos will come any more. */
const LIMIT = 60_000

/**
 * Follows a system file picker that a click on `input` opens, and tells when to show that photos are still arriving:
 * from the moment the page (`page`, the window) has focus again until the input reports `change` or `cancel`.
 * The input can report before the page gets focus back (seen on a Mac), so it is listened to from the click on;
 * the focus that follows then no longer counts. After `change`, whoever takes the photos also ends the loading state.
 * Returns a function that stops following.
 */
export function watchPicker(input: EventTarget, page: EventTarget, show: (loading: boolean) => void): () => void {
  const listeners = new AbortController()
  const { signal } = listeners
  let limit: ReturnType<typeof setTimeout> | undefined
  const end = () => { listeners.abort(); clearTimeout(settle); clearTimeout(limit) }
  const stop = () => { end(); show(false) }
  // Focus moves away when the picker opens; listen only after that, so this click's own focus does not count.
  const settle = setTimeout(() => page.addEventListener('focus', () => {
    show(true)
    limit = setTimeout(stop, LIMIT)
  }, { once: true, signal }), 300)
  input.addEventListener('cancel', stop, { signal })
  input.addEventListener('change', end, { signal })
  return end
}
