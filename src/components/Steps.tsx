import { useTranslation } from 'react-i18next'
import { IconCheck } from './Icons'
import type { Pipeline } from '../pipeline'
import { progress } from './progress'

/** Where the user is: 1 choose photos, 2 check the choice, 3 export. Steps 2 and 3 jump to their part of the page. */
export function Steps({ step, onChoose, onCheck, onExport }: { step: 1 | 2 | 3; onChoose(): void; onCheck(): void; onExport(): void }) {
  const { t } = useTranslation()
  const items = [t('steps.choose'), t('steps.check'), t('steps.export')]
  return (
    <ol className="steps">
      {items.map((label, i) => {
        const n = i + 1
        const state = n < step ? 'done' : n === step ? 'now' : 'next'
        const go = step === 1 ? undefined : n === 1 ? onChoose : n === 2 ? onCheck : onExport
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
export function BottomBar({ pipeline, selected, updating, onExport }: { pipeline: Pipeline; selected: number; updating: boolean; onExport(): void }) {
  const { t } = useTranslation()
  const { running, pct, open, line } = progress(pipeline, t)
  return (
    <div className="bottombar">
      <div className="bb-status">
        {running
          ? <>{!open && <b>{pct} %</b>}<span>{line}</span><i className={`bb-bar${open ? ' open' : ''}${pipeline.paused ? '' : ' moving'}`} style={{ width: open ? '100%' : pct + '%' }} /></>
          : <><b>{selected}</b><span>{t('stats.selected')}</span></>}
      </div>
      {/* The overview can be off the screen while the user changes a setting. The spinner keeps its place when hidden. */}
      <span className={`spinner${updating ? ' on' : ''}`} aria-hidden="true" />
      <button type="button" className="primary" onClick={onExport}>{t('export.title')}</button>
    </div>
  )
}
