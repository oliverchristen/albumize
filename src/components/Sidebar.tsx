import { useOffline } from '../online'
import { ShareApp } from './ShareApp'
import { InstallOffer } from './InstallOffer'
import { NameInput } from './NameInput'
import { AlbumSize } from './AlbumSize'
import { Unreadable } from './Unreadable'
import { touchSystem } from './media'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStored } from '../settings'
import { useTranslation } from 'react-i18next'
import { canShareFiles, canWriteFolder, copyToFolder, downloadZip, offerShare, safeName, sharePacket, sharePacketSize, shownPath } from '../export/export'
import type { Pipeline } from '../pipeline'
import type { Result, Settings } from '../selection/select'
import type { SortOrder } from '../App'
import { wakeLockSupported } from '../wakeLock'
import { sortPhotos } from './sort'
import { progress } from './progress'
import { Fixed } from './Fixed'
import { useFold } from './useFold'
import { retryModels } from '../ml/crashGuard'
import { outOfMemory } from '../outOfMemory'
import { gpuReport } from '../ml/gpuCheck'
import { canOpen, type Photo } from '../analysis/types'

interface Props {
  pipeline: Pipeline
  result: Result
  /** `result` still comes from the settings before. */
  updating: boolean
  settings: Settings
  onSettings(s: Settings): void
  sort: SortOrder
  onToast(text: string): void
  /** Analyse again with the "Precise" mode; missing when it is already in use. */
  onUpgrade?(): void
  onPause(paused: boolean): void
  /** The album name, for the overview, the tab title and the export. */
  album: string
  onRename(name: string): void
  /** The user goes to the export or uses it: step 3 is now. */
  onExport(): void
  /** An export starts or ends. */
  onExporting(running: boolean): void
}

/** The progress or the end of an export, shown at the button of that way to export. A key, so it follows the language. */
interface Note { at: 'folder' | 'other'; key: string; values: Record<string, string | number>; done?: boolean }

