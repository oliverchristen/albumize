import { useTranslation } from 'react-i18next'
import { IconCheck } from './Icons'

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

/** Where the user is: 1 choose photos, 2 check the choice, 3 export. Steps 2 and 3 jump to their part of the page. */
export function Steps({ step, onChoose }: { step: 1 | 2; onChoose(): void }) {
  const { t } = useTranslation()
  const items = [t('steps.choose'), t('steps.check'), t('steps.export')]
  return (
    <ol className="steps">
      {items.map((label, i) => {
        const n = i + 1
        const state = n < step ? 'done' : n === step ? 'now' : 'next'
        const go = step === 2 && n === 1 ? onChoose : step === 2 && n === 2 ? () => scrollTo('views') : step === 2 && n === 3 ? () => scrollTo('export') : undefined
        return (
          <li key={n} className={state} aria-current={state === 'now' ? 'step' : undefined}>
            <button type="button" disabled={!go} onClick={go}>
              <span className="dot">{state === 'done' ? <IconCheck /> : n}</span>
              <span className="label">{label}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/** Phones: progress or the number chosen, and the way to export, always in reach at the bottom. */
export function BottomBar({ busy, done, all, selected }: { busy: boolean; done: number; all: number; selected: number }) {
  const { t } = useTranslation()
  // Never 100 % while photos are still being read or analysed, as in the side bar.
  const pct = all ? Math.min(busy ? 99 : 100, Math.round((done / all) * 100)) : 0
  return (
    <div className="bottombar">
      <div className="bb-status">
        {busy
          ? <><b>{pct} %</b><span>{t('stats.progress', { done, all })}</span><i className="bb-bar" style={{ width: pct + '%' }} /></>
          : <><b>{selected}</b><span>{t('stats.selected')}</span></>}
      </div>
      <button type="button" className="primary" onClick={() => scrollTo('export')}>{t('export.title')}</button>
    </div>
  )
}
