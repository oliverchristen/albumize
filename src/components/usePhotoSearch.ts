import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isLang, type Lang } from '../languages'
import { searchTexts, searchVector } from '../ml/searchMatch'
import type { Encode } from '../ml/textSearch'
import { outOfMemory } from '../outOfMemory'
import { CHEESE_MS, isCheese } from './easterEggs'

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
  /** How many times the user said "cheese" (see easterEggs.ts). */
  cheese: number
  submit(): void
  /** Yes to the download. */
  download(): void
  /** No to the download, or stops it. */
  cancel(): void
}

/** The search starts by itself once nothing was typed for this time (ms), from this many letters on. */
const TYPING_PAUSE = 400
const LEAST_LETTERS = 2

/**
 * The search by text in the overview. Its language model is downloaded on the first search, and only after a yes.
 * `possible`: false when no photo has the data a search needs; then typing starts nothing.
 */
export function usePhotoSearch(possible: boolean): PhotoSearch {
  const { i18n } = useTranslation()
  const lang = isLang(i18n.resolvedLanguage ?? '') ? i18n.resolvedLanguage as Lang : 'de'
  const [query, setText] = useState('')
  const [state, setState] = useState<SearchState>('idle')
  const [found, setFound] = useState<PhotoSearch['found']>(null)
  const [loaded, setLoaded] = useState(0)
  const [total, setTotal] = useState(0)
  const [cheese, setCheese] = useState(0)
  /** When the text in the field set off the flash; 0 if it did not. */
  const flashed = useRef(0)
  /** The search under way; a newer one, or leaving the page, stops it. */
  const current = useRef<AbortController | null>(null)
  const begin = () => {
    current.current?.abort()
    return (current.current = new AbortController()).signal
  }
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => { clearTimeout(pause.current); current.current?.abort() }, [])

  const search = async (text: string, signal: AbortSignal, model: Promise<Encode>, quiet = false) => {
    try {
      const encode = await model
      if (signal.aborted) return
      if (!quiet) setState('running')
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
  /**
   * `typed`: started by the pause in typing. Then the question for the download does not come up, as it would interrupt
   * the typing, and the hits so far stay until the new ones are there.
   */
  const start = async (text: string, typed: boolean) => {
    clearTimeout(pause.current)
    if (!text) return
    if (isCheese(text, lang)) {
      if (!flashed.current) {
        // No search, so no download either: the whole view shows.
        current.current?.abort()
        setFound(null)
        setState('idle')
        flashed.current = performance.now()
        setCheese((n) => n + 1)
        return
      }
      // Who really looks for spaghetti searches once more, after the show.
      if (typed || performance.now() - flashed.current < CHEESE_MS) return
    }
    const signal = begin()
    const quiet = typed && !!found
    if (!typed) setState('running')
    try {
      const m = await import('../ml/textSearch')
      const stored = await m.textModelStored()
      if (signal.aborted) return
      if (stored) {
        if (!quiet) setState('running')
        // Loading from the cache goes on when a newer search takes over, which needs the model too.
        await search(text, signal, m.loadTextModel(new AbortController().signal), quiet)
        return
      }
      if (typed) return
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
    query, state, found, loaded, total, cheese,
    setQuery(q) {
      if (q.trim() !== query.trim()) flashed.current = 0
      setText(q)
      clearTimeout(pause.current)
      const text = q.trim()
      if (text) {
        if ((possible || isCheese(text, lang)) && text.length >= LEAST_LETTERS) pause.current = setTimeout(() => void start(text, true), TYPING_PAUSE)
        return
      }
      // An empty field ends the search: the whole view shows again.
      current.current?.abort()
      setFound(null)
      setState('idle')
    },
    submit: () => void start(query.trim(), false),
    download: () => void download(),
    cancel() {
      current.current?.abort()
      setState(found ? 'done' : 'idle')
    },
  }
}
