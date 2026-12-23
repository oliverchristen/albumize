import { useTranslation } from 'react-i18next'
import { Modal } from './Modal'
import type { usePickerWait } from './usePickerWait'

/** The wait for the photos of the iPhone and iPad picker, and what helps when none arrive. */
export function PickerWait({ wait }: { wait: ReturnType<typeof usePickerWait> }) {
  const { t } = useTranslation()
  if (wait.state === 'waiting') {
    return (
      <div className="loading picker-wait">
        <span className="spinner" aria-hidden="true" />
        <span role="status">{t('drop.waiting')}</span>
        <p>{t('drop.waitingHint')}</p>
        <button type="button" onClick={wait.help}>{t('drop.waitingStop')}</button>
      </div>
    )
  }
  if (wait.state === 'help') {
    return (
      <Modal title={t('drop.nothing')} onCancel={wait.close}>
        <span>{t('drop.nothingWhy')}</span>
        <ul className="tips">{(t('drop.nothingTips', { returnObjects: true }) as string[]).map((x) => <li key={x}>{x}</li>)}</ul>
        <div className="confirm">
          <button type="button" className="primary" onClick={wait.close}>{t('drop.nothingOk')}</button>
        </div>
      </Modal>
    )
  }
  return null
}
