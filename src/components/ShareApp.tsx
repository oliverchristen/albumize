import { useTranslation } from 'react-i18next'
import { IconShareApp } from './Icons'
import { pageUrl } from '../i18n'

/** Shares the link to Albumize (not any photo) with the system share sheet, or copies it. */
export function ShareApp({ onToast, className = 'link', icon = false }: { onToast(text: string): void, className?: string, icon?: boolean }) {
  const { t } = useTranslation()
  const share = async () => {
    const url = pageUrl()
    const data = { title: 'Albumize', text: t('shareApp.text'), url }
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
        await navigator.share(data)
        return
      }
      await navigator.clipboard.writeText(url)
      onToast(t('shareApp.copied'))
    } catch (e) {
      if ((e as Error).name !== 'AbortError') onToast(t('shareApp.failed'))
    }
  }
  return (
    <button
      type="button" className={`share-app ${className}`} onClick={() => void share()}
      aria-label={icon ? t('shareApp.button') : undefined} title={icon ? t('shareApp.button') : undefined}
    >
      {className === 'link' ? t('shareApp.button') : <><IconShareApp />{!icon && ` ${t('shareApp.button')}`}</>}
    </button>
  )
}
