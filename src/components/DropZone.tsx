import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { copiesSupported, isImageFile, readCopies, spaceFor, type Space } from '../copies'
import { useTranslation } from 'react-i18next'
import { Faq } from './Faq'
import { Modal } from './Modal'
import { canPickFolder, listFolder, mayRead, pickFolder, readable, readFolder, sourceOf, type DirEntry, type OnBatch, type Source } from './drop'
import { IconCheck, IconCode, IconDrop, IconFullscreen, IconLock, IconNoUser, IconOffline, IconSharp, IconShield, IconSimilar, IconSpark, IconTrash } from './Icons'
import { isMac, isSafari, isTouch, touchSystem } from './media'
import { DropOverlay } from './DropOverlay'
import { drawn, usePageDrop } from './usePageDrop'
import { PickGuide } from './PickGuide'
import { PickerWait } from './PickerWait'
import { PeriodPicker } from './PeriodPicker'
import { usePickerWait } from './usePickerWait'
import { watchPicker } from './watchPicker'
import { policyUrl } from '../i18n'
import { askPeriod, askPeriodFor, folderPhotos, foundAt, MANY, takenAt, type Period } from '../period'
import { folderEntry, folderTitle, forgetFolder, loadFolderFiles, loadFolderHandles, loadFolders, onFoldersChanged, photoKey, rememberFolder, withHandles, type Folder, type FolderFile, type Session } from '../store'
import { MODES, type Mode } from '../settings'
import type { Settings } from '../selection/select'
import { claimShared, hasShared, takeShared } from '../share'
import { lastOpened } from './lastOpened'
import { keepAlbum, noRepick } from '../keepAlbum'

export interface Origin {
  dir: DirEntry
  copy: boolean
  /** Only the photos of this period were opened. */
  period?: Period
}

interface Props {
  /**
   * Takes photos; false when they are no longer wanted (the user went back to the start page), then reading stops.
   * `total`: the number of photos in the folder, once it is known.
   */
  onFiles(files: File[], total?: number): boolean
  /** Shows these photos from storage, before their folder is listed again ("Pick up where you left off"). */
  onSaved(files: FolderFile[], folder?: string): Promise<unknown>
  /** Takes out photos no longer in their folder. */
  onGone(keys: string[]): void
  /** A folder is being read: more photos will come. */
  onReading?(reading: boolean): void
  mode: Mode
  onMode(m: Mode): void
  /** Work saved on an earlier visit. */
  session?: Session
  onForget(): void
  /** Photos chosen anew are about to open, not an album from "Pick up where you left off". */
  onNew(): void
  /** An album in the folder list is about to open; `settings`: its own, missing when an older version saved it. */
  onKnown(settings?: Settings): void
  /** Name of the folder the photos come from, and the album name the user gave it, for the album name. */
  onSource(name: string, title?: string): void
  /** The folder the photos come from, when it can be read again: a picked folder, or the copy of photos picked one by one. */
  onOrigin(origin: Origin): void
  /** This page load opens a folder by its address (see place.ts): only the spinner shows meanwhile. */
  opening: boolean
  /** The id of that folder, once the saved choices are there. */
  link?: string
  /** The folder of the address is open, or cannot be opened. */
  onLinked(): void
  /** Asks for a click that lets the browser ask for permission to read the folder; false if the user refused. */
  onAsk(dir: DirEntry, name: string): Promise<boolean>
}

/** Three prints on a table: the app's idea in one picture. */
function Prints() {
  const { t } = useTranslation()
  return (
    <div className="prints" role="img" aria-label={t('illo.label')}>
      <figure className="print p1"><img className="shot" src="hero/similar.webp" alt="" width="480" height="360" loading="lazy" /><span className="tag">{t('illo.similar')}</span></figure>
      <figure className="print p2"><img className="shot blur" src="hero/blurred.webp" alt="" width="480" height="360" loading="lazy" /><span className="tag">{t('illo.blurred')}</span></figure>
      <figure className="print p3"><img className="shot" src="hero/best.webp" alt="" width="480" height="360" /><span className="tag best"><IconCheck /> {t('illo.best')}</span></figure>
    </div>
  )
}

