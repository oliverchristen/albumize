import { useSyncExternalStore } from 'react'

const subscribe = (fn: () => void) => {
  addEventListener('online', fn)
  addEventListener('offline', fn)
  return () => {
    removeEventListener('online', fn)
    removeEventListener('offline', fn)
  }
}

/** True while the browser reports no network connection. */
export function useOffline(): boolean {
  return useSyncExternalStore(subscribe, () => !navigator.onLine, () => false)
}
