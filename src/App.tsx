import { useEffect, type MouseEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { LESENEST_URL, artgraderUrl } from './otherApps'
import { DropZone, type Origin } from './components/DropZone'
import { IconChevron, IconMenu, Logo } from './components/Icons'
import { BottomBar, Steps } from './components/Steps'
import { Results, type View } from './components/Results'
import { Sidebar } from './components/Sidebar'
import { Viewer } from './components/Viewer'
import { showSimilar, startAt, type Viewing } from './components/viewing'
import { releaseFullImages } from './components/fullImages'
import { chooseLanguage, policyUrl, principlesUrl, UI_LANGUAGES } from './i18n'
import { isLang } from './languages'
import { Pipeline } from './pipeline'
import { select, type Override, type Settings } from './selection/select'
import { keepScreenOn } from './wakeLock'
import { claimTab, onTabLost, releaseTab, takeOverTab } from './tabLock'
import { ShareApp } from './components/ShareApp'
import { install, useInstallMenuKind } from './install'
import { scrollToId, stickyHeader } from './stickyHeader'
import { Modal } from './components/Modal'
import { Answer } from './components/Faq'
import type { Group } from './components/faqFilter'
import { mayPreload, preloadModels } from './preload'
import { loadMode, loadSettings, saveMode, saveSettings, useStored } from './settings'
import { hasFile, hasResult, type Photo } from './analysis/types'
import { clearAll, dedupeCopies, listedCopies, loadSession, nameFolder, prune, rememberFolder, saveChoices, type FolderFile, type Session } from './store'
import { addCopies, pruneOrphanCopies, readCopies } from './copies'
import { mayRead, readFolder } from './components/drop'
import { Hint } from './components/Hint'
import { hintSeen, settleHints, useHint } from './hints'
import { isTouch } from './components/media'
import { suggestName } from './albumName'

export type SortOrder = 'time' | 'score' | 'name'

const BUG_URL = 'https://github.com/oliverchristen/albumize/issues/new?template=bug.yml'

/** The photos of a folder, for the folder list (see `rememberFolder`). */
const folderFiles = (p: Pipeline): FolderFile[] => p.photos.map((x) => ({ key: x.key, source: x.source }))

export default function App() {
  const { t, i18n } = useTranslation()
  const [pipeline, setPipeline] = useState(() => new Pipeline())
  const version = useSyncExternalStore(pipeline.subscribe, pipeline.getVersion)
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [mode, setMode] = useState(loadMode)
  // Manual choices by photo key, so they survive a reload and apply again when the same photos are chosen.
  const [choices, setChoices] = useState(() => new Map<string, Override>())
  const [source, setSource] = useState('')
  // The album name the user gave ('' for none).
  const [title, setTitle] = useState('')
  const [origin, setOrigin] = useState<Origin | null>(null)
  const [session, setSession] = useState<Session | undefined>()
  const [view, setView] = useStored<View>('view', 'selected', (v): v is View => ['selected', 'groups', 'rest', 'all'].includes(v as string))
  const [sort, setSort] = useStored<SortOrder>('sort', 'time', (v): v is SortOrder => ['time', 'score', 'name'].includes(v as string))
  const [cause, setCause] = useState('')
  const menu = useRef<HTMLDetailsElement>(null)
  const installKind = useInstallMenuKind()
  // Browsers without an install dialog: the menu entry tells how.
  const [installHelp, setInstallHelp] = useState(false)
  const header = useRef<HTMLElement>(null)
  useEffect(() => (header.current ? stickyHeader(header.current) : undefined), [])
  // Step 3 of the header: the user went to the export or used it. Work on the photos goes back to step 2.
  const [atExport, setAtExport] = useState(false)
  const toExport = () => { setAtExport(true); scrollToId('export') }
  const toCheck = () => { setAtExport(false); scrollToId('views') }
  const [viewer, setViewer] = useState<Viewing | null>(null)
  const gridHint = useHint('grid')
  // The open viewer is a history entry (#photo), so the back button of the browser or phone closes it instead of
  // leaving the page. Paging through photos does not add entries.
  const viewerOpen = viewer !== null
  // Keyboard focus stays inside the open viewer and goes back to the photo it was opened from. The photo is taken
  // before the viewer's own effect moves the focus into it.
  const opener = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (viewerOpen) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
  }, [viewerOpen])
  useEffect(() => {
    if (!viewerOpen) { releaseFullImages(); settleHints(); return }
    if (history.state?.viewer !== true) history.pushState({ viewer: true }, '', '#photo')
    const back = () => setViewer(null)
    window.addEventListener('popstate', back)
    const trap = (e: KeyboardEvent) => {
      const box = document.querySelector<HTMLElement>('.viewer')
      if (e.key !== 'Tab' || !box) return
      const all = [...box.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], summary, input, select, [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null || el === document.activeElement)
      // In full screen nothing in the viewer can take the focus: keep it on the viewer, not on the page behind.
      if (!all.length) { e.preventDefault(); box.tabIndex = -1; box.focus(); return }
      const first = all[0], last = all[all.length - 1]
      const inside = box.contains(document.activeElement)
      if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', trap)
    return () => {
      document.removeEventListener('keydown', trap)
      const photo = opener.current
      if (photo?.isConnected) photo.focus({ preventScroll: true })
      window.removeEventListener('popstate', back)
      // Closed by a button: take our entry off again.
      if (history.state?.viewer === true) history.back()
    }
  }, [viewerOpen])
  const [toast, setToastText] = useState('')
  // A photo just taken out of the album with its tick, with the choice it had before, for the undo note.
  const [undo, setUndo] = useState<{ key: string, before?: Override } | null>(null)
  // A new note replaces the undo note.
  const setToast = (m: string) => { setUndo(null); setToastText(m) }

  useEffect(() => saveSettings(settings), [settings])
  // While photos are open, the side bar sets the tab title (with the progress).
  const working = pipeline.photos.length > 0
  useEffect(() => {
    if (!working) document.title = t('seo.title')
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('seo.description'))
  }, [t, i18n.language, working])
  const busy = pipeline.photos.length > 0 && !pipeline.finished
  useEffect(() => { keepScreenOn(busy && !pipeline.paused) }, [busy, pipeline.paused, version])
  // Another tab working on the photos: 'busy' when this tab starts while it runs, 'lost' when it takes over.
  const [otherTab, setOtherTab] = useState<'' | 'busy' | 'lost'>('')
  const [tabNote, setTabNote] = useState(false)
  // The footer's link to the FAQ answer on the AI models: on the start page it opens the answer there, elsewhere in a dialog.
  const [models, setModels] = useState<{ q: string; a: string } | null>(null)
  const showModels = (e: MouseEvent) => {
    e.preventDefault()
    const entry = document.getElementById('faq-models') as HTMLDetailsElement | null
    if (entry) {
      entry.open = true
      scrollToId('faq-models')
      return
    }
    const item = (t('faq.groups', { returnObjects: true }) as Group[]).flatMap((g) => g.items).find((i) => i.id === 'models')
    if (item) setModels(item)
  }
  const hasPhotos = pipeline.photos.length > 0
  // The folder this tab works on; files chosen one by one count as their own set.
  const workKey = source ? 'folder:' + source : 'files:' + (pipeline.photos[0]?.key ?? '')
  useEffect(() => {
    if (!hasPhotos) return
    let live = true
    onTabLost(() => { pipeline.setPaused(true); setOtherTab('lost'); setTabNote(true) })
    void claimTab(workKey).then((mine) => {
      if (!live || mine) return
      pipeline.setPaused(true); setOtherTab('busy'); setTabNote(true)
    })
    return () => { live = false }
  }, [pipeline, hasPhotos, workKey])
  useEffect(() => () => releaseTab(), [])
  const takeOver = async () => {
    setTabNote(false)
    await takeOverTab(workKey)
    // The other tab may have saved choices in the meantime.
    const saved = await loadSession()
    if (saved) setChoices(new Map(saved.overrides))
    setOtherTab('')
    pipeline.setPaused(false)
  }
  const pause = (paused: boolean) => {
    if (!paused && otherTab) { void takeOver(); return }
    pipeline.setPaused(paused)
  }
  useEffect(() => () => keepScreenOn(false), [])
  useEffect(() => saveMode(mode), [mode])
  // On the start page, over Wi-Fi: load the models for the chosen accuracy, so they are ready when the photos come.
  useEffect(() => {
    if (pipeline.photos.length || mode === 'fast' || !mayPreload()) return
    const h = setTimeout(() => preloadModels(mode === 'precise'), 2000)
    return () => clearTimeout(h)
  }, [pipeline, mode])
  useEffect(() => {
    if (!toast) return
    const h = setTimeout(() => setToastText(''), 3500)
    return () => clearTimeout(h)
  }, [toast])
  useEffect(() => {
    if (!undo) return
    const h = setTimeout(() => setUndo(null), 5000)
    return () => clearTimeout(h)
  }, [undo])

  useEffect(() => {
    void prune()
    void dedupeCopies().then(() => listedCopies()).then((names) => names && pruneOrphanCopies(names))
    void loadSession().then((saved) => {
      if (!saved) return
      setSession(saved)
      setChoices((now) => now.size ? now : new Map(saved.overrides))
    })
  }, [])
  const count = pipeline.photos.length
  useEffect(() => {
    if (!count || otherTab) return
    const h = setTimeout(() => void saveChoices(new Set(pipeline.photos.map((p) => p.key)), choices, count), 500)
    return () => clearTimeout(h)
  }, [pipeline, choices, count, otherTab])

  const overrides = useMemo(() => {
    const m = new Map<number, Override>()
    if (choices.size) for (const p of pipeline.photos) { const o = choices.get(p.key); if (o) m.set(p.id, o) }
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` marks changes inside the pipeline
  }, [pipeline, version, choices])

  // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` marks changes inside the pipeline
  const result = useMemo(() => select(pipeline.photos, settings, overrides), [pipeline, version, settings, overrides])
  // The album name: the user's, else the folder's (a folder's name mostly tells what is in it), else one from the
  // capture dates. A copy's own name only tells when it was made.
  const suggested = useMemo(
    () => suggestName(pipeline.photos.filter((p) => p.hasExifTime).map((p) => p.time), i18n.language),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` tells when the photos changed
    [pipeline, version, i18n.language],
  )
  const fromDates = !source || !!origin?.copy
  const album = title || (fromDates && suggested) || source || t('stats.singleFiles', { count: pipeline.photos.length })
  // "Pick up where you left off" shows a copy by this name too.
  const copyDir = origin?.copy ? origin.dir : undefined
  useEffect(() => { if (copyDir && suggested) void nameFolder(copyDir, { suggested }) }, [copyDir, suggested])
  const rename = (text: string) => {
    setTitle(text)
    if (origin) void nameFolder(origin.dir, { title: text })
  }

  /**
   * Takes new photos. A folder is read in batches and keeps calling the function of the render where reading began:
   * its pipeline may have been taken over ("Precise"), then the batch goes to the new one, or closed (back to the start
   * page), then reading has no more use.
   */
  /** Returns false when the photos are no longer wanted (back on the start page), so a folder stops being read. */
  const addFiles = (files: Iterable<File>, total?: number): boolean => {
    const p = pipeline.current()
    if (p.closed) return false
    if (total !== undefined) p.setExpected(total)
    if (mode !== 'fast') p.enableModels(mode === 'precise')
    const first = !p.photos.length
    if (!p.add(files)) setToast(t('drop.noImages'))
    // The start page is long on a phone: show the overview from the top once the first photos are in.
    else if (first) window.scrollTo({ top: 0 })
    return true
  }

  /** "Pick up where you left off": the photos of the folder from storage, at once, while the folder is listed again. */
  const showSaved = async (files: FolderFile[]) => {
    const p = pipeline.current()
    if (p.closed) return
    if (mode !== 'fast') p.enableModels(mode === 'precise')
    const first = !p.photos.length
    await p.restoreSaved(files, () => { if (first) window.scrollTo({ top: 0 }) })
  }

  /** "More photos" in the menu: photos picked one by one also go into their copy, so "Pick up where you left off" has them. */
  const addMore = (files: File[]) => {
    addFiles(files)
    if (origin?.copy) {
      const dir = origin.dir
      void addCopies(dir, files).then((n) => rememberFolder(dir, n, true, false, folderFiles(pipeline.current()))).catch((e) => console.warn('Could not add to the copy', e))
    }
  }

  /** "Read folder again" in the menu: takes in photos put into the folder since; photos analysed before come from storage. */
  const rescan = async () => {
    if (!origin) return
    const p = pipeline.current()
    let added = 0
    try {
      if (!await mayRead(origin.dir)) { setToast(t('resume.denied')); return }
      // Photos whose place in the folder is known are only listed: new ones are opened, gone ones taken out.
      const known = new Set(p.photos.flatMap((x) => (x.source ? [x.source.path] : [])))
      let listed: Set<string> | undefined
      const n = await (origin.copy ? readCopies : readFolder)(origin.dir, (batch) => { const q = p.current(); if (!q.closed) added += q.add(batch) }, { known, onListed: (paths) => { listed = new Set(paths) } })
      const q = p.current()
      if (listed) q.drop(q.photos.filter((x) => x.source && !listed!.has(x.source.path)).map((x) => x.key))
      void rememberFolder(origin.dir, n, origin.copy, false, folderFiles(q))
      setToast(t('app.rescanned', { count: added }))
    } catch (e) {
      setToast(t('drop.readFailed', { error: e instanceof Error ? e.message : String(e) }))
    }
  }

  /** Back to the start page; choices and analyses stay saved, so the folder list can open the photos again. */
  const home = () => {
    if (!pipeline.photos.length) return
    const count = pipeline.photos.length
    pipeline.dispose()
    releaseTab()
    setPipeline(new Pipeline())
    setViewer(null)
    setAtExport(false)
    void saveChoices(new Set(pipeline.photos.map((p) => p.key)), choices, count).then(setSession)
    window.scrollTo({ top: 0 })
  }

  // The overview is a history entry (#album) over the start page, so the back button of the browser or phone goes
  // to the start page instead of leaving the app. Only the start page lets it leave. The open viewer (#photo) is one
  // more entry on top of it.
  const started = pipeline.photos.length > 0
  const goHome = useRef(home)
  useEffect(() => { goHome.current = home })
  useEffect(() => {
    if (!started) return
    if (history.state?.work !== true && history.state?.viewer !== true) history.pushState({ work: true }, '', '#album')
    const back = () => { if (history.state?.work !== true && history.state?.viewer !== true) goHome.current() }
    window.addEventListener('popstate', back)
    return () => {
      window.removeEventListener('popstate', back)
      // Closed by the logo or step 1: take our entry off again.
      if (history.state?.work === true) history.back()
    }
  }, [started])

  /** Analyses the same photos again with "Precise"; photos already analysed that way are taken from storage. */
  const upgrade = () => {
    const next = new Pipeline()
    next.enableModels(true)
    next.add(pipeline.photos.filter(hasFile).map((p) => p.file))
    // Photos shown from storage: their files open only when needed.
    const waiting = pipeline.photos.filter((p) => !p.file).map((p) => ({ key: p.key, source: p.source }))
    if (waiting.length) void next.restoreSaved(waiting)
    pipeline.handOver(next)
    setPipeline(next)
    setMode('precise')
    setViewer(null)
  }

  const toggle = (p: Photo) => {
    setAtExport(false)
    const next = new Map(choices)
    next.set(p.key, result.selected.has(p.id) ? 'out' : 'in')
    setChoices(next)
  }
  /** The tick on a photo in the grid: taking a photo out shows a short note to undo it. */
  const tick = (p: Photo) => {
    const inAlbum = result.selected.has(p.id)
    toggle(p)
    hintSeen('grid')
    if (inAlbum) { setToastText(''); setUndo({ key: p.key, before: choices.get(p.key) }) } else setUndo(null)
  }
  const undoRemove = () => {
    if (!undo) return
    const next = new Map(choices)
    if (undo.before) next.set(undo.key, undo.before)
    else next.delete(undo.key)
    setChoices(next)
    setUndo(null)
  }
  const automatic = (p: Photo) => {
    const next = new Map(choices)
    next.delete(p.key)
    setChoices(next)
  }

  return (
    <>
      <header ref={header} className={started ? 'top started' : 'top'}>
        <a className="brand" href="./" onClick={(e) => { e.preventDefault(); home() }}><Logo /> {t('app.title')}</a>
        <Steps step={!started ? 1 : atExport ? 3 : 2} onChoose={home} onCheck={toCheck} onExport={toExport} />
        <label className="lang" title={t('app.language')}>
          <span aria-hidden="true">{UI_LANGUAGES.find((l) => l.code === i18n.resolvedLanguage)?.label ?? 'DE'}</span>
          <IconChevron />
          <select aria-label={t('app.language')} value={i18n.resolvedLanguage} onChange={(e) => { if (isLang(e.target.value)) chooseLanguage(e.target.value) }}>
            {UI_LANGUAGES.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.name}</option>)}
          </select>
        </label>
        {/* Same two buttons on every page, so nothing in the header moves: language, then the menu. */}
        <details className="menu" ref={menu}>
          <summary aria-label={t('app.menu')}><IconMenu /></summary>
          <div className="menu-list">
            {started && (origin && !origin.copy
              ? <button type="button" className="menu-item" onClick={() => { menu.current?.removeAttribute('open'); void rescan() }}>{t('app.rescan')}</button>
              : (
                <label className="menu-item">
                  {t('app.more')}
                  <input type="file" accept="image/*" multiple onChange={(e) => { addMore([...(e.target.files ?? [])]); e.target.value = ''; menu.current?.removeAttribute('open') }} />
                </label>
              ))}
            {installKind !== 'none' && (
              <button type="button" className="menu-item" onClick={() => {
                menu.current?.removeAttribute('open')
                if (installKind === 'prompt') void install()
                else setInstallHelp(true)
              }}>{t('install.button')}</button>
            )}
            {started && mode !== 'precise' && <button type="button" className="menu-item" onClick={() => { menu.current?.removeAttribute('open'); upgrade() }}>{t('stats.upgrade')}</button>}
            <ShareApp onToast={(m) => { menu.current?.removeAttribute('open'); setToast(m) }} className="menu-item" />
          </div>
        </details>
      </header>
      <main className={started ? "working" : undefined}>
        {!started
          ? <DropZone
            onFiles={addFiles} onSaved={showSaved} onGone={(keys) => pipeline.current().drop(keys)} onReading={(r) => pipeline.current().setReading(r)} mode={mode} onMode={setMode} onSource={(s, title = '') => { setSource(s); setTitle(title); setOrigin(null) }} onOrigin={setOrigin}
            session={session} onForget={() => { void clearAll(); setSession(undefined); setChoices(new Map()); setToast(t('resume.forgotten')) }}
          />
          : (
            <div className="layout">
              <Sidebar
                pipeline={pipeline} result={result} settings={settings} onSettings={setSettings}
                sort={sort} onToast={setToast} album={album} onRename={rename} onPause={pause} onExport={() => setAtExport(true)}
                onUpgrade={mode === 'precise' ? undefined : upgrade}
                onShow={(v, c = '') => {
                  setView(v); setCause(c); setAtExport(false)
                  requestAnimationFrame(() => scrollToId('views'))
                }}
              />
              <Results
                photos={pipeline.photos} result={result} overrides={overrides} view={view} onView={(v) => { setView(v); setAtExport(false) }}
                sort={sort} onSort={setSort} onOpen={(list, index) => { hintSeen('grid'); setViewer(startAt(list, index)) }} onToggle={tick}
                onClearOverrides={() => { setChoices(new Map()); setToast(t('export.cleared')) }}
                cause={cause} onCause={setCause}
              />
            </div>
          )}
      </main>
      <footer>
        <p>{t('footer.licence')} · <a href="#faq-models" onClick={showModels}>{t('footer.models')}</a></p>
        <p className="links"><a href={principlesUrl()}>{t('footer.principles')}</a> · <a href={policyUrl()}>{t('footer.privacy')}</a> · <a href="https://github.com/oliverchristen/albumize">{t('footer.source')}</a> · {__BUILD__ === 'dev'
          ? t('footer.version', { id: 'dev' })
          : <a href={`https://github.com/oliverchristen/albumize/commit/${__BUILD__}`}>{t('footer.version', { id: __BUILD__.slice(0, 7) })}</a>}</p>
        <p className="links"><a href={BUG_URL}>{t('footer.bug')}</a> · <ShareApp onToast={setToast} /></p>
        <div className="more-tools">
          <p>{t('footer.moreTools')}</p>
          <ul>
            <li><a href={LESENEST_URL}>Lesenest</a>{t('footer.colon')}{t('footer.lesenest')}</li>
            <li><a href={artgraderUrl(i18n.language)}>ArtGrader</a>{t('footer.colon')}{t('footer.artgrader')}</li>
          </ul>
        </div>
      </footer>
      {started && (
        <BottomBar
          pipeline={pipeline} selected={result.selected.size} onExport={toExport}
        />
      )}
      {viewer && (
        <Viewer
          list={viewer.list} index={viewer.index} result={result} overrides={overrides}
          onIndex={(index) => setViewer(startAt(viewer.base, index))} onClose={() => setViewer(null)}
          onToggle={toggle} onAutomatic={automatic} onSimilar={(p) => setViewer(showSimilar(viewer, p))}
        />
      )}
      {gridHint && started && !viewer && !toast && !undo && pipeline.photos.some(hasResult) && (
        <Hint id="grid" text={t(isTouch() ? 'hint.gridTouch' : 'hint.gridMouse')} />
      )}
      <div className={undo ? 'toast undo' : 'toast'} role="status" hidden={!toast && !undo}>
        {undo
          ? <><span>{t('views.removed')}</span><button type="button" onClick={undoRemove}>{t('views.undo')}</button></>
          : toast}
      </div>
      {models && (
        <Modal title={models.q} onCancel={() => setModels(null)}>
          <div className="modal-scroll"><Answer text={models.a} /></div>
          <div className="confirm"><button type="button" onClick={() => setModels(null)}>{t('viewer.close')}</button></div>
        </Modal>
      )}
      {installHelp && installKind !== 'none' && (
        <Modal title={t('install.title')} onCancel={() => setInstallHelp(false)}>
          <p>{t(`install.${installKind}`)}</p>
          <div className="confirm"><button type="button" onClick={() => setInstallHelp(false)}>{t('viewer.close')}</button></div>
        </Modal>
      )}
      {tabNote && otherTab && (
        <Modal title={otherTab === 'busy' ? t('tab.busyTitle') : t('tab.lostTitle')} onCancel={() => setTabNote(false)}>
          <p>{otherTab === 'busy' ? t('tab.busy') : t('tab.lost')}</p>
          <div className="confirm"><button type="button" className="primary" onClick={() => void takeOver()}>{t('tab.here')}</button></div>
        </Modal>
      )}
    </>
  )
}
