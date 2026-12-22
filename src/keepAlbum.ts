import type { DirEntry } from './components/drop'
import { canPickFolder } from './components/drop'
import { isTouch } from './components/media'
import { copySource, saveCopies, spaceFor } from './copies'
import { folderEntry, forgetFolder, keyParts, loadFolderFiles, loadFolders, photoKey, rememberFolder } from './store'

/** Space left free for the AI models and the analyses. */
const RESERVE = 300e6

/**
 * True on iPhone, iPad and other touch browsers without a folder picker: there, nobody can pick the same photos once
 * more. Copies are then kept without asking, as many albums as fit, and "Pick up where you left off" shows only these.
 */
export const noRepick = () => isTouch() && !canPickFolder()

/**
 * How many of the oldest copies must go so `need` bytes fit into `free`; `sizes` are the copies' sizes, oldest first.
 * Null when it does not fit even without them: then none goes.
 */
export function toDrop(need: number, free: number | undefined, sizes: number[]): number | null {
  if (free === undefined) return 0
  let n = 0
  while (need > free) {
    if (n === sizes.length) return null
    free += sizes[n++]
  }
  return n
}

/** The copies, oldest first. */
const oldestFirst = async () => (await loadFolders()).filter((f) => f.copy).reverse()

/** Deletes the copy opened longest ago, but not `keep`; false when there is none. */
export async function dropOldest(keep: string): Promise<boolean> {
  const oldest = (await oldestFirst()).find((f) => f.name !== keep)
  if (!oldest) return false
  await forgetFolder(oldest)
  return true
}

/**
 * Keeps a copy of the photos for "Pick up where you left off" and lists it. With `evict`, the oldest copies make room
 * for it. When the photos do not fit, nothing of them stays, so no entry offers an album with photos missing.
 */
export async function keepAlbum(images: File[], name: string, onStart: (dir: DirEntry) => void, evict: boolean): Promise<void> {
  if (evict) {
    const { need, free } = await spaceFor(images)
    const old = await oldestFirst()
    const sizes = await Promise.all(old.map(async (f) => (await loadFolderFiles(f)).reduce((sum, x) => sum + keyParts(x.key).size, 0)))
    const n = toDrop(need + RESERVE, free, sizes)
    if (n === null) { console.warn('No space for a copy'); return }
    for (const f of old.slice(0, n)) await forgetFolder(f)
  }
  let mine: DirEntry | undefined
  try {
    await saveCopies(images, name, (dir, plan) => {
      mine = dir
      onStart(dir)
      return rememberFolder(dir, images.length, true, false, plan.map(([path, f]) => ({ key: photoKey(f), source: copySource(dir, path) })))
    }, evict ? async () => !!mine && dropOldest(mine.name) : undefined)
  } catch (e) {
    const entry = mine && await folderEntry(mine)
    if (entry) await forgetFolder(entry)
    throw e
  }
}
