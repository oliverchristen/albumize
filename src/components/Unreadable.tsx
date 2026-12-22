import { useTranslation } from 'react-i18next'
import type { Photo, Problem } from '../analysis/types'
import { Modal } from './Modal'

/** Rows shown: without a connection, a cloud folder can have thousands of unreadable photos. */
const MAX_ROWS = 300

const PROBLEMS: Problem[] = ['access', 'empty', 'broken', 'heic', 'unknown', 'stopped']

/** Which photos could not be read, by reason, each with its file name and folder. */
export function Unreadable({ photos, offline, onClose }: { photos: Photo[]; offline: boolean; onClose(): void }) {
  const { t } = useTranslation()
  const failed = photos.filter((p) => p.status === 'err')
  const of = (problem: Problem) => failed.filter((p) => (p.problem ?? 'stopped') === problem)
  // The reasons one after the other, up to MAX_ROWS photos in all.
  const shown = new Set(PROBLEMS.flatMap(of).slice(0, MAX_ROWS))
  return (
    <Modal title={t('unreadable.title', { count: failed.length })} onCancel={onClose}>
      {/* It can take the focus, so the keyboard can scroll it. */}
      <div className="modal-scroll unreadable" tabIndex={0} role="group" aria-label={t('unreadable.list')}>
        {PROBLEMS.map((problem) => {
          const list = of(problem)
          if (!list.length) return null
          const rows = list.filter((p) => shown.has(p))
          return (
            <section key={problem}>
              <h3>{t(`unreadable.${problem}`)} <span className="n">{list.length}</span></h3>
              <p>{problem === 'access' && offline ? t('stats.errorsOffline') : t(`unreadable.${problem}Hint`)}</p>
              <ul>
                {rows.map((p) => {
                  const cut = p.name.lastIndexOf('/')
                  return <li key={p.id}><b>{p.name.slice(cut + 1)}</b>{cut > 0 && <span>{p.name.slice(0, cut)}</span>}</li>
                })}
              </ul>
              {rows.length < list.length && <p>{t('unreadable.more', { n: list.length - rows.length })}</p>}
            </section>
          )
        })}
      </div>
      <div className="confirm"><button type="button" onClick={onClose}>{t('viewer.close')}</button></div>
    </Modal>
  )
}
