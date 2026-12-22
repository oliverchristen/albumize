import { scrollToId } from '../stickyHeader'
import { useOffline } from '../online'
import { ShareApp } from './ShareApp'
import { InstallOffer } from './InstallOffer'
import { NameInput } from './NameInput'
import { AlbumSize } from './AlbumSize'
import { useEffect, useState, type ReactNode } from 'react'
import { useStored } from '../settings'
import { useTranslation } from 'react-i18next'
import { canShareFiles, canWriteFolder, copyToFolder, downloadZip, safeName, sharePacket, sharePacketSize, shownPath } from '../export/export'
import type { Pipeline } from '../pipeline'
import type { Result, Settings } from '../selection/select'
import type { SortOrder } from '../App'
import type { View } from './Results'
import { wakeLockSupported } from '../wakeLock'
import { sortPhotos } from './sort'
import { progress } from './progress'
import { Fixed } from './Fixed'
import { retryModels } from '../ml/crashGuard'
import { outOfMemory } from '../outOfMemory'
import { gpuReport } from '../ml/gpuCheck'
import { canOpen, hasResult, type Photo } from '../analysis/types'

interface Props {
  pipeline: Pipeline
  result: Result
  settings: Settings
  onSettings(s: Settings): void
  sort: SortOrder
  onToast(text: string): void
  /** Opens a view below, e.g. from a tap on a stats tile. */
  onShow(view: View, cause?: string): void
  /** Analyse again with the "Precise" mode; missing when it is already in use. */
  onUpgrade?(): void
  onPause(paused: boolean): void
  /** The album name, for the overview, the tab title and the export. */
  album: string
  onRename(name: string): void
  /** The user goes to the export or uses it: step 3 is now. */
  onExport(): void
  /** Shows the album to other people, full screen. */
  onShowAlbum(): void
}

/** The progress or the end of an export, shown at the button of that way to export. A key, so it follows the language. */
interface Note { at: 'folder' | 'other'; key: string; values: Record<string, string | number>; done?: boolean }

