import type { TFunction } from 'i18next'
import type { Pipeline } from '../pipeline'

export interface Progress {
  running: boolean
  done: number
  /** All photos: those of a folder not open yet included, once their number is known. */
  all: number
  pct: number
  /** "Analysis 253 of 3174" while running, "3174 photos analysed" afterwards. */
  line: string
  /** What happens now and the time left. */
  status: string
  /** While a folder is still read and the time left is not known: how many of its photos are open; '' otherwise. */
  reading: string
}

/** The progress of the analysis, the same in the side bar, the bottom bar and the tab title. */
export function progress(p: Pipeline, t: TFunction): Progress {
  const done = p.photos.filter((x) => x.status === 'ok' || x.status === 'err').length
  const running = !p.finished
  const all = p.total
  const known = p.totalKnown
  // Never 100 % while photos are still being read or analysed.
  const pct = all ? Math.min(running ? 99 : 100, Math.round((done / all) * 100)) : 0
  const line = running ? t(known ? 'stats.progress' : 'stats.progressReading', { done, all }) : t('stats.done', { all })
  const left = p.secondsLeft
  const minutes = left === null ? 0 : Math.max(1, Math.round(left / 60))
  const status = p.paused ? t('stats.paused')
    // While the folder is still listed, more photos come: the time from the photos known so far is a lower bound.
    : left !== null ? t(known ? 'stats.left' : 'stats.leftReading', { minutes })
    : p.modelsLoading() ? t('stats.waitModels')
    : known ? t('stats.leftUnknown') : t('stats.reading')
  const opened = p.ready
  const reading = p.reading && known && opened < all && left === null && !p.paused && !p.modelsLoading() ? t('stats.opening', { read: opened, all }) : ''
  return { running, done, all, pct, line, status, reading }
}
