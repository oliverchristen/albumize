import { useTranslation } from 'react-i18next'
import { closeNewVersion } from '../newVersion'

/** What a reload would cost now: the export or the analysis stops, or the user must pick the photos again. */
export type ReloadCost = 'exporting' | 'pickAgain' | 'analysing'

/**
 * The note that a newer version is online. It floats over the page, inside a region that announces it. In the photo view
 * (`className`) it floats over the photo and is that region itself.
 */
export function NewVersion({ cost, className, onReload }: { cost?: ReloadCost; className?: string; onReload(): void }) {
  const { t } = useTranslation()
  return (
    <div className={className ? 'tip new-version ' + className : 'tip new-version'} role={className && 'status'}>
      <span>{t('newVersion.text')}{cost && ' ' + t(`newVersion.${cost}`)}</span>
      <button type="button" className="reload" onClick={onReload}>{t('newVersion.reload')}</button>
      <button type="button" aria-label={t('hint.close')} title={t('hint.close')} onClick={closeNewVersion}>✕</button>
    </div>
  )
}
