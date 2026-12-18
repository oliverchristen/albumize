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
