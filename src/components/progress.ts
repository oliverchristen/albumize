import type { TFunction } from 'i18next'
import type { Pipeline } from '../pipeline'

export interface Progress {
  running: boolean
  done: number
  /** All photos: those of a folder not open yet included, once their number is known. */
  all: number
  pct: number
  /**
   * The folder is still read and nothing tells how much is left: more photos can come than those known now. A percentage
   * would then stand near 100 and look finished, so the bar moves instead and no percentage is shown.
   */
  open: boolean
  /** "Reading the folder …", then "Analysis 253 of 3174" while running, "Done: 3170 photos analysed" afterwards, without the unreadable ones. */
  line: string
  /** What happens now and the time left. */
  status: string
  /** While a folder is still read and the time left is not known: how many of its photos are open; '' otherwise. */
  reading: string
}

/** The progress of the analysis, the same in the side bar, the bottom bar and the tab title. */
export function progress(p: Pipeline, t: TFunction): Progress {
  const done = p.photos.filter((x) => x.status === 'ok' || x.status === 'err').length
  const read = p.photos.filter((x) => x.status === 'ok').length
  const running = !p.finished
  const all = p.total
  const known = p.totalKnown
  // Never 100 % while photos are still being read or analysed.
  const pct = all ? Math.min(running ? 99 : 100, Math.round((done / all) * 100)) : 0
  // Also when all photos of a known folder come from storage: the folder is still read, and new photos can follow.
  const open = running && (!known || (p.reading && done >= all))
  const line = open ? t('stats.progressReading') : running ? t('stats.progress', { done, all }) : t('stats.done', { done: read })
  const left = p.secondsLeft
  const minutes = left === null ? 0 : Math.max(1, Math.round(left / 60))
  const status = p.paused ? t('stats.paused')
    : left === null && p.modelsLoading() ? t('stats.waitModels')
    // No time left yet: more photos come than those known now.
    : open ? t('stats.found', { found: all, done })
    : left === null ? t('stats.leftUnknown') : t('stats.left', { minutes })
  const opened = p.ready
  const reading = p.reading && known && opened < all && left === null && !p.paused && !p.modelsLoading() ? t('stats.opening', { read: opened, all }) : ''
  return { running, done, all, pct, open, line, status, reading }
}
