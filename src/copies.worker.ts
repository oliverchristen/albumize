// Writes one file into a copy (see copies.ts) for browsers without `createWritable` (Safari before 26): there, only a
// worker can write to browser-private storage. The photo goes over in small pieces, so memory stays low.
import type { WriteRequest, WriteResponse } from './copies'

const PIECE = 1 << 20

interface Access { write(d: Uint8Array, o: { at: number }): number; truncate(n: number): void; flush(): void; close(): void }
interface Dir {
  getDirectoryHandle(name: string): Promise<Dir>
  getFileHandle(name: string, o: { create: boolean }): Promise<{ createSyncAccessHandle(): Promise<Access> }>
  removeEntry(name: string): Promise<void>
}
const scope = self as unknown as { postMessage(m: WriteResponse): void; onmessage: ((e: MessageEvent<WriteRequest>) => void) | null }

async function write({ folder, name, blob }: WriteRequest): Promise<WriteResponse> {
  // By name: Safari cannot send a file handle to a worker.
  const top = await (navigator.storage as unknown as { getDirectory(): Promise<Dir> }).getDirectory()
  const dir = await (await top.getDirectoryHandle('copies')).getDirectoryHandle(folder)
  const file = await (await dir.getFileHandle(name, { create: true })).createSyncAccessHandle()
  let failed: WriteResponse | undefined
  try {
    // Older versions return promises here.
    await file.truncate(0)
    for (let at = 0; at < blob.size && !failed; at += PIECE) {
      let piece: Uint8Array
      try { piece = new Uint8Array(await blob.slice(at, at + PIECE).arrayBuffer()) } catch { failed = { result: 'unreadable' }; break }
      if (await file.write(piece, { at }) < piece.length) failed = { result: 'full' }
    }
    if (!failed) await file.flush()
  } catch (e) {
    failed = e instanceof DOMException && e.name === 'QuotaExceededError' ? { result: 'full' } : { result: 'broken', error: String(e) }
  } finally {
    try { await file.close() } catch { /* closed by the browser in the background */ }
  }
  if (failed) await dir.removeEntry(name).catch(() => {})
  return failed ?? { result: 'ok' }
}

scope.onmessage = (e) => {
  write(e.data).then((r) => scope.postMessage(r), (err) => scope.postMessage({ result: 'failed', error: String(err) }))
}
