import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { filesFromDrop } from './drop'
import { isTouch } from './media'

interface Props {
  onFiles(files: File[]): void
  useModels: boolean
  onUseModels(on: boolean): void
}

export function DropZone({ onFiles, useModels, onUseModels }: Props) {
  const { t } = useTranslation()
  const [over, setOver] = useState(false)
  const [touch] = useState(isTouch)
  return (
    <section
      className={'drop' + (over ? ' over' : '')}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={async (e) => { e.preventDefault(); setOver(false); onFiles(await filesFromDrop(e)) }}
    >
      <div>
        <p className="big">{touch ? t('drop.titleTouch') : t('drop.title')}</p>
        <div className="pick">
          {!touch && (
            <label className="button primary">
              {t('drop.folder')}
              <input type="file" multiple {...{ webkitdirectory: '' }} onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
            </label>
          )}
          <label className={'button' + (touch ? ' primary' : '')}>
            {touch ? t('drop.filesTouch') : t('drop.files')}
            <input type="file" accept="image/*" multiple onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
          </label>
        </div>
        <label className="check centre"><input type="checkbox" checked={useModels} onChange={(e) => onUseModels(e.target.checked)} /> {t('drop.ml')}</label>
        <p className="small">{t('drop.formats')}</p>
        <ul>
          <li><b>{t('drop.qualityTitle')}</b>{t('drop.quality')}</li>
          <li><b>{t('drop.similarTitle')}</b>{t('drop.similar')}</li>
          <li><b>{t('drop.beautyTitle')}</b>{t('drop.beauty')}</li>
        </ul>
      </div>
    </section>
  )
}
