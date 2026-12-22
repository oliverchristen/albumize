import { modelBlock } from './ml/crashGuard'

type Connection = { type?: string; saveData?: boolean }

/**
 * True when the AI models may load before the user picks photos: only over Wi-Fi or a cable, never with data saving
 * on. Where the browser does not tell the connection (desktop Chrome, Safari, Firefox), only on a computer.
 */
export function mayPreload(): boolean {
  const c = (navigator as Navigator & { connection?: Connection }).connection
  if (c?.saveData) return false
  if (c?.type) return c.type === 'wifi' || c.type === 'ethernet'
  return !matchMedia('(pointer: coarse)').matches
}

/** Loads the models for this accuracy in the background, so they are ready when the photos come. */
export function preloadModels(precise: boolean): void {
  if (!modelBlock()) void import('./ml/clip').then((m) => m.loadClip(undefined, { dino: precise })).catch(() => {})
  if (precise) void import('./ml/faces').then((m) => m.loadFaces()).catch(() => {})
}
