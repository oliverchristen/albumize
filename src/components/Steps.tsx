import { useTranslation } from 'react-i18next'
import { IconCheck } from './Icons'
import type { Pipeline } from '../pipeline'
import { progress } from './progress'

import { scrollToId as scrollTo } from '../stickyHeader'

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
export function BottomBar({ pipeline, selected }: { pipeline: Pipeline; selected: number }) {
  const { t } = useTranslation()
  const { running, pct, line } = progress(pipeline, t)
  return (
    <div className="bottombar">
      <div className="bb-status">
        {running
          ? <><b>{pct} %</b><span>{line}</span><i className="bb-bar" style={{ width: pct + '%' }} /></>
          : <><b>{selected}</b><span>{t('stats.selected')}</span></>}
      </div>
      <button type="button" className="primary" onClick={() => scrollTo('export')}>{t('export.title')}</button>
    </div>
  )
}
