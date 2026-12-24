import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isLang, type Lang } from '../languages'
import { searchTexts, searchVector } from '../ml/searchMatch'
import type { Encode } from '../ml/textSearch'
import { outOfMemory } from '../outOfMemory'

/**
 * idle: nothing searched. ask: the language model is not on this device yet, the user decides on the download.
 * loading: it downloads. running: the search runs. done: `found` is there.
 */
export type SearchState = 'idle' | 'ask' | 'loading' | 'running' | 'done' | 'failed' | 'memory'

export interface PhotoSearch {
  query: string
  setQuery(q: string): void
  state: SearchState
  /** The text searched for and its vector. */
  found: { text: string; vector: Float32Array } | null
  /** Bytes of the language model loaded and in all. */
  loaded: number
  total: number
  submit(): void
  /** Yes to the download. */
  download(): void
  /** No to the download, or stops it. */
  cancel(): void
}

/** The search by text in the overview. Its language model is downloaded on the first search, and only after a yes. */
export function usePhotoSearch(): PhotoSearch {
  const { i18n } = useTranslation()
  const lang = isLang(i18n.resolvedLanguage ?? '') ? i18n.resolvedLanguage as Lang : 'de'
  const [query, setText] = useState('')
  const [state, setState] = useState<SearchState>('idle')
  const [found, setFound] = useState<PhotoSearch['found']>(null)
  const [loaded, setLoaded] = useState(0)
  const [total, setTotal] = useState(0)
  /** The search under way; a newer one, or leaving the page, stops it. */
  const current = useRef<AbortController | null>(null)
  const begin = () => {
    current.current?.abort()
    return (current.current = new AbortController()).signal
  }
  useEffect(() => () => current.current?.abort(), [])

  const search = async (text: string, signal: AbortSignal, model: Promise<Encode>) => {
    try {
      const encode = await model
      if (signal.aborted) return
      setState('running')
      const vectors: Float32Array[] = []
      for (const x of searchTexts(text, lang)) vectors.push(await encode(x))
      if (signal.aborted) return
      setFound({ text, vector: searchVector(vectors) })
      setState('done')
    } catch (e) {
      if (signal.aborted) return
      console.warn('Search failed', e)
      setState(outOfMemory(String(e)) ? 'memory' : 'failed')
    }
  }
  const submit = async () => {
    const text = query.trim()
    if (!text) return
    const signal = begin()
    setState('running')
    try {
      const m = await import('../ml/textSearch')
      const stored = await m.textModelStored()
      if (signal.aborted) return
      if (stored) { await search(text, signal, m.loadTextModel(signal)); return }
      setLoaded(0)
      setTotal(m.TEXT_BYTES)
      setState('ask')
    } catch (e) {
      if (signal.aborted) return
      console.warn('Search failed', e)
      setState('failed')
    }
  }
  const download = async () => {
    const text = query.trim()
    const signal = begin()
    setState('loading')
    const m = import('../ml/textSearch').then((x) => x.loadTextModel(signal, (bytes) => { if (!signal.aborted) setLoaded(bytes) }))
    await search(text, signal, m)
  }
  return {
    query, state, found, loaded, total,
    setQuery(q) {
      setText(q)
      if (q.trim()) return
      // An empty field ends the search: the whole view shows again.
      current.current?.abort()
      setFound(null)
      setState('idle')
    },
    submit: () => void submit(),
    download: () => void download(),
    cancel() {
      current.current?.abort()
      setState(found ? 'done' : 'idle')
    },
  }
}