export function DropZone({ onFiles, onSaved, onGone, onReading, mode, onMode, session, onForget, onNew, onKnown, onSource, onOrigin, opening, link, onLinked, onAsk }: Props) {
  const { t, i18n } = useTranslation()
  const [touch] = useState(isTouch)
  const [system] = useState(() => (touch ? touchSystem() : 'other'))
  /** The Mac keeps photos in its Photos app, where no folder can be picked: there, picking photos comes first. */
  const [mac] = useState(() => !touch && isMac())
  /** A drop without any photo: tells how to pick them instead. */
  const [nothing, setNothing] = useState(false)
  /** Only one photo came from the file window of the Mac: asks if more were meant. */
  const [single, setSingle] = useState<File[] | null>(null)
  const folderPicker = canPickFolder()
  /** Photos cannot be picked again as a folder: copies are kept without asking, as many as fit. */
  const [again] = useState(noRepick)
  const [reading, setReading] = useState<string>('')
  const [folders, setFolders] = useState<Folder[]>([])
  const [confirm, setConfirm] = useState(false)
  /** The folder whose removal from the list waits for a yes. */
  const [remove, setRemove] = useState<Folder | null>(null)
  /** Photos picked one by one wait here while the user decides about a large copy. */
  const [ask, setAsk] = useState<{ files: File[]; space: Space } | null>(null)
  const newAlbum = (name: string) => { onNew(); onSource(name) }
  /** Starts the analysis; keeps a copy for "Pick up where you left off" if the user agrees. */
  const pickFiles = async (files: File[]) => {
    const images = files.filter(isImageFile)
    if (!images.length || !copiesSupported()) { setLoading(false); newAlbum(''); onFiles(files); return }
    if (again) { start(files, true); return }
    const space = await spaceFor(images)
    if (space.warn) { setLoading(false); setAsk({ files, space }) }
    else start(files, true)
  }
  const start = (files: File[], copy: boolean) => {
    setAsk(null)
    newAlbum('')
    onFiles(files)
    if (!copy) return
    const images = files.filter(isImageFile)
    const name = t('copies.name', { date: new Date().toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' }) }).replace(/[\\/:*?"<>|]/g, '.')
    // Runs on after the start page is gone. The folder is listed when copying starts, so it is there also when the user
    // goes back to the start page before all copies are written.
    void keepAlbum(images, name, (dir) => onOrigin({ dir, copy: true }), again).catch((e) => console.warn('Could not keep a copy', e))
  }
  const size = (b: number) => b >= 1e9 ? `${(b / 1e9).toLocaleString(i18n.language, { maximumFractionDigits: 1 })} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`
  /** The photos of a large folder wait here while the user chooses a period. */
  const [period, setPeriod] = useState<{ library: boolean; photos: File[] } | null>(null)
  /** The Photos library, or nothing at all, came without a single original photo. */
  const [noOriginals, setNoOriginals] = useState(false)
  /** Opens the files of a folder picked in Safari or Firefox. */
  const openFolder = (files: File[]) => {
    // The folder's name is the first part of each file's path inside it.
    newAlbum(files[0]?.webkitRelativePath.split('/')[0] ?? '')
    onFiles(files)
  }
  const dirInput = useRef<HTMLInputElement>(null)
  const filesRef = useRef<HTMLInputElement>(null)
  // Also when the list changes while the start page shows, e.g. a copy started from the overview gets listed.
  useEffect(() => {
    if (!folderPicker && !copiesSupported()) return
    const load = () => void loadFolders().then(setFolders)
    load()
    return onFoldersChanged(load)
  }, [folderPicker])

  const [loading, setLoading] = useState(false)
  /** Photos shared from a gallery app still arrive: the page opens before the service worker has kept them all. */
  const [receiving, setReceiving] = useState(hasShared)
  // Photos shared from a gallery app start at once, as if picked one by one.
  useEffect(() => {
    let live = true
    // Once per page load: going back to the start page must not start them again (and keep yet another copy).
    void takeShared().then((files) => {
      if (!live) return
      setReceiving(false)
      if (files.length && claimShared()) void pickFiles(files)
    })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the start page opens
  }, [])
  /**
   * After the system picker closes, it can take seconds before the input fires `change`. The page gets focus back at
   * once, so the spinner shows from then on; `cancel` hides it again.
   * Phones and tablets work differently, see `usePickerWait`.
   */
  const wait = usePickerWait()
  const unwatch = useRef<() => void>(undefined)
  const waitForPicker = (e: MouseEvent<HTMLInputElement>) => {
    if (wait.active) { wait.open(e); return }
    unwatch.current?.()
    unwatch.current = watchPicker(e.currentTarget, window, setLoading)
  }
  const read = async (go: () => Promise<number | null>) => {
    setReading('')
    setLoading(true)
    onReading?.(true)
    try {
      const n = await go()
      setLoading(false)
      setReading(n === 0 ? t('drop.noImages') : '')
      return n
    } catch (e) {
      setLoading(false)
      setReading(t('drop.readFailed', { error: e instanceof Error ? e.message : String(e) }))
      return null
    } finally {
      onReading?.(false)
    }
  }
  /**
   * Reads a folder and lists it: already with the first photos, as reading thousands of photos takes minutes and the
   * user may go back to the start page before it ends. Reading stops then; the rest is only counted.
   */
  const readAndList = async (dir: () => DirEntry | undefined, copy: boolean, go: (onBatch: OnBatch) => Promise<number | null>, kept?: () => FolderFile[] | undefined, chosen?: Period | null) => {
    let first = true
    // The photos and where they are, so the next "Pick up where you left off" shows them at once and only lists the folder.
    const files: FolderFile[] = []
    let stopped = false
    const n = await read(() => go((batch, total) => {
      const d = dir()
      // The count found so far must not lower the count from an earlier visit.
      if (d && first) void rememberFolder(d, batch.length, copy, true, undefined, chosen)
      first = false
      for (const f of batch) if (isImageFile(f)) files.push({ key: photoKey(f), source: sourceOf.get(f) })
      const more = onFiles(batch, total)
      if (more === false) stopped = true
      return more
    }))
    const d = dir()
    // The photos known before that are still in the folder, and the new ones. Reading stopped early, or the folder could
    // not be listed in full: the photos found so far are not the whole folder, so the ones saved before stay too.
    const before = kept?.()
    if (d && n) void rememberFolder(d, n, copy, stopped || (!!kept && !before), [...(before ?? []), ...files]).then(setFolders)
    return n
  }
  /** The photos of a folder with more than one trip wait here while the user chooses a period; `done` without one cancels. */
  const [part, setPart] = useState<{ photos: Source[]; done(period?: Period): void } | null>(null)
  /** Opens a folder picked or dropped (Chrome and Edge), without a copy. Asks for a period first if it holds many photos. */
  const openDir = async (dir: DirEntry) => {
    const list: Source[] = []
    if (await read(async () => { await listFolder(dir, (s) => list.push(s)); return list.length }) === null) return
    let period: Period | undefined
    if (askPeriodFor(list.map((s) => s.handle.name))) {
      period = await new Promise<Period | undefined>((done) => setPart({ photos: list, done }))
      setPart(null)
      if (!period) return
      // No dates: the whole folder.
      if (!period.from && !period.to) period = undefined
    }
    // The same folder picked once more is the album in the list, unless it is about another period.
    const known = await folderEntry(dir)
    newAlbum(dir.name)
    if (known && known.period?.from === period?.from && known.period?.to === period?.to) onKnown(known.settings)
    onOrigin({ dir, copy: false, period })
    await readAndList(() => dir, false, (onBatch) => readFolder(dir, onBatch, { list, period }), undefined, period ?? null)
  }
  const chooseFolder = async () => {
    try {
      const dir = await pickFolder()
      if (dir) await openDir(dir)
    } catch (e) {
      setReading(t('drop.readFailed', { error: e instanceof Error ? e.message : String(e) }))
    }
  }
  /** The number of dropped files read so far. */
  const [taking, setTaking] = useState<number>()
  const drag = usePageDrop(opening ? undefined : (dropped) => {
    setTaking(0)
    void dropped.folder.then(async (dir) => {
      if (dir) { setTaking(undefined); await openDir(dir); return }
      const files = await dropped.files(setTaking)
      await drawn()
      if (files.some(isImageFile)) await pickFiles(files)
      else setNothing(true)
    }).catch((e) => { setReading(t('drop.readFailed', { error: e instanceof Error ? e.message : String(e) })) }).finally(() => setTaking(undefined))
  })
  /**
   * Opens a folder from an earlier visit again; the browser asks for permission once more. The photos known from the
   * last visit show from storage at once and open their files only when needed. The folder is only listed again, which
   * is fast: new photos are opened, and photos no longer in it go. Photos saved by an older version, without their
   * place in the folder, are opened once more.
   */
  const reopen = async (f: Folder, byAddress = false) => {
    onKnown(f.settings)
    onSource(f.name, f.title)
    onOrigin({ dir: f.handle, copy: !!f.copy, period: f.period })
    let saved: FolderFile[] = []
    let listed: Set<string> | undefined
    const n = await readAndList(() => f.handle, !!f.copy, async (onBatch) => {
      if (!byAddress && !await mayRead(f.handle)) return null
      // The photos first, so the overview shows at once; then their handles, which take longer to read.
      const files = await loadFolderFiles(f)
      if (files.length) await onSaved(files.map(({ key }) => ({ key })), f.id)
      // Without a click the browser may not ask for permission: the photos from storage show while the app asks for one.
      if (byAddress && !await readable(f.handle) && !await onAsk(f.handle, folderTitle(f))) return null
      saved = withHandles(files, files.length ? await loadFolderHandles(f, files) : [])
      if (saved.length) await onSaved(saved)
      const known = new Set(saved.flatMap((x) => (x.source ? [x.source.path] : [])))
      const onListed = (paths: string[]) => { listed = new Set(paths) }
      const n = await (f.copy ? readCopies : readFolder)(f.handle, onBatch, { known, onListed, period: f.period })
      if (listed) onGone(saved.filter((x) => x.source && !listed!.has(x.source.path)).map((x) => x.key))
      return n
    }, () => (listed ? saved.filter((x) => x.source && listed!.has(x.source.path)) : undefined))
    if (n === null) setReading(t('resume.denied'))
  }
  // The address names a folder: open it like a click in the list.
  const linked = useRef(false)
  useEffect(() => {
    if (!link || linked.current) return
    linked.current = true
    void loadFolders().then((list) => { const f = list.find((x) => x.id === link); return f && reopen(f, true) })
      .catch((e) => console.warn('Could not open the folder of the address', e)).then(onLinked)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page load
  }, [link])
  /** Without a remembered folder: the same picker as last time. */
  const resume = () => {
    if (folderPicker) void chooseFolder()
    else (touch ? filesRef : dirInput).current?.click()
  }
  const filesInput = (
    <input ref={filesRef} type="file" accept="image/*" multiple onClick={waitForPicker} onChange={(e) => {
      const files = [...(e.target.files ?? [])]
      e.target.value = ''
      wait.arrived(files.length)
      if (touch && !files.length) { setLoading(false); return }
      // The file window of the Mac hands over a single photo when the key for choosing several is let go too early.
      if (mac && files.length === 1) { setLoading(false); setSingle(files); return }
      // All photos chosen at once instead of a range: the period then takes the place of the range.
      const found = folderPhotos(files)
      if (mac && askPeriod(found, MANY)) { setLoading(false); setPeriod(found) } else void pickFiles(files)
    }} />
  )
  const pickPhotos = (
    <label className={'button' + (mac || (touch && !folderPicker) ? ' primary' : ' light')}>
      {touch || mac ? t('drop.filesTouch') : t('drop.files')}
      {filesInput}
    </label>
  )
  const macSteps = <ol>{(t('drop.macSteps', { returnObjects: true }) as string[]).map((x) => <li key={x}>{x}</li>)}</ol>
  if (opening) return <div className="loading" role="status"><span className="spinner" aria-hidden="true" />{t('drop.opening')}</div>
  return (
    <>
      <DropOverlay start state={drag} text={t('drop.release')} taking={taking} />
      <section className="hero">
        <div className="hero-text">
          <h1>{t('drop.headline')}</h1>
          <p className="lead">{t('drop.lead')}</p>
          {(!!session?.count || folders.length > 0) && (
            <div className="resume">
              {(!again || folders.length > 0) && <b>{t('resume.title')}</b>}
              {/* With the folder list, each entry tells enough; the summary is for picking the same photos again. */}
              {!!session?.count && !folders.length && !again && (
                <span>{t('resume.text', { count: session.count, chosen: session.overrides.length, date: new Date(session.savedAt).toLocaleDateString(i18n.language) })}</span>
              )}
              {folders.length > 0
                ? (
                  <ul className="folders">
                    {folders.map((f) => (
                      <li key={f.opened}>
                        <button type="button" onClick={() => void reopen(f)}>
                          <b>{folderTitle(f)}</b>
                          <span>{lastOpened(f.opened, i18n.language) ? t('resume.folder', { count: f.count, when: lastOpened(f.opened, i18n.language) }) : t('resume.folderToday', { count: f.count })}</span>
                        </button>
                        <button type="button" className="remove" aria-label={t('resume.remove', { name: folderTitle(f) })} title={t('resume.remove', { name: folderTitle(f) })} onClick={() => setRemove(f)}>
                          <IconTrash />
                        </button>
                      </li>
                    ))}
                  </ul>
                )
                : !again && <button type="button" className="resume-go" onClick={resume}>{t('resume.choose')}</button>}
              <button type="button" className="link" onClick={() => setConfirm(true)}>{t('resume.forget')}</button>
              {remove && (
                <Modal title={t('resume.remove', { name: folderTitle(remove) })} onCancel={() => setRemove(null)}>
                  <span>{remove.copy ? t('resume.removeCopyAsk') : t('resume.removeAsk')}</span>
                  <div className="confirm">
                    <button type="button" className="danger" onClick={() => { const f = remove; setRemove(null); void forgetFolder(f).then(setFolders) }}>{t('resume.removeYes')}</button>
                    <button type="button" onClick={() => setRemove(null)}>{t('resume.forgetNo')}</button>
                  </div>
                </Modal>
              )}
              {confirm && (
                <Modal title={t('resume.forget')} onCancel={() => setConfirm(false)}>
                  <span>{t('resume.forgetAsk')}</span>
                  <div className="confirm">
                    <button type="button" className="danger" onClick={() => { setConfirm(false); setFolders([]); onForget() }}>{t('resume.forgetYes')}</button>
                    <button type="button" onClick={() => setConfirm(false)}>{t('resume.forgetNo')}</button>
                  </div>
                </Modal>
              )}
            </div>
          )}
          <div className={'pick' + (touch ? ' touch' : ' drop-box')}>
            {mac && pickPhotos}
            {mac && <p className="drop-note">{t('drop.macPickShort')}</p>}
            {folderPicker && (
              <button type="button" className={mac ? 'light' : 'primary'} onClick={() => void chooseFolder()}>{t('drop.folder')}</button>
            )}
            {!touch && !folderPicker && (
              <label className={'button ' + (mac ? 'light' : 'primary')}>
                {t('drop.folder')}
                <input ref={dirInput} type="file" multiple {...{ webkitdirectory: '' }} onClick={waitForPicker} onChange={(e) => {
                  setLoading(false)
                  const files = [...(e.target.files ?? [])]
                  e.target.value = ''
                  const found = folderPhotos(files)
                  if (askPeriod(found)) setPeriod(found)
                  // Without originals only small previews are left: better to say why than to open those.
                  else if (found.library || !files.length) setNoOriginals(true)
                  else openFolder(files)
                }} />
              </label>
            )}
            {!mac && pickPhotos}
            {mac && isSafari() && <p className="drop-note">{t('drop.macPeriodShort')}</p>}
            {!touch && <p className="drop-title"><IconDrop />{t(mac ? 'drop.titleMac' : 'drop.title')}</p>}
          </div>
          <ul className="trust">
            <li><IconLock />{t('drop.trustUpload')}</li>
            <li><IconNoUser />{t('drop.trustAccount')}</li>
            <li><IconOffline />{t('drop.trustOffline')}</li>
            <li><IconCode />{t('drop.trustOpen')}</li>
          </ul>
          {system === 'ios' && <PickGuide />}
          {system === 'ios' && <p className="hint">{t('drop.waitIos')}</p>}
          <details className="how">
            <summary>{t(mac ? 'drop.macHow' : touch && system !== 'other' ? 'drop.cloudHow' : 'drop.help')}</summary>
            {mac && macSteps}
            {touch && system !== 'ios' && (
              // Without an image type, Android opens its file picker, which includes Drive and OneDrive, not the photo picker.
              // iPhone and iPad show the same menu (photo library, camera, files) for both, so one button is enough there.
              <label className="button light">
                {t('drop.cloud')}
                <input type="file" multiple onClick={waitForPicker} onChange={(e) => {
                  const files = [...(e.target.files ?? [])]
                  e.target.value = ''
                  wait.arrived(files.length)
                  if (files.length) void pickFiles(files)
                  else setLoading(false)
                }} />
              </label>
            )}
            {touch && system !== 'other' && (
              <ol>{(t(system === 'ios' ? 'drop.cloudStepsIos' : 'drop.cloudStepsAndroid', { returnObjects: true }) as string[]).map((x) => <li key={x}>{x}</li>)}</ol>
            )}
            {folderPicker && <p className="hint">{t('drop.folderPeriod')}</p>}
            {!touch && folderPicker && <p className="hint">{t('drop.folderHint')}</p>}
            <p className="hint">{t(system === 'ios' ? 'drop.formatsIos' : system === 'android' ? 'drop.formatsAndroid' : 'drop.formats')}</p>
          </details>
          <details className="how mode">
            <summary>{t(`mode.${mode}Short`)}</summary>
            <fieldset>
              <legend className="sr-only">{t('mode.title')}</legend>
              <div className="mode-options">
                {MODES.map((m) => (
                  <label key={m} className={mode === m ? 'on' : ''}>
                    <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => onMode(m)} />
                    {t(`mode.${m}`)}
                  </label>
                ))}
              </div>
              <p className="hint">{t(`mode.${mode}Hint`)}</p>
            </fieldset>
          </details>
          {reading && <p className="hint" role="status">{reading}</p>}
          {ask && (
            <Modal title={t('copies.title')} onCancel={() => start(ask.files, false)}>
              <span>{ask.space.free !== undefined
                ? t('copies.warnFree', { count: ask.files.length, need: size(ask.space.need), free: size(ask.space.free) })
                : t('copies.warn', { count: ask.files.length, need: size(ask.space.need) })}</span>
              <div className="confirm">
                <button type="button" className="primary" onClick={() => start(ask.files, true)}>{t('copies.yes')}</button>
                <button type="button" onClick={() => start(ask.files, false)}>{t('copies.no')}</button>
              </div>
            </Modal>
          )}
          {nothing && (
            <Modal title={t('drop.nothing')} onCancel={() => setNothing(false)}>
              <span>{t(mac ? 'drop.droppedNothingMac' : 'drop.droppedNothing')}</span>
              {mac && <div className="how">{macSteps}</div>}
              <div className="confirm"><button type="button" className="primary" onClick={() => setNothing(false)}>{t('drop.nothingOk')}</button></div>
            </Modal>
          )}
          {single && (
            <Modal title={t('drop.single')} onCancel={() => setSingle(null)}>
              <span>{t('drop.singleHint')}</span>
              {isSafari() && <span>{t('drop.macPeriod')}</span>}
              <div className="confirm">
                <button type="button" onClick={() => { setSingle(null); void pickFiles(single) }}>{t('drop.singleOpen')}</button>
                <button type="button" className="primary" onClick={() => { setSingle(null); filesRef.current?.click() }}>{t('drop.singleAgain')}</button>
              </div>
            </Modal>
          )}
          {noOriginals && (
            <Modal title={t('drop.noOriginals')} onCancel={() => setNoOriginals(false)}>
              <span>{t('drop.noOriginalsWhy')}</span>
              {mac && <span>{t('drop.macPick')}</span>}
              <div className="confirm"><button type="button" className="primary" onClick={() => setNoOriginals(false)}>{t('drop.nothingOk')}</button></div>
            </Modal>
          )}
          {period && (
            <PeriodPicker
              photos={period.photos} timeOf={takenAt} hint={t(period.library ? 'period.hintLibrary' : 'period.hint')} onCancel={() => setPeriod(null)}
              // Photos of the library or without a folder could not be picked again: kept as a copy, like single photos.
              onOpen={(photos) => { setPeriod(null); if (period.library || !photos[0].webkitRelativePath) void pickFiles(photos); else openFolder(photos) }}
            />
          )}
          {part && <PeriodPicker photos={part.photos} timeOf={foundAt} hint={t('period.hintFolder')} onCancel={() => part.done()} onOpen={(_, dates) => part.done(dates)} />}
          <PickerWait wait={wait} />
          {(loading || receiving) && (
            <div className="loading" role="status">
              <span className="spinner" aria-hidden="true" />
              {t(receiving ? 'drop.receiving' : 'drop.opening')}
            </div>
          )}
        </div>
        <Prints />
      </section>
      <ul className="features">
        <li><span className="icon"><IconSharp /></span><b>{t('drop.qualityTitle')}</b>{t('drop.quality')}</li>
        <li><span className="icon"><IconSimilar /></span><b>{t('drop.similarTitle')}</b>{t('drop.similar')}</li>
        <li><span className="icon"><IconSpark /></span><b>{t('drop.beautyTitle')}</b>{t('drop.beauty')}</li>
        <li><span className="icon"><IconFullscreen /></span><b>{t('drop.showTitle')}</b>{t('drop.show')}</li>
      </ul>
      <section className="privacy-band">
        <span className="icon"><IconShield /></span>
        <div>
          <h2>{t('drop.privacyTitle')}</h2>
          <ul>{(t('drop.privacy', { returnObjects: true }) as string[]).map((x) => <li key={x}>{x}</li>)}</ul>
          <a href={policyUrl()}>{t('drop.privacyLink')}</a>
        </div>
      </section>
      <Faq />
    </>
  )
}
