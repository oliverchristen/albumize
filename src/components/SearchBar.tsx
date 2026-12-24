import { useTranslation } from 'react-i18next'
import { isLang } from '../languages'
import { isFood } from './easterEggs'
import { Fixed } from './Fixed'
import { Modal } from './Modal'
import type { PhotoSearch } from './usePhotoSearch'

interface Props {
  search: PhotoSearch
  /** Photos found in this view, or groups with such photos. */
  hits: number
  groups: boolean
  /** False when no photo has the data a search needs (accuracy "Fast", or the models did not load). */
  possible: boolean
}

const mb = (bytes: number) => Math.round(bytes / 1e6)

/** The search field over the photos, one line below it that always has its place, and the dialog for the download. */
export function SearchBar({ search: s, hits, groups, possible }: Props) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage ?? ''
  const asking = s.state === 'ask' || s.state === 'loading'
  const texts = {
    hint: t('search.hint'), running: t('search.running'), failed: t('search.failed'), memory: t('ml.memory'), impossible: t('search.impossible'), food: t('search.food'),
  }
  const line = !possible ? texts.impossible
    : s.state === 'running' || s.state === 'failed' || s.state === 'memory' ? texts[s.state]
    : s.found && hits && isLang(lang) && isFood(s.found.text, lang) ? texts.food
    : s.found ? t(groups ? 'search.groups' : 'search.hits', { count: hits })
    : texts.hint
  const total = mb(s.total)
  return (
    <>
      <form className="photo-search" role="search" onSubmit={(e) => { e.preventDefault(); if (possible) s.submit() }}>
        <input type="search" enterKeyHint="search" maxLength={200} placeholder={t('search.placeholder')} aria-label={t('search.placeholder')} value={s.query} onChange={(e) => s.setQuery(e.target.value)} />
        <button type="submit" disabled={!possible || !s.query.trim() || s.state === 'running'}>{t('search.button')}</button>
        <div role="status"><Fixed className="search-line" sizes={Object.values(texts)}>{line}</Fixed></div>
      </form>
      {asking && (
        <Modal title={t('search.title')} onCancel={s.cancel}>
          <p>{t('search.ask', { size: total })} {t('search.private')}</p>
          {/* Here from the start, so the buttons stay in place when the download begins. */}
          <div className="search-load" data-on={s.state === 'loading' || undefined}>
            <div className="bar" role="progressbar" aria-label={t('search.title')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((s.loaded / s.total) * 100)}><i style={{ width: `${(s.loaded / s.total) * 100}%` }} /></div>
            <span>{t('search.progress', { loaded: mb(s.loaded), total })}</span>
          </div>
          <div className="confirm">
            <button type="button" onClick={s.cancel}>{t('search.cancel')}</button>
            <button type="button" className="primary" disabled={s.state === 'loading'} onClick={s.download}>{t('search.download')}</button>
          </div>
        </Modal>
      )}
    </>
  )
}
