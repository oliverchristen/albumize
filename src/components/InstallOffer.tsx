import { useTranslation } from 'react-i18next'
import { dismissInstall, install, useInstallKind } from '../install'

/** Offers to install Albumize as an app, or tells how. Shown only after an analysis is done; it can be hidden for good. */
export function InstallOffer() {
  const { t } = useTranslation()
  const kind = useInstallKind()
  if (kind === 'none') return null
  return (
    <div className="box buttons install">
      <h2>{t('install.title')}</h2>
      <p className="note">{t(`install.${kind}`)}</p>
      {kind === 'prompt' && <button type="button" className="primary" onClick={() => void install()}>{t('install.button')}</button>}
      <button type="button" className="link" onClick={dismissInstall}>{t('install.dismiss')}</button>
    </div>
  )
}