export function Sidebar({ pipeline, result, settings, onSettings, sort, onToast, onShow, onUpgrade, onPause, album, onRename, onExport, onShowAlbum }: Props) {
  const { t, i18n } = useTranslation()
  const offline = useOffline()
  const [exported, setExported] = useState(false)
  const [ordered, setOrdered] = useStored('ordered', true)
  const [more, setMore] = useStored('moreSettings', false)
  // Measurements of the pace (decoding, AI models, time per step), shown on a tap on the pace line and remembered.
  const [paceDetails, setPaceDetails] = useStored('paceDetails', false)
  const [busy, setBusy] = useState<Note | null>(null)
  // How the last export ended. It stays at its button until the next export: the toast is gone after a few seconds,
  // and a long export often ends while the user looks elsewhere.
  const [ended, setEnded] = useState<Note | null>(null)
  const end = (note: Note) => { setEnded(note); onToast(t(note.key, note.values)) }
  // Sharing goes in packets; `sig` ties the progress to the current selection, so a new selection starts again.
  const [shared, setShared] = useState({ sig: '', from: 0 })
  const [share] = useState(canShareFiles)
  const [folder] = useState(canWriteFolder)
  const photos = pipeline.photos
  const errors = photos.filter((p) => p.status === 'err').length
  const { running, all, pct, line, status, reading } = progress(pipeline, t)
  const notChosen = photos.filter((p) => hasResult(p) && !result.selected.has(p.id)).length
  // The album size goes up to the photos that can really be chosen, so it is the number of selected photos. Photos not
  // analysed yet count as possible ones: the maximum only falls while the analysis runs, and a size set early stays.
  // The saved wish stays for the next, larger collection.
  const open = photos.filter((p) => !hasResult(p) && p.status !== 'err').length + Math.max(0, all - photos.length)
  const maxTarget = result.max + open
  const minTarget = Math.max(result.min, Math.min(1, maxTarget))
  const set = (patch: Partial<Settings>) => onSettings({ ...settings, ...patch })
  /** The album's photos to export; null while some still wait for their file (the folder is still being read). */
  const chosen = (): Photo[] | null => {
    const list = sortPhotos(photos.filter((p) => result.selected.has(p.id)), sort, result)
    if (list.every(canOpen)) return list
    onToast(t('export.waitFiles'))
    return null
  }
  const simLevels = t('settings.similarityLevels', { returnObjects: true }) as string[]
  const blurLevels = t('settings.blurLevels', { returnObjects: true }) as string[]

  const pace = pipeline.pace()
  // Always one decimal and tabular digits: only the digits change, the text after them stays in place.
  const ms = (x: number) => Math.round(x).toLocaleString(i18n.language)
  const rate = (x: number) => x.toLocaleString(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const ml = pipeline.ml
  let mlText = t('ml.off')
  if (ml.clip === 'loading' || ml.faces === 'loading') {
    mlText = ml.total ? t(ml.cpu ? 'ml.loadingBytesCpu' : 'ml.loadingBytes', { loaded: Math.round(ml.loaded / 1e6), total: Math.round(ml.total / 1e6) }) : t('ml.loading')
  } else if (ml.clip === 'ready' && ml.device) {
    // Where the models run and which ones, in one line: no second line with its own reserved space.
    const where = t(`ml.on.${ml.device}`)
    mlText = ml.faces === 'ready' ? t('ml.readyOn', { where }) : t('ml.partialOn', { where, which: t('ml.clip') })
  } else if (ml.clip === 'ready' && ml.faces === 'ready') mlText = t('ml.ready')
  else if (ml.clip === 'ready' || ml.faces === 'ready') mlText = t('ml.partial', { which: ml.clip === 'ready' ? t('ml.clip') : t('ml.faces') })
  else if (ml.clip === 'failed') mlText = t(ml.block ? 'ml.off' : 'ml.failed')
  const mlOn = ml.clip !== 'off' || ml.faces !== 'off'
  // All texts that can stand in the AI line and in the status line (see Fixed). Numbers at their widest.
  const linkLike = (text: string) => <b className="link-like">{text}</b>
  const devices = ['gpu', 'mixed', 'cpu', 'nogpu'] as const
  const mlSizes: ReactNode[] = [
    t('ml.off'), t('ml.loading'), t('ml.loadingBytes', { loaded: 888, total: 888 }), t('ml.loadingBytesCpu', { loaded: 888, total: 888 }), t('ml.ready'), t('ml.failed'),
    t('ml.partial', { which: t('ml.clip') }), t('ml.partial', { which: t('ml.faces') }),
    ...devices.flatMap((d) => [t('ml.readyOn', { where: t(`ml.on.${d}`) }), t('ml.partialOn', { where: t(`ml.on.${d}`), which: t('ml.clip') })]),
    <>{t('ml.readyOn', { where: t('ml.on.cpu') })} {linkLike(t('ml.copy'))}</>,
  ]
  const hint = wakeLockSupported() ? t('stats.screenOn') : t('stats.keepOpen')
  const statusSizes: ReactNode[] = [
    ...['stats.left', 'stats.leftReading', 'stats.leftUnknown', 'stats.waitModels', 'stats.reading'].map((k) => `${t(k, { minutes: 888 })} ${hint}`),
    <>{t('stats.paused')} {linkLike(t('tab.here'))}</>,
  ]

  const toFolder = async () => {
    if (!canWriteFolder()) { onToast(t('export.noFolderApi')); return }
    const list = chosen()
    if (!list) return
    setEnded(null)
    try {
      const made = await copyToFolder(list, ordered, album, (n) => setBusy({ at: 'folder', key: 'export.copying', values: { done: n, all: list.length } }))
      if (made) {
        setExported(true)
        end(made.missing.length
          ? { at: 'folder', key: 'export.folderPartial', values: { done: list.length - made.missing.length, all: list.length, path: made.path, first: made.missing[0] } }
          : { at: 'folder', key: 'export.folderDone', values: { count: list.length, path: made.path }, done: true })
      }
    } catch (e) {
      console.warn(e)
      end({ at: 'folder', key: 'export.folderFailed', values: {} })
    }
    setBusy(null)
  }
  const toZip = async () => {
    const list = chosen()
    if (!list) return
    setEnded(null)
    try {
      await downloadZip(list, ordered, album, (p) => setBusy({ at: 'other', key: 'export.zipping', values: { pct: Math.round(p) } }))
      setExported(true)
      end({ at: 'other', key: 'export.zipDone', values: {}, done: true })
    } catch (e) {
      // E.g. out of memory with a large album on a phone: the buttons must work again.
      console.warn(e)
      end({ at: 'other', key: 'export.zipFailed', values: {} })
    } finally {
      setBusy(null)
    }
  }
  // The order of the packets follows the sort order: a new order starts the sharing again.
  const sig = [...result.selected].sort((a, b) => a - b).join(',') + (ordered ? '+' : '-') + sort
  const from = shared.sig === sig ? shared.from : 0
  const total = result.selected.size
  const allShared = from >= total
  const packet = sharePacketSize()
  const toShare = async () => {
    const start = allShared ? 0 : from
    const list = chosen()
    if (!list) return
    setEnded(null)
    try {
      if (await sharePacket(list, ordered, start, packet)) {
        const next = start + packet
        setShared({ sig, from: next })
        if (next >= total) {
          setExported(true)
          end({ at: 'other', key: 'export.shareDone', values: { count: total }, done: true })
        }
      }
    } catch (e) {
      console.warn(e)
      end({ at: 'other', key: 'export.shareFailed', values: {} })
    }
  }
  const shareLabel = allShared && total
    ? t('export.shareAgain')
    : t(total > packet ? 'export.sharePart' : 'export.share', { first: from + 1, last: Math.min(total, from + packet), all: total })
  const doneText = (text: string) => <b className="export-done">✓ {text}</b>
  /** The progress or the end of an export at its button, or null when there is none. */
  const noteAt = (at: Note['at']): ReactNode => {
    if (busy) return busy.at === at ? <span>{t(busy.key, busy.values)}</span> : null
    if (ended?.at !== at) return null
    const text = t(ended.key, ended.values)
    return ended.done ? doneText(text) : <span className="export-problem">{text}</span>
  }
  const folderHint = t('export.folderHint', { name: safeName(album) })
  // All texts that can stand below the folder button (see Fixed); the name in the folder can get a number: "Album (2)".
  const folderSizes: ReactNode[] = [
    folderHint, t('export.copying', { done: total, all: total }), t('export.folderFailed'),
    doneText(t('export.folderDone', { count: total, path: shownPath('Pictures', `${safeName(album)} (2)`) })),
  ]
  const otherSizes: ReactNode[] = [t('export.zipping', { pct: 100 }), doneText(t('export.zipDone')), ...(share ? [doneText(t('export.shareDone', { count: total }))] : [])]

  // The tab title tells several Albumize tabs apart, with the progress while it runs. Set again after a change of
  // language, as the effect below resets it then.
  useEffect(() => {
    document.title = `${running ? `${pct} % · ` : ''}${album} – Albumize`
  }, [running, pct, album, t])
  useEffect(() => () => { document.title = t('seo.title') }, [t])

  return (
    <aside>
      <div className="box status">
        {/* A tap on the name changes it; the field looks and sits like the heading, so nothing moves. */}
        <h2 className="source">
          <NameInput value={album} onCommit={onRename} title={t('export.rename')} aria-label={t('export.name')} />
        </h2>
        <div className="stats">
          <button type="button" className="hi" onClick={() => onShow('selected')}><b>{result.selected.size}</b>{t('stats.selected')}</button>
          <button type="button" onClick={() => onShow('all')}><b>{all}</b>{t('stats.photos')}</button>
          <button type="button" onClick={() => onShow('groups')}><b>{result.groups.filter((g) => g.length > 1).length}</b>{t('stats.groups')}</button>
          <button type="button" onClick={() => onShow('rest')}><b>{notChosen}</b>{t('stats.rest')}</button>
        </div>
        {/* One line each, fixed width for the percentage: changing numbers must not move anything. */}
        <div className="row small progress">
          <span>{line}</span>
          <span className="pct">{pct}&nbsp;%</span>
        </div>
        <div className="bar" role="progressbar" aria-label={t('stats.analysis')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: pct + '%' }} /></div>
        {/* Only the end is said aloud: each step of the progress would be too much. */}
        <p className="sr-only" role="status">{running ? '' : `${line}. ${t('stats.finished')}`}</p>
        {/* The line keeps its height, so nothing below moves while the models load. */}
        <Fixed className="note ml-line" sizes={mlSizes}>
          {mlText}
          {ml.clip === 'ready' && ml.device === 'cpu' && ml.gpuProblem && (
            <>{' '}<button type="button" className="link" onClick={() => navigator.clipboard?.writeText(`${ml.gpuProblem}\n\n${gpuReport()}`).then(() => onToast(t('ml.copied')), () => {})}>{t('ml.copy')}</button></>
          )}
        </Fixed>
        {onUpgrade && (
          <button type="button" className="upgrade" onClick={onUpgrade}>{t('stats.upgrade')}</button>
        )}
        {/* While running: time left and pace. Afterwards: done and the way on. Both lie in the same place, so the
            box keeps its height and nothing below moves when the analysis ends. */}
        <div className="live">
          <div className="running" style={{ visibility: running ? 'visible' : 'hidden' }} aria-hidden={!running}>
            {/* One place for the status and the hint to keep the page open. The analysis pauses only when another tab
                works on the photos: the link takes the work back here. */}
            <Fixed className="note status-line" sizes={statusSizes}>
              {pipeline.paused
                ? <>{status}{' '}<button type="button" className="link" onClick={() => onPause(false)}>{t('tab.here')}</button></>
                : `${status} ${hint}`}
            </Fixed>
            <p className="note small pace">
              <button type="button" className="pace-toggle" aria-expanded={paceDetails} onClick={() => setPaceDetails(!paceDetails)}>
                {t('stats.pace', { analysed: rate(pace.analysed) })} · <span className="more">{paceDetails ? t('stats.paceLess') : t('stats.paceMore')}</span>
              </button>
            </p>
            {paceDetails && (
              <>
                <p className="note small pace">{t('stats.paceParts', { workers: pace.workers === undefined ? '–' : rate(pace.workers), models: !mlOn || pace.models === undefined ? '–' : rate(pace.models) })}</p>
                {/* Time per photo and step in one worker: shows which step of decoding to make faster. */}
                <p className="note small two-lines step-times">{t('stats.paceSteps', pace.steps
                  ? { open: ms(pace.steps.open), read: ms(pace.steps.read), decode: ms(pace.steps.decode), measure: ms(pace.steps.measure), thumb: ms(pace.steps.thumb) }
                  : { open: '–', read: '–', decode: '–', measure: '–', thumb: '–' })}</p>
              </>
            )}
          </div>
          <div className="finished" style={{ visibility: running ? 'hidden' : 'visible' }} aria-hidden={running}>
            <p className="note">{t('stats.finished')}</p>
            <div className="row pause">
              <button type="button" className="primary" onClick={() => { onExport(); scrollToId('export') }}>{t('stats.toExport')}</button>
              <button type="button" disabled={!result.selected.size} onClick={onShowAlbum}>{t('views.show')}</button>
            </div>
          </div>
        </div>
        {/* Lines that come and go stand last, so they move nothing in the box. */}
        {ml.block === 'memory' && <p className="note small">{t('ml.littleMemory')}</p>}
        {ml.block === 'crash' && (
          // The page opens the same photos again after the reload.
          <p className="note small">{t('ml.crashed')}{' '}<button type="button" className="link" onClick={() => { retryModels(); location.reload() }}>{t('ml.retry')}</button></p>
        )}
        {ml.clip === 'failed' && ml.error && <p className="note small" title={ml.error}>{outOfMemory(ml.error) ? t('ml.memory') : t('ml.reason', { error: ml.error.slice(0, 160) })}</p>}
        {reading && <p className="note">{reading}</p>}
        {errors > 0 && <p className="note">{t('stats.errorsLine', { count: errors })}{offline && ` ${t('stats.errorsOffline')}`}</p>}
      </div>

      <AlbumSize value={settings.target} min={minTarget} max={maxTarget} total={all} onChange={(n) => set({ target: n })} />

      <details className="box form" open={more} onToggle={(e) => { if (e.currentTarget.open !== more) setMore(e.currentTarget.open) }}>
        <summary>{t('settings.more')}</summary>
        <div>
          <div className="row"><span>{t('settings.quality')}</span><b>{100 - settings.weight} : {settings.weight}</b><span>{t('settings.beauty')}</span></div>
          <input type="range" min={0} max={100} value={settings.weight} aria-label={t('settings.weight')} onChange={(e) => set({ weight: +e.target.value })} />
        </div>
        <div>
          <div className="row"><span>{t('settings.similarity')}</span><b>{simLevels[settings.similarity]}</b></div>
          <input type="range" min={1} max={5} value={settings.similarity} aria-label={t('settings.similarity')} onChange={(e) => set({ similarity: +e.target.value })} />
          <div className="row small"><span>{t('settings.similarityLow')}</span><span>{t('settings.similarityHigh')}</span></div>
        </div>
        <div>
          <div className="row"><span>{t('settings.blur')}</span><b>{blurLevels[settings.blur]}</b></div>
          <input type="range" min={0} max={4} value={settings.blur} aria-label={t('settings.blur')} onChange={(e) => set({ blur: +e.target.value })} />
        </div>
        <label className="check"><input type="checkbox" checked={settings.spread} onChange={(e) => set({ spread: e.target.checked })} /> {t('settings.spread')}</label>
        <label className="check"><input type="checkbox" checked={settings.eyes} onChange={(e) => set({ eyes: e.target.checked })} /> {t('settings.eyes')}</label>
        <label className="check"><input type="checkbox" checked={settings.docs} onChange={(e) => set({ docs: e.target.checked })} /> {t('settings.docs')}</label>
      </details>

      <div className="box buttons" id="export" onPointerDown={onExport} onFocus={onExport}>
        <h2>{t('export.title')}</h2>
        <label className="field">
          <span>{t('export.name')}</span>
          <NameInput value={album} onCommit={onRename} />
        </label>
        <label className="check small"><input type="checkbox" checked={ordered} onChange={(e) => setOrdered(e.target.checked)} /> {t('export.ordered')}</label>
        {/* While an export runs, the buttons do nothing but stay focusable, so the keyboard keeps its place. */}
        {folder && (
          <>
            <button type="button" className="primary" disabled={!total} aria-disabled={!!busy || undefined} onClick={() => { if (!busy) void toFolder() }}>{t('export.folder')}</button>
            <Fixed className="note" sizes={folderSizes}>{noteAt('folder') ?? folderHint}</Fixed>
          </>
        )}
        {share && (
          <>
            <button type="button" className={folder ? '' : 'primary'} disabled={!total} aria-disabled={!!busy || undefined} onClick={() => { if (!busy) void toShare() }}>{shareLabel}</button>
            {total > packet && <p className="note">{t('export.shareHint', { n: packet })}</p>}
          </>
        )}
        <button type="button" className={folder || share ? '' : 'primary'} disabled={!total} aria-disabled={!!busy || undefined} onClick={() => { if (!busy) void toZip() }}>{t('export.zip')}</button>
        {/* Below all buttons, so a long text about a problem moves none of them. */}
        <Fixed className="note" sizes={otherSizes}>{noteAt('other')}</Fixed>
        {exported && <p className="note share-prompt">{t('shareApp.prompt')} <ShareApp onToast={onToast} /></p>}
      </div>

      {/* Only once the app has been used: an offer on the first visit would come before the user knows the app. */}
      {!running && <InstallOffer />}
    </aside>
  )
}
