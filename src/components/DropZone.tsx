import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { canPickFolder, filesFromDrop, pickFolder } from './drop'
import { IconCheck, IconSharp, IconSimilar, IconSpark } from './Icons'
import { isTouch } from './media'

interface Props {
  onFiles(files: File[]): void
  useModels: boolean
  onUseModels(on: boolean): void
}

/** Three prints on a table: the app's idea in one picture. */
function Prints() {
  const { t } = useTranslation()
  return (
    <div className="prints" role="img" aria-label={t('illo.label')}>
      <figure className="print p1"><div className="shot sea" /><span className="tag">{t('illo.similar')}</span></figure>
      <figure className="print p2"><div className="shot hills blur" /><span className="tag">{t('illo.blurred')}</span></figure>
      <figure className="print p3"><div className="shot sunset" /><span className="tag best"><IconCheck /> {t('illo.best')}</span></figure>
    </div>
  )
}

export function DropZone({ onFiles, useModels, onUseModels }: Props) {
  const { t } = useTranslation()
  const [over, setOver] = useState(false)
  const [touch] = useState(isTouch)
  const folderPicker = canPickFolder()
  const [reading, setReading] = useState<string>('')
  const chooseFolder = async () => {
    setReading(t('drop.reading', { count: 0 }))
    try {
      const files = await pickFolder((n) => setReading(t('drop.reading', { count: n })))
      setReading('')
      if (files) onFiles(files)
    } catch (e) {
      setReading(t('drop.readFailed', { error: e instanceof Error ? e.message : String(e) }))
    }
  }
  const filesInput = (
    <input type="file" accept="image/*" multiple onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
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
          <div className="pick">
            {touch && folderPicker && (
              <button type="button" className="primary" onClick={chooseFolder}>{t('drop.folder')}</button>
            )}
            {!touch && (
              <label className="button primary">
                {t('drop.folder')}
                <input type="file" multiple {...{ webkitdirectory: '' }} onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
              </label>
            )}
            <label className={'button' + (touch && !folderPicker ? ' primary' : ' light')}>
              {touch ? t('drop.filesTouch') : t('drop.files')}
              {filesInput}
            </label>
          </div>
          {reading && <p className="hint" role="status">{reading}</p>}
          {!touch && <p className="hint">{t('drop.title')}</p>}
          <label className="check"><input type="checkbox" checked={useModels} onChange={(e) => onUseModels(e.target.checked)} /> {t('drop.ml')}</label>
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
