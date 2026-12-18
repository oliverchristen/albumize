import type { DragEvent } from 'react'

/** Reads dropped folders recursively. */
async function readEntry(entry: FileSystemEntry, out: File[]): Promise<void> {
  if (entry.isFile) {
    await new Promise<void>((resolve) => (entry as FileSystemFileEntry).file((f) => { out.push(f); resolve() }, () => resolve()))
  } else if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader()
    let batch: FileSystemEntry[]
    do {
      batch = await new Promise<FileSystemEntry[]>((resolve) => reader.readEntries(resolve, () => resolve([])))
      for (const e of batch) await readEntry(e, out)
    } while (batch.length)
  }
}

export async function filesFromDrop(e: DragEvent): Promise<File[]> {
  const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter((x): x is FileSystemEntry => !!x)
  if (!entries.length) return [...e.dataTransfer.files]
  const out: File[] = []
  for (const en of entries) await readEntry(en, out)
  return out
}

interface DirEntry { kind: 'file' | 'directory'; name: string; getFile?(): Promise<File>; values?(): AsyncIterable<DirEntry> }
type DirPickerWindow = Window & { showDirectoryPicker?: (opts?: { mode?: 'read'; id?: string }) => Promise<DirEntry> }

/** Folder picker of the File System Access API (Chrome and Edge, also on Android). */
export const canPickFolder = () => typeof (window as DirPickerWindow).showDirectoryPicker === 'function'

const IMAGE_NAME = /\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i

/**
 * Lets the user pick a folder and returns the photos in it and its subfolders; null if cancelled.
 * Only files with an image extension are opened, and hidden folders (such as Android's .thumbnails) are skipped,
 * because opening a file on Android is slow.
 */
export async function pickFolder(onProgress: (found: number) => void): Promise<File[] | null> {
  let dir: DirEntry
  try {
    dir = await (window as DirPickerWindow).showDirectoryPicker!({ mode: 'read', id: 'albumize-import' })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return null
    throw e
  }
  const out: File[] = []
  const walk = async (d: DirEntry) => {
    for await (const e of d.values!()) {
      if (e.name.startsWith('.')) continue
      if (e.kind === 'directory') await walk(e)
      else if (IMAGE_NAME.test(e.name)) {
        out.push(await e.getFile!())
        if (out.length % 10 === 0) onProgress(out.length)
      }
    }
  }
  await walk(dir)
  return out
}
