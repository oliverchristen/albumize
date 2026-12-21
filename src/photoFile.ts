import type { OpenPhoto, Photo } from './analysis/types'
import { keyParts } from './store'
import { sourceOf } from './components/drop'

const opening = new WeakMap<Photo, Promise<File | undefined>>()

/**
 * The photo's file; a photo shown from storage opens it from its folder the first time it is needed (viewer, export,
 * analysis). The file gets the name and date of the photo's key, as a copy keeps them in its manifest. Undefined when
 * the file cannot be read (deleted meanwhile, no access) or the photo has no source.
 */
export function openPhoto(p: Photo): Promise<File | undefined> {
  if (p.file) return Promise.resolve(p.file)
  const handle = p.source?.handle
  if (!handle?.getFile) return Promise.resolve(undefined)
  let job = opening.get(p)
  if (!job) {
    job = handle.getFile().then((f) => {
      const { name, lastModified } = keyParts(p.key)
      if (!p.file) {
        p.file = new File([f], name, { type: f.type, lastModified })
        sourceOf.set(p.file, p.source!)
      }
      return p.file
    }, (e) => {
      console.warn('Could not read', p.name, e)
      opening.delete(p)
      return undefined
    })
    opening.set(p, job)
  }
  return job
}

/** Files opened at the same time, as when reading a folder. */
const PARALLEL = 16

/** Opens the files of these photos; `missing` are the photos whose file cannot be read. */
export async function openPhotos(list: Photo[]): Promise<{ open: OpenPhoto[]; missing: Photo[] }> {
  let next = 0
  const work = async () => { while (next < list.length) await openPhoto(list[next++]) }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, list.length) }, work))
  return { open: list.filter((p): p is OpenPhoto => !!p.file), missing: list.filter((p) => !p.file) }
}
