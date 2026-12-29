import { useDeferredValue, useEffect, type MouseEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { LESENEST_URL, artgraderUrl } from './otherApps'
import { DropZone, type Origin } from './components/DropZone'
import { IconChevron, IconMenu, Logo } from './components/Icons'
import { BottomBar, Steps } from './components/Steps'
import { cardTop } from './components/cardTop'
import { Results, type View } from './components/Results'
import { Sidebar } from './components/Sidebar'
import { Viewer } from './components/Viewer'
import { showSimilar, startAt, type Viewing } from './components/viewing'
import { releaseFullImages, setAnalysing } from './components/fullImages'
import { chooseLanguage, pageUrl, policyUrl, principlesUrl, UI_LANGUAGES } from './i18n'
import { isLang } from './languages'
import { Pipeline } from './pipeline'
import { choose, DEFAULT_SETTINGS, type Override, type Settings } from './selection/select'
import { keepScreenOn } from './wakeLock'
import { claimTab, onTabLost, releaseTab, takeOverTab } from './tabLock'
import { ShareApp } from './components/ShareApp'
import { shareLink } from './shareLink'
import { install, useInstallMenuKind } from './install'
import { openAtId, scrollToId, stickyHeader } from './stickyHeader'
import { Modal } from './components/Modal'
import { Answer, FaqDialog } from './components/Faq'
import { parseQuestion, type Group } from './components/faqFilter'
import { mayPreload, preloadModels } from './preload'
import { loadMode, loadSettings, parseSettings, saveMode, useStored } from './settings'
import { hasFile, hasResult, type Photo } from './analysis/types'
import { clearAll, dedupeCopies, folderId, listedCopies, onFoldersChanged, loadSession, updateFolder, pruneLater, rememberFolder, saveChoices, type FolderFile, type Session } from './store'
import { addCopies, pruneOrphanCopies, readCopies } from './copies'
import { dropOldest, noRepick } from './keepAlbum'
import { mayRead, readFolder, type DirEntry, type Dropped } from './components/drop'
import { depth, keepScroll, loadSpot, parsePlace, photoId, placeHash, saveSpot, scrollToSpot, startPlace, withHash } from './place'
import { viewList } from './components/viewList'
import { Hint } from './components/Hint'
import { deviceHintFits, hintSeen, hintShown, settleHints, useHint } from './hints'
import { useNewVersion } from './newVersion'
import { NewVersion, type ReloadCost } from './components/NewVersion'
import { isTouch } from './components/media'
import { PickerWait } from './components/PickerWait'
import { DropOverlay } from './components/DropOverlay'
import { drawn, usePageDrop } from './components/usePageDrop'
import { usePickerWait } from './components/usePickerWait'
import { suggestName } from './albumName'

export type SortOrder = 'time' | 'score'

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
  const [sort, setSort] = useStored<SortOrder>('sort', 'time', (v): v is SortOrder => ['time', 'score'].includes(v as string))
  const [cause, setCause] = useState(() => loadSpot(startPlace?.album)?.cause ?? '')
  const menu = useRef<HTMLDetailsElement>(null)
  const wait = usePickerWait(true)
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
  const deviceHint = useHint('device')
  const newVersion = useNewVersion()
  const [exporting, setExporting] = useState(false)
  // The place in the address that this page load opens again (see place.ts), until it shows.
  const [opening, setOpening] = useState(startPlace)
  const [link, setLink] = useState<string>()
  /** How far the photos of that place are: the first ones show, all saved ones show, or the folder has been read. */
  const [arrived, setArrived] = useState<{ step: 'first' | 'saved' | 'end' } | null>(null)
  /** The folder's id in the address; undefined while it is not in the folder list. */
  const [listed, setListed] = useState<{ dir: DirEntry; id?: string }>()
  const albumId = origin && listed?.dir === origin.dir ? listed.id : undefined
  useEffect(() => {
    if (!origin) return
    let live = true
    const find = () => void folderId(origin.dir).then((id) => { if (live) setListed({ dir: origin.dir, id }) })
    find()
    const off = onFoldersChanged(find)
    return () => { live = false; off() }
  }, [origin])
  /** After a reload the browser wants a click before it asks for permission to read the folder. */
  const [access, setAccess] = useState<{ dir: DirEntry; name: string; done(ok: boolean): void } | null>(null)
  // The open viewer is a history entry (#photo), so the back button of the browser or phone closes it instead of
  // leaving the page. Paging through photos does not add entries.
  const viewerOpen = viewer !== null
  const showing = viewer?.show === true
  // Keyboard focus stays inside the open viewer and goes back to the photo it was opened from. The photo is taken
  // before the viewer's own effect moves the focus into it.
  const opener = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (viewerOpen) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
  }, [viewerOpen])
  useEffect(() => {
    if (!viewerOpen) { releaseFullImages(); settleHints(); return }
    if (history.state?.viewer !== true) history.pushState({ viewer: true, show: showing }, '', withHash('#photo'))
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
  }, [viewerOpen, showing])
  const [toast, setToastText] = useState('')
  // The photos marked in the overview (see Results.tsx); null while the user marks none.
  const [marks, setMarks] = useState<ReadonlySet<number> | null>(null)
  const marking = marks !== null
  // Photos just added or taken out, with the choice each had before, for the undo note.
  const [undo, setUndo] = useState<{ items: [key: string, before?: Override][], text: string, stay: boolean } | null>(null)
  const undoLatest = useRef(() => {})
  // After an undo, the focus goes to this photo's tick ('' after several photos: to the tabs).
  const undone = useRef<string | null>(null)
  // A new note replaces the undo note.
  const setToast = (m: string) => { setUndo(null); setToastText(m) }

  // Each album keeps its own settings, from the moment it is in the folder list.
  const listedDir = albumId ? origin?.dir : undefined
  useEffect(() => { if (listedDir) void updateFolder(listedDir, { settings }) }, [listedDir, settings])
  // While photos are open, the side bar sets the tab title (with the progress).
  const working = pipeline.photos.length > 0
  useEffect(() => {
    if (!working) document.title = t('seo.title')
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('seo.description'))
  }, [t, i18n.language, working])
  const busy = pipeline.photos.length > 0 && !pipeline.finished
  useEffect(() => setAnalysing(busy), [busy])
  const allDone = pipeline.photos.length > 0 && pipeline.finished
  useEffect(() => { if (allDone && albumId) void pipeline.savePacks(albumId) }, [pipeline, allDone, albumId])
  // Also while the album is shown to others: they talk about a photo longer than the screen stays on.
  useEffect(() => { keepScreenOn((busy && !pipeline.paused) || showing) }, [busy, pipeline.paused, version, showing])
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
  // The FAQ in a dialog, with the question to show open: the start page has its own FAQ, the overview has none.
  const [faq, setFaq] = useState<{ question?: string } | null>(null)
  const showFaq = () => {
    menu.current?.removeAttribute('open')
    const section = document.getElementById('faq')
    if (!section) { setFaq({}); return }
    section.focus({ preventScroll: true })
    scrollToId('faq')
  }
  /** Opens the question that the address names (#faq-…); its entry in the history is marked, so "back" does not do it again. */
  const showQuestion = () => {
    const question = parseQuestion(location.hash)
    if (!question) return
    history.replaceState({ faq: true }, '')
    const entry = document.getElementById(`faq-${question}`) as HTMLDetailsElement | null
    // Not in the list while a search is on.
    if (!entry) { setFaq({ question }); return }
    entry.open = true
    openAtId(entry.id)
  }
  const openQuestion = useRef(showQuestion)
  useEffect(() => { openQuestion.current() }, [])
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
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return
      // In a text field, Ctrl+Z undoes the typing.
      if (e.target instanceof HTMLInputElement && e.target.type === 'text') return
      e.preventDefault()
      undoLatest.current()
    }
    document.addEventListener('keydown', key)
    // With the keyboard the note stays until the next action: the way to it can take longer than any fixed time.
    const h = undo.stay ? undefined : setTimeout(() => setUndo(null), 10000)
    return () => { document.removeEventListener('keydown', key); clearTimeout(h) }
  }, [undo])
  useEffect(() => {
    if (!marking || viewerOpen) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setMarks(null) }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [marking, viewerOpen])
  useEffect(() => {
    const key = undone.current
    undone.current = null
    if (undo || key === null) return
    const id = pipeline.photos.find((p) => p.key === key)?.id
    const tick = document.querySelector<HTMLElement>(`[data-photo="${id}"] .tick`)
    if (tick) tick.focus()
    else if (document.activeElement === document.body) document.querySelector<HTMLElement>('.tabs [aria-selected="true"]')?.focus({ preventScroll: true })
  }, [undo, pipeline])

  useEffect(() => {
    pruneLater()
    void dedupeCopies().then(() => listedCopies()).then((names) => names && pruneOrphanCopies(names))
    void loadSession().then((saved) => {
      if (saved) {
        setSession(saved)
        setChoices((now) => now.size ? now : new Map(saved.overrides))
      }
      // The choices first: they decide which photos the overview shows.
      setLink(startPlace?.album)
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
  const rated = useMemo(() => pipeline.ratings(settings), [pipeline, version, settings])
  useEffect(() => pipeline.rateWith(settings), [pipeline, settings])
  // With thousands of photos the new choice takes a moment: the page first shows the changed setting and the spinner.
  const settled = useDeferredValue(settings)
  const { target, spread } = settled
  const result = useMemo(() => choose(rated, { target, spread }, overrides), [rated, target, spread, overrides])
  /** The overview still shows the choice made with the settings before. */
  const updating = settled !== settings || pipeline.outdated(settings)
  // The album name: the user's, else the folder's (a folder's name mostly tells what is in it), else one from the
  // capture dates. A copy's own name only tells when it was made, and a folder opened in part ("Camera") holds more.
  const suggested = useMemo(
    () => suggestName(pipeline.photos.filter((p) => p.hasExifTime).map((p) => p.time), i18n.language),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` tells when the photos changed
    [pipeline, version, i18n.language],
  )
  const fromDates = !source || !!origin?.copy || !!origin?.period
  const album = title || (fromDates && suggested) || source || t('stats.singleFiles', { count: pipeline.photos.length })
  // "Pick up where you left off" shows them by this name too.
  const datedDir = origin?.copy || origin?.period ? origin.dir : undefined
  useEffect(() => { if (datedDir && suggested) void updateFolder(datedDir, { suggested }) }, [datedDir, suggested])
  const rename = (text: string) => {
    setTitle(text)
    if (origin) void updateFolder(origin.dir, { title: text })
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
  const showSaved = async (files: FolderFile[], folder?: string) => {
    const p = pipeline.current()
    if (p.closed) return
    if (mode !== 'fast') p.enableModels(mode === 'precise')
    const first = !p.photos.length
    if (opening) {
      // The photo of the address comes first, so it shows at once.
      const at = files.findIndex((f) => photoId(opening.album, f.key) === opening.photo)
      const order = at > 0 ? [files[at], ...files.slice(0, at), ...files.slice(at + 1)] : files
      await p.restoreSaved(order, () => setArrived({ step: 'first' }), folder)
      if (p.closed) return
      await p.show()
      if (p.closed) return
      setArrived({ step: 'saved' })
      return
    }
    await p.restoreSaved(files, () => { if (first) window.scrollTo({ top: 0 }) }, folder)
  }

  /** "More photos" in the menu: photos picked one by one also go into their copy, so "Pick up where you left off" has them. */
  const addMore = (files: File[]) => {
    addFiles(files)
    if (origin?.copy) {
      const dir = origin.dir
      void addCopies(dir, files, noRepick() ? () => dropOldest(dir.name) : undefined).then((n) => rememberFolder(dir, n, true, false, folderFiles(pipeline.current()))).catch((e) => console.warn('Could not add to the copy', e))
    }
  }

  /** The number of dropped files read so far. */
  const [taking, setTaking] = useState<number>()
  /** Photos or folders dropped on the overview: added like "More photos". */
  const dropMore = async (dropped: Dropped) => {
    const p = pipeline.current()
    setTaking(0)
    const files = await dropped.files(setTaking)
    await drawn()
    const q = p.current()
    if (q.closed) return
    const before = q.photos.length
    addMore(files)
    const count = q.photos.length - before
    // An opened folder lists only its own photos on the next visit.
    if (count) setToast(t(origin && !origin.copy ? 'drop.addedOnce' : 'drop.added', { count }))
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
      const n = await (origin.copy ? readCopies : readFolder)(origin.dir, (batch) => { const q = p.current(); if (!q.closed) added += q.add(batch) }, { known, onListed: (paths) => { listed = new Set(paths) }, period: origin.period })
      const q = p.current()
      if (listed) q.drop(q.photos.filter((x) => x.source && !listed!.has(x.source.path)).map((x) => x.key))
      // Without photos dropped in from elsewhere: they are not in the folder.
      void rememberFolder(origin.dir, n, origin.copy, false, folderFiles(q).filter((x) => origin.copy || x.source))
      setToast(t('app.rescanned', { count: added }))
    } catch (e) {
      setToast(t('drop.readFailed', { error: e instanceof Error ? e.message : String(e) }))
    }
  }

  /** A new album opens with the default settings and its selected photos, by time and unfiltered, whatever the last one had. */
  const startNew = () => {
    setSettings(DEFAULT_SETTINGS)
    setView('selected')
    setSort('time')
    setCause('')
  }

  /** Back to the start page; choices and analyses stay saved, so the folder list can open the photos again. */
  const home = () => {
    if (!pipeline.photos.length) return
    const count = pipeline.photos.length
    pipeline.dispose()
    releaseTab()
    setUndo(null)
    setMarks(null)
    setPipeline(new Pipeline())
    setViewer(null)
    setOpening(undefined)
    setLink(undefined)
    access?.done(false)
    setAccess(null)
    setAtExport(false)
    // The filter belongs to the photos just closed.
    setCause('')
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
    if (!depth(history.state)) {
      history.pushState({ work: true }, '', withHash('#album'))
      keepScroll()
    }
    const back = () => {
      // The address of a question, typed or pasted into this tab: the photos stay open.
      const question = !history.state && parseQuestion(location.hash)
      if (question) { history.back(); setFaq({ question }); return }
      if (history.state?.work !== true && history.state?.viewer !== true) goHome.current()
    }
    window.addEventListener('popstate', back)
    return () => {
      window.removeEventListener('popstate', back)
      // Closed by the logo or step 1: take our entry off again.
      if (history.state?.work === true) history.back()
    }
  }, [started])

  // The address names the folder and the open photo, so a reload finds them again.
  const shownKey = viewer?.list[viewer.index]?.key
  const syncAddress = () => {
    const at = depth(history.state)
    // Not while the photo of the address is still to come, or while the closed viewer's entry goes away.
    if (!started || !at || (at === 2 && !shownKey)) return
    const hash = at === 2 ? placeHash('photo', albumId, albumId && photoId(albumId, shownKey!)) : placeHash('album', albumId)
    // Without the id (not looked up yet), an address that has one stays.
    if (location.hash !== hash && (albumId || !parsePlace(location.hash))) history.replaceState(history.state, '', withHash(hash))
  }
  useEffect(syncAddress)

  const openAt = (p: Photo) => {
    // After a reload or "forward", the history knows that the album was being shown.
    const show = history.state?.show === true
    const list = viewList(pipeline.photos, result, show ? { view: 'selected', sort, cause: '' } : { view, sort, cause }, p)
    setViewer(startAt(list, list.indexOf(p), show))
  }
  /** "Show album": only the photos of the album, full screen, from the first one on. */
  const showAlbum = () => {
    const list = viewList(pipeline.photos, result, { view: 'selected', sort, cause: '' })
    if (list.length) { setUndo(null); setViewer(startAt(list, 0, true)) }
  }
  const findPhoto = (album: string, id?: string) => (id ? pipeline.photos.find((p) => photoId(album, p.key) === id) : undefined)
  // The place of the address: the photo opens as soon as it is there, then the overview behind it scrolls to its spot.
  const everStarted = useRef(false)
  useEffect(() => { if (started) everStarted.current = true }, [started])
  useEffect(() => {
    if (!arrived) return
    // The open photo is no longer in the folder.
    const open = viewer?.list[viewer.index]
    // oxlint-disable-next-line react/set-state-in-effect -- once, after the folder has been read
    if (arrived.step === 'end' && open && !pipeline.photos.includes(open)) setViewer(null)
    if (!opening) return
    // The user may have gone back or opened another photo meanwhile.
    const wanted = history.state?.viewer === true
    const shown = viewer ? viewer.list[viewer.index] : wanted ? findPhoto(opening.album, opening.photo) : undefined
    // oxlint-disable-next-line react/set-state-in-effect -- the history decides whether the photo opens; it is not state
    if (shown) openAt(shown)
    if (arrived.step === 'first') return
    if (arrived.step === 'saved') {
      const spot = loadSpot(opening.album)
      if (spot && scrollY === 0) { const id = findPhoto(opening.album, spot.photo)?.id; scrollToSpot(spot, () => (id === undefined ? undefined : cardTop(id))) }
      if (shown || !wanted) setOpening(undefined)
      return
    }
    // What the address names is not there: the overview shows instead of the photo, the start page instead of the folder.
    setOpening(undefined)
    if (started) { if (wanted && !shown) history.back() }
    else if (wanted || !everStarted.current) { const n = depth(history.state); if (n) history.go(-n) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per step
  }, [arrived])
  /** No permission: the start page, and only then the end of reading, as closing the photos also moves the history. */
  const refuse = () => {
    const done = access?.done
    setAccess(null)
    setToast(t('resume.denied'))
    const n = depth(history.state)
    if (!n) { done?.(false); return }
    window.addEventListener('popstate', () => done?.(false), { once: true })
    history.go(-n)
  }
  // Back and forward, or an address typed into this tab.
  const follow = () => {
    if (!started && !history.state) { showQuestion(); return }
    const to = parsePlace(location.hash)
    // Another folder, or none open: start anew at that address.
    if (to && (!started || !depth(history.state) || (albumId && to.album !== albumId))) { location.reload(); return }
    if (to && !opening && !viewer && history.state?.viewer === true) {
      const p = findPhoto(to.album, to.photo)
      if (p) openAt(p)
      else history.back()
    }
    syncAddress()
  }
  const following = useRef(follow)
  useEffect(() => { following.current = follow })
  useEffect(() => {
    const go = () => following.current()
    window.addEventListener('popstate', go)
    return () => window.removeEventListener('popstate', go)
  }, [])
  // Keeps the spot in the overview when the page goes away (reload) or into the background, where phones may end it.
  useEffect(() => {
    if (!started || !albumId || opening) return
    const save = () => saveSpot(albumId, cause, (id) => { const p = pipeline.photos.find((x) => x.id === id); return p && photoId(albumId, p.key) })
    const onHide = () => { if (document.visibilityState === 'hidden') save() }
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', onHide)
    return () => { window.removeEventListener('pagehide', save); document.removeEventListener('visibilitychange', onHide) }
  }, [pipeline, started, albumId, opening, cause])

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
    // The photos get new ids.
    setMarks(null)
  }

  const toggle = (p: Photo) => {
    setAtExport(false)
    const next = new Map(choices)
    if (result.selected.has(p.id)) next.set(p.key, 'out')
    else {
      next.set(p.key, 'extra')
      // A photo taken out and put back: when the selection picks it itself, all is as before, and the album does not grow.
      if (choices.get(p.key) === 'out') {
        const without = new Map(overrides)
        without.delete(p.id)
        if (choose(rated, settings, without).selected.has(p.id)) next.delete(p.key)
      }
    }
    setChoices(next)
  }
  /** The tick on a photo in the grid: taking a photo out shows a short note to undo it. */
  const tick = (p: Photo, byKey: boolean) => {
    const inAlbum = result.selected.has(p.id)
    toggle(p)
    hintSeen('grid')
    if (inAlbum) { setToastText(''); setUndo({ items: [[p.key, choices.get(p.key)]], text: t('views.removed'), stay: byKey }) } else setUndo(null)
  }
  /** Adds the marked photos to the album, which grows by them, or takes them out. */
  const move = (photos: Photo[], add: boolean, byKey: boolean) => {
    setAtExport(false)
    const next = new Map(choices)
    for (const p of photos) next.set(p.key, add ? 'extra' : 'out')
    setChoices(next)
    setMarks(null)
    setToastText('')
    setUndo({ items: photos.map((p) => [p.key, choices.get(p.key)]), text: t(add ? 'views.addedMany' : 'views.removedMany', { count: photos.length }), stay: byKey })
  }
  const undoChange = () => {
    if (!undo) return
    undone.current = undo.items.length === 1 ? undo.items[0][0] : ''
    const next = new Map(choices)
    for (const [key, before] of undo.items) {
      if (before) next.set(key, before)
      else next.delete(key)
    }
    setChoices(next)
    setUndo(null)
  }
  useEffect(() => { undoLatest.current = undoChange })
  const automatic = (p: Photo) => {
    const next = new Map(choices)
    next.delete(p.key)
    setChoices(next)
  }

  // The note on a new version shows everywhere, also in the photo view, and says what a reload would cost now. Only
  // short notes and the question for access to the folder come before it.
  const showNewVersion = newVersion && !toast && !undo && !opening && !access && !marking
  const reloadCost: ReloadCost | undefined = !started ? undefined
    : exporting ? 'exporting' : !albumId ? 'pickAgain' : pipeline.finished || pipeline.paused ? undefined : 'analysing'
  // Both float at the same place. The note comes first: the hint stays until the user has done what it tells.
  const hintFits = !showNewVersion && started && !viewer && !marking && !toast && !undo && pipeline.photos.some(hasResult)
  const showGridHint = gridHint && hintFits
  // One hint at a time: how the overview works comes first.
  const showDeviceHint = deviceHint && !gridHint && hintFits && deviceHintFits(count, isTouch(), screen)
  // Opening a photo ends it for good, like closing it (see `settleHints`).
  useEffect(() => { if (showDeviceHint) hintShown('device') }, [showDeviceHint])
  /** Sends the link to the user's other device: only the link, without the words that recommend Albumize to others. */
  const sendLink = async () => {
    const done = await shareLink({ title: 'Albumize', url: pageUrl() })
    if (done === 'shared' || done === 'copied') hintSeen('device')
    if (done === 'copied' || done === 'failed') setToast(t(`shareApp.${done}`))
  }
  /** The last choices are saved with a delay (see above): save them first. */
  const reload = async () => {
    if (started && !otherTab) await saveChoices(new Set(pipeline.photos.map((p) => p.key)), choices, count).catch(() => {})
    location.reload()
  }

  const drag = usePageDrop(started && !viewer ? (dropped) => void dropMore(dropped).catch((e) => setToast(t('drop.readFailed', { error: e instanceof Error ? e.message : String(e) }))).finally(() => setTaking(undefined)) : undefined, started)
  return (
    <>
      {started && <DropOverlay state={drag} text={t('drop.releaseMore')} taking={taking} />}
      <header ref={header} className={started ? 'top started' : 'top'}>
        <a className="brand" href="./" onClick={(e) => { e.preventDefault(); home() }}><Logo /> {t('app.title')}</a>
        <Steps step={!started && !opening ? 1 : atExport ? 3 : 2} onChoose={home} onCheck={toCheck} onExport={toExport} />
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
            <button type="button" className="menu-item" onClick={showFaq}>{t('faq.title')}</button>
            {started && (origin && !origin.copy
              ? <button type="button" className="menu-item" onClick={() => { menu.current?.removeAttribute('open'); void rescan() }}>{t('app.rescan')}</button>
              : (
                <label className="menu-item">
                  {t('app.more')}
                  <input type="file" accept="image/*" multiple onClick={wait.open} onChange={(e) => {
                    const files = [...(e.target.files ?? [])]
                    e.target.value = ''
                    wait.arrived(files.length)
                    if (files.length) addMore(files)
                    menu.current?.removeAttribute('open')
                  }} />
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
      <main tabIndex={-1} className={started ? "working" : undefined}>
        {!started
          ? <DropZone
            onFiles={addFiles} onSaved={showSaved} onGone={(keys) => pipeline.current().drop(keys)} onReading={(r) => pipeline.current().setReading(r)} mode={mode} onMode={setMode} onNew={startNew} onKnown={(saved) => setSettings(saved ? parseSettings(saved) : loadSettings())} onSource={(s, title = '') => { setSource(s); setTitle(title); setOrigin(null) }} onOrigin={setOrigin}
            opening={!!opening} link={link} onLinked={() => { setLink(undefined); setArrived({ step: 'end' }) }} onAsk={(dir, name) => new Promise<boolean>((done) => setAccess({ dir, name, done }))}
            session={session} onForget={() => { void clearAll(); setSession(undefined); setChoices(new Map()); setToast(t('resume.forgotten')) }}
          />
          : (
            <div className="layout">
              <Sidebar
                pipeline={pipeline} result={result} updating={updating} settings={settings} onSettings={setSettings}
                sort={sort} onToast={setToast} album={album} onRename={rename} onPause={pause} onExport={() => setAtExport(true)} onExporting={setExporting}
                onUpgrade={mode === 'precise' ? undefined : upgrade}
              />
              <Results
                photos={pipeline.photos} finished={pipeline.finished} result={result} updating={updating} overrides={overrides} view={view} onView={(v) => { setView(v); setAtExport(false); if (v !== view) setMarks(null) }}
                sort={sort} onSort={setSort} onOpen={(list, index) => { hintSeen('grid'); setUndo(null); setViewer(startAt(list, index)) }} onToggle={tick}
                onClearOverrides={() => { setChoices(new Map()); setToast(t('export.cleared')) }}
                cause={cause} onCause={setCause} onShow={showAlbum}
                marks={marks} onMarks={(m) => { if (m && !marks) setUndo(null); setMarks(m) }} onMove={move}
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
      <PickerWait wait={wait} />
      {started && (
        <BottomBar
          pipeline={pipeline} selected={result.selected.size} updating={updating} onExport={toExport}
        />
      )}
      {viewer && (
        <Viewer
          list={viewer.list} index={viewer.index} show={viewer.show} result={result} overrides={overrides}
          onIndex={(index) => setViewer(startAt(viewer.base, index, viewer.show))} onClose={() => setViewer(null)}
          onToggle={toggle} onAutomatic={automatic} onSimilar={(p) => setViewer(showSimilar(viewer, p, result.groups.find((g) => g.includes(p)) ?? []))}
          note={showNewVersion && <NewVersion className="on-photo" cost={reloadCost} onReload={() => void reload()} />}
        />
      )}
      {showGridHint && (
        <Hint id="grid" text={t(isTouch() ? 'hint.gridTouch' : 'hint.gridMouse')} />
      )}
      {showDeviceHint && (
        <Hint id="device" className="device" text={t('hint.device')}>
          <button type="button" className="send" onClick={() => void sendLink()}>{t('hint.deviceSend')}</button>
        </Hint>
      )}
      {/* The region is always there: screen readers only announce changes inside a region they know. */}
      <div role="status">
        {undo
          ? <div className="toast undo"><span>{undo.text}</span><button type="button" aria-keyshortcuts="Control+Z Meta+Z" title={`${t('views.undo')} (Ctrl+Z)`} onClick={undoChange}>{t('views.undo')}</button></div>
          : toast && <div className="toast">{toast}</div>}
      </div>
      <div role="status">
        {showNewVersion && !viewer && <NewVersion cost={reloadCost} onReload={() => void reload()} />}
      </div>
      {models && (
        <Modal title={models.q} onCancel={() => setModels(null)}>
          <div className="modal-scroll"><Answer text={models.a} /></div>
          <div className="confirm"><button type="button" onClick={() => setModels(null)}>{t('viewer.close')}</button></div>
        </Modal>
      )}
      {faq && <FaqDialog question={faq.question} onClose={() => setFaq(null)} />}
      {installHelp && installKind !== 'none' && (
        <Modal title={t('install.title')} onCancel={() => setInstallHelp(false)}>
          <p>{t(`install.${installKind}`)}</p>
          <div className="confirm"><button type="button" onClick={() => setInstallHelp(false)}>{t('viewer.close')}</button></div>
        </Modal>
      )}
      {access && (
        <Modal title={t('resume.accessTitle', { name: access.name })} onCancel={refuse}>
          <p>{t('resume.access')}</p>
          <div className="confirm">
            <button type="button" onClick={refuse}>{t('resume.forgetNo')}</button>
            <button type="button" className="primary" onClick={() => {
              void mayRead(access.dir).catch(() => false).then((ok) => { if (!ok) { refuse(); return } setAccess(null); access.done(true) })
            }}>{t('resume.accessYes')}</button>
          </div>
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
