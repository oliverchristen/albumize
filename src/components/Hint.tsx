import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { hintSeen, type HintId } from '../hints'

/** A short hint at first use: it floats over the page, so nothing moves when it comes or goes. `children`: a button for what it proposes. */
export function Hint({ id, text, className, children }: { id: HintId; text: string; className?: string; children?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className={className ? 'tip ' + className : 'tip'} role="status">
      <span>{text}</span>
      {children}
      <button type="button" aria-label={t('hint.close')} title={t('hint.close')} onClick={() => hintSeen(id)}>✕</button>
    </div>
  )
}
