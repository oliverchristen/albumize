import { useTranslation } from 'react-i18next'
import { hintSeen, type HintId } from '../hints'

/** A short hint at first use: it floats over the page, so nothing moves when it comes or goes. */
export function Hint({ id, text, className }: { id: HintId; text: string; className?: string }) {
  const { t } = useTranslation()
  return (
    <div className={className ? 'hint ' + className : 'hint'} role="status">
      <span>{text}</span>
      <button type="button" aria-label={t('hint.close')} title={t('hint.close')} onClick={() => hintSeen(id)}>✕</button>
    </div>
  )
}
