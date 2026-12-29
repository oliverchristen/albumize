import { useTranslation } from 'react-i18next'
import { IconShareApp } from './Icons'
import { pageUrl } from '../i18n'
import { shareLink } from '../shareLink'

/** Shares the link to Albumize (not any photo) with the system share sheet, or copies it. */
export function ShareApp({ onToast, className = 'link' }: { onToast(text: string): void, className?: string }) {
  const { t } = useTranslation()
  const share = async () => {
    const done = await shareLink({ title: 'Albumize', text: t('shareApp.text'), url: pageUrl() })
    if (done === 'copied' || done === 'failed') onToast(t(`shareApp.${done}`))
  }
  return (
    <button type="button" className={`share-app ${className}`} onClick={() => void share()}>
      {className === 'link' ? t('shareApp.button') : <><IconShareApp /> {t('shareApp.button')}</>}
    </button>
  )
}
