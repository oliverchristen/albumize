import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { canPickFolder, filesFromDrop, pickFolder, reopenFolder, type DirEntry } from './drop'
import { IconCheck, IconSharp, IconSimilar, IconSpark } from './Icons'
import { isTouch } from './media'
import { loadFolders, rememberFolder, type Folder, type Session } from '../store'
import { MODES, type Mode } from '../settings'

interface Props {
  onFiles(files: File[]): void
  mode: Mode
  onMode(m: Mode): void
  /** Work saved on an earlier visit. */
  session?: Session
  onForget(): void
  /** Name of the folder the photos come from, for the album name. */
  onSource(name: string): void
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

export function DropZone({ onFiles, mode, onMode, session, onForget, onSource }: Props) {
  const { t, i18n } = useTranslation()
  const [over, setOver] = useState(false)
  const [touch] = useState(isTouch)
  const folderPicker = canPickFolder()
  const [reading, setReading] = useState<string>('')
  const [folders, setFolders] = useState<Folder[]>([])
  const [confirm, setConfirm] = useState(false)
  const dirInput = useRef<HTMLInputElement>(null)
  const filesRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (folderPicker) void loadFolders().then(setFolders) }, [folderPicker])

  const [loading, setLoading] = useState(false)
  const read = async (go: () => Promise<number | null>) => {
    setReading('')
    setLoading(true)
    try {
      const n = await go()
      setLoading(false)
      setReading(n === 0 ? t('drop.noImages') : '')
      return n
    } catch (e) {
      setLoading(false)
      setReading(t('drop.readFailed', { error: e instanceof Error ? e.message : String(e) }))
      return null
    }
  }
  const remember = (dir: DirEntry, n: number | null) => { if (n) void rememberFolder(dir, n).then(setFolders) }
  const chooseFolder = async () => {
    let dir: DirEntry | undefined
    const n = await read(() => pickFolder((batch) => onFiles(batch), (d) => { dir = d; onSource(d.name) }))
    if (dir) remember(dir, n)
  }
  /** Opens a folder from an earlier visit again; the browser asks for permission once more. */
  const reopen = async (f: Folder) => {
    onSource(f.name)
    const n = await read(() => reopenFolder(f.handle, (batch) => onFiles(batch)))
    if (n === null) setReading(t('resume.denied'))
    else remember(f.handle, n)
  }
  /** Without a remembered folder: the same picker as last time. */
  const resume = () => {
    if (folderPicker) void chooseFolder()
    else (touch ? filesRef : dirInput).current?.click()
  }
  const filesInput = (
    <input ref={filesRef} type="file" accept="image/*" multiple onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
  )
  return (
    <>
      <section
        className={'hero' + (over ? ' over' : '')}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={async (e) => { e.preventDefault(); setOver(false); onFiles(await filesFromDrop(e)) }}
      >
        <div className="hero-text">
          <h1>{t('drop.headline')}</h1>
          <p className="lead">{t('drop.lead')}</p>
          {(!!session?.count || folders.length > 0) && (
            <div className="resume">
              <b>{t('resume.title')}</b>
              {!!session?.count && (
                <span>{t('resume.text', { count: session.count, chosen: session.overrides.length, date: new Date(session.savedAt).toLocaleDateString(i18n.language) })}</span>
              )}
              {folders.length > 0
                ? (
                  <ul className="folders">
                    {folders.map((f) => (
                      <li key={f.opened}>
                        <button type="button" onClick={() => void reopen(f)}>
                          <b>{f.name}</b>
                          <span>{t('resume.folder', { count: f.count, date: new Date(f.opened).toLocaleDateString(i18n.language) })}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )
                : <button type="button" className="resume-go" onClick={resume}>{t('resume.choose')}</button>}
              {confirm
                ? (
                  <div className="confirm" role="group" aria-label={t('resume.forget')}>
                    <span>{t('resume.forgetAsk')}</span>
                    <button type="button" className="danger" onClick={() => { setConfirm(false); setFolders([]); onForget() }}>{t('resume.forgetYes')}</button>
                    <button type="button" onClick={() => setConfirm(false)}>{t('resume.forgetNo')}</button>
                  </div>
                )
                : <button type="button" className="link" onClick={() => setConfirm(true)}>{t('resume.forget')}</button>}
            </div>
          )}
          <div className="pick">
            {folderPicker && (
              <button type="button" className="primary" onClick={() => void chooseFolder()}>{t('drop.folder')}</button>
            )}
            {!touch && !folderPicker && (
              <label className="button primary">
                {t('drop.folder')}
                <input ref={dirInput} type="file" multiple {...{ webkitdirectory: '' }} onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
              </label>
            )}
            <label className={'button' + (touch && !folderPicker ? ' primary' : ' light')}>
              {touch ? t('drop.filesTouch') : t('drop.files')}
              {filesInput}
            </label>
            {touch && (
              // Without an image type, Android opens its file picker, which includes Drive and OneDrive, not the photo picker.
              <label className="button light">
                {t('drop.cloud')}
                <input type="file" multiple onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
              </label>
            )}
          </div>
          {touch && <p className="hint">{t('drop.cloudHint')}</p>}
          {reading && <p className="hint" role="status">{reading}</p>}
          {loading && (
            <div className="loading" role="status">
              <span className="spinner" aria-hidden="true" />
              {t('drop.opening')}
            </div>
          )}
          {!touch && <p className="hint">{t('drop.title')}</p>}
          <fieldset className="mode">
            <legend>{t('mode.title')}</legend>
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
          <p className="hint">{t('drop.formats')}</p>
        </div>
        <Prints />
      </section>
      <ul className="features">
        <li><span className="icon"><IconSharp /></span><b>{t('drop.qualityTitle')}</b>{t('drop.quality')}</li>
        <li><span className="icon"><IconSimilar /></span><b>{t('drop.similarTitle')}</b>{t('drop.similar')}</li>
        <li><span className="icon"><IconSpark /></span><b>{t('drop.beautyTitle')}</b>{t('drop.beauty')}</li>
      </ul>
      <section className="faq">
        <h2>{t('faq.title')}</h2>
        {(t('faq.items', { returnObjects: true }) as { q: string; a: string }[]).map((i) => (
          <details key={i.q}>
            <summary>{i.q}</summary>
            <p>{i.a}</p>
          </details>
        ))}
      </section>
    </>
  )
}