export function Sidebar({ pipeline, result, updating, settings, onSettings, sort, onToast, onUpgrade, onPause, album, onRename, onExport, onExporting }: Props) {
  const { t, i18n } = useTranslation()
  const offline = useOffline()
  const [exported, setExported] = useState(false)
  const [ordered, setOrdered] = useStored('ordered', true)
  const [more, setMore] = useStored('moreSettings', false)
  // The AI models and the pace (decoding, models, time per step), shown on a tap and remembered.
  const [details, setDetails] = useStored('paceDetails', false)
  const [showErrors, setShowErrors] = useState(false)
  const [busy, setBusy] = useState<Note | null>(null)
  const exporting = busy !== null
  useEffect(() => { onExporting(exporting); return () => onExporting(false) }, [exporting, onExporting])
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
  const { running, all, pct, open: openEnd, line, status, reading } = progress(pipeline, t)
  // After the analysis only its result stays: the place of the progress and the measured values go.
  const statusBox = useRef<HTMLDivElement>(null)
  const folded = useFold(statusBox, !running, () => document.getElementById('views'))
  // The album size goes up to the photos that can really be chosen, so it is the number of selected photos. Photos not
  // analysed yet count as possible ones: the maximum only falls while the analysis runs, and a size set early stays.
  // The saved wish stays for the next, larger collection.
  const open = Math.max(0, all - errors - result.ratings.size)
  const maxTarget = result.max + open
  const minTarget = Math.max(result.min, Math.min(1, maxTarget))
  /** The size the user set, with the photos added on top of it. */
  const size = settings.target + result.extras
  const set = (patch: Partial<Settings>) => onSettings({ ...settings, ...patch })
  /**
   * The album's photos to export; null while the settings changed last are not in the choice yet, or while some photos
   * still wait for their file (the folder is still being read).
   */
  const chosen = (): Photo[] | null => {
    if (updating) { onToast(t('views.updating')); return null }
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
  const loadedMb = { loaded: Math.round(ml.loaded / 1e6), total: Math.round(ml.total / 1e6) }
  let mlText = t('ml.off')
  if (ml.clip === 'loading' || ml.faces === 'loading') {
    mlText = ml.total ? t(ml.cpu ? 'ml.loadingBytesCpu' : 'ml.loadingBytes', loadedMb) : t('ml.loading')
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
  const percent = <span className="pct">{pct}&nbsp;%</span>
  const statusSizes: ReactNode[] = [
    // Five digits from the start: the place must not grow with the count.
    <>{t('stats.found', { found: 88888, done: 88888 })} {hint}</>,
    ...['stats.left', 'stats.leftUnknown', 'stats.waitModels', 'ml.loadingBytes'].map((k) => <>{percent}{t(k, { minutes: 888, loaded: 888, total: 888 })} {hint}</>),
    <>{percent}{t('stats.opening', { read: all, all })}</>,
    <>{percent}{t('stats.paused')} {linkLike(t('tab.here'))}</>,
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
      end({ at: 'other', key: folder ? 'export.zipFailedFolder' : 'export.zipFailed', values: {} })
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
  // While the analysis runs, the album still grows to the size set: count that, so the button does not go away on its own.
  const shareCount = running ? Math.max(total, Math.min(size, maxTarget)) : total
  const shareButton = share && offerShare(shareCount, packet, folder) && (
    <>
      <button type="button" className={folder ? '' : 'primary'} disabled={!total} aria-disabled={!!busy || undefined} onClick={() => { if (!busy) void toShare() }}>{shareLabel}</button>
      {(total > packet || Math.min(size, maxTarget) > packet) && <p className="note">{t('export.shareHint', { n: packet })}</p>}
    </>
  )
  const doneText = (text: string) => <b className="export-done">✓ {text}</b>
  /** The progress or the end of an export at its button, or null when there is none. */
  const noteAt = (at: Note['at']): ReactNode => {
    if (busy) return busy.at === at ? <span>{t(busy.key, busy.values)}</span> : null
    if (ended?.at !== at) return null
    const text = t(ended.key, ended.values)
    return ended.done ? doneText(text) : <span className="export-problem">{text}</span>
  }
  const folderHint = t(touchSystem() === 'android' ? 'export.folderHint' : 'export.folderHintComputer', { name: safeName(album) })
  // All texts that can stand below the folder button (see Fixed); the name in the folder can get a number: "Album (2)".
  const folderSizes: ReactNode[] = [
    folderHint, t('export.copying', { done: total, all: total }), t('export.folderFailed'),
    doneText(t('export.folderDone', { count: total, path: shownPath('Pictures', `${safeName(album)} (2)`) })),
  ]
  const otherSizes: ReactNode[] = [t('export.zipping', { pct: 100 }), doneText(t('export.zipDone')), ...(share ? [doneText(t('export.shareDone', { count: total }))] : [])]

  // The tab title tells several Albumize tabs apart, with the progress while it runs. Set again after a change of
  // language, as the effect below resets it then.
  useEffect(() => {
    document.title = `${openEnd ? '… · ' : running ? `${pct} % · ` : ''}${album} – Albumize`
  }, [running, openEnd, pct, album, t])
  useEffect(() => () => { document.title = t('seo.title') }, [t])

  return (
    <aside>
      <div className="box status" ref={statusBox}>
        {/* A tap on the name changes it; the field looks and sits like the heading, so nothing moves. */}
        <h2 className="source">
          <NameInput value={album} onCommit={onRename} title={t('export.rename')} aria-label={t('export.name')} />
        </h2>
        {/* The bar lies in the gap below the name, so it takes no room of its own. */}
        <div className={`bar${openEnd ? ' open' : ''}${running && !pipeline.paused ? ' moving' : ''}`} style={{ visibility: running ? 'visible' : 'hidden' }} role="progressbar" aria-label={t('stats.analysis')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={openEnd ? undefined : pct}><i style={{ width: openEnd ? '100%' : pct + '%' }} /></div>
        {/* Only the end is said aloud: each step of the progress would be too much. */}
        <p className="sr-only" role="status">{running ? '' : errors < photos.length ? `${line}. ${t('stats.finished')}` : `${line}, ${t('stats.errors', { count: errors })}`}</p>
        <div className="progress">
          {/* While running: the count, then the percentage and what happens now. Afterwards: one sentence in the same
              place, and the box closes to it (see useFold). */}
          <div className="live">
            {!folded && <div style={{ visibility: running ? 'visible' : 'hidden' }} aria-hidden={!running}>
              <span className="count-line">{running ? line : ''}&nbsp;</span>
              {/* One place for the status and the hint to keep the page open. The analysis pauses only when another tab
                  works on the photos: the link takes the work back here. */}
              <Fixed className="note status-line" sizes={statusSizes}>
                {!openEnd && percent}
                {pipeline.paused
                  ? <>{status}{' '}<button type="button" className="link" onClick={() => onPause(false)}>{t('tab.here')}</button></>
                  : reading || `${ml.total && pipeline.modelsLoading() ? t('ml.loadingBytes', loadedMb) : status} ${hint}`}
              </Fixed>
            </div>}
            <div className="done-line" style={{ visibility: running ? 'hidden' : 'visible' }} aria-hidden={running}>
              {running ? '' : <>✓ {line}</>}{!running && errors > 0 && <>, <button type="button" className="link" aria-haspopup="dialog" onClick={() => setShowErrors(true)}>{t('stats.errors', { count: errors })}</button></>}
            </div>
          </div>
          {!folded && <button type="button" className="link" aria-expanded={details} onClick={() => setDetails(!details)}>{details ? t('stats.paceLess') : t('stats.paceMore')}</button>}
        </div>
        {details && !folded && (
          <div className="tech">
            {/* The line keeps its height, so nothing below moves while the models load. */}
            <Fixed className="note ml-line" sizes={mlSizes}>
              {mlText}
              {ml.clip === 'ready' && ml.device === 'cpu' && ml.gpuProblem && (
                <>{' '}<button type="button" className="link" onClick={() => navigator.clipboard?.writeText(`${ml.gpuProblem}\n\n${gpuReport()}`).then(() => onToast(t('ml.copied')), () => {})}>{t('ml.copy')}</button></>
              )}
            </Fixed>
            <p className="note pace">{t('stats.pace', { analysed: running ? rate(pace.analysed) : '–' })}</p>
            <p className="note pace">{t('stats.paceParts', { workers: pace.workers === undefined ? '–' : rate(pace.workers), models: !mlOn || pace.models === undefined ? '–' : rate(pace.models) })}</p>
            {/* Time per photo and step in one worker: shows which step of decoding to make faster. */}
            <p className="note two-lines step-times">{t('stats.paceSteps', pace.steps
              ? { open: ms(pace.steps.open), read: ms(pace.steps.read), decode: ms(pace.steps.decode), measure: ms(pace.steps.measure), thumb: ms(pace.steps.thumb) }
              : { open: '–', read: '–', decode: '–', measure: '–', thumb: '–' })}</p>
          </div>
        )}
        {onUpgrade && (
          <button type="button" className="upgrade" onClick={onUpgrade}>{t('stats.upgrade')}</button>
        )}
        {/* Known before the page shows, so these lines move nothing. No line may come or go later in this box: the boxes
            below would jump. */}
        {ml.block === 'memory' && <p className="note small">{t('ml.littleMemory')}</p>}
        {ml.block === 'crash' && (
          // The page opens the same photos again after the reload.
          <p className="note small">{t('ml.crashed')}{' '}<button type="button" className="link" onClick={() => { retryModels(); location.reload() }}>{t('ml.retry')}</button></p>
        )}
      </div>
      {showErrors && <Unreadable photos={photos} offline={offline} onClose={() => setShowErrors(false)} />}

      <AlbumSize value={size} min={minTarget} max={maxTarget} total={all} onChange={(n) => set({ target: Math.max(0, n - result.extras) })}>
        <details className="more" open={more} onToggle={(e) => { if (e.currentTarget.open !== more) setMore(e.currentTarget.open) }}>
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
      </AlbumSize>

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
        {!folder && shareButton}
        <button type="button" className={folder || share ? '' : 'primary'} disabled={!total} aria-disabled={!!busy || undefined} onClick={() => { if (!busy) void toZip() }}>{t('export.zip')}</button>
        {/* It comes and goes with the album size: below the other buttons, so it moves none of them. */}
        {folder && shareButton}
        {/* Below all buttons, so a long text about a problem moves none of them. */}
        <Fixed className="note" sizes={otherSizes}>{noteAt('other')}</Fixed>
        {exported && <p className="note share-prompt">{t('shareApp.prompt')} <ShareApp onToast={onToast} /></p>}
      </div>

      {/* Below everything else, as it comes while the models load. */}
      {ml.clip === 'failed' && !ml.block && (
        <p className="box note problem" role="status" title={ml.error}>{t('ml.failed')}{ml.error && ` ${outOfMemory(ml.error) ? t('ml.memory') : t('ml.reason', { error: ml.error.slice(0, 160) })}`}</p>
      )}

      {/* Only once the app has been used: an offer on the first visit would come before the user knows the app. */}
      {folded && <InstallOffer />}
    </aside>
  )
}
