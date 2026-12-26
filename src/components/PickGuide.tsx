import { useTranslation } from 'react-i18next'
import { IconCheck, IconSearch } from './Icons'
import { exampleMonth } from './exampleMonth'

const cells = (n: number) => Array.from({ length: n }, (_, i) => <i key={i} />)

/**
 * How to pick the photos of one trip in the photo picker of the iPhone and iPad, with a small moving picture per step.
 * The picker belongs to iOS: the page can neither search in it nor select anything, only tell how.
 * The picker has the search of the Photos app (https://developer.apple.com/videos/play/wwdc2020/10652/), which finds
 * places and months. Apple describes the swipe only for the Photos app, so the text names tapping first.
 */
export function PickGuide() {
  const { t, i18n } = useTranslation()
  const place = t('drop.guidePlace')
  const steps = t('drop.guideSteps', { returnObjects: true, place, month: exampleMonth(i18n.language) }) as string[]
  const pictures = [
    <span key="search" className="pic search"><span><IconSearch /><b>{place}</b></span></span>,
    <span key="swipe" className="pic swipe">
      <span className="cells">{cells(12)}</span>
      <span className="cells marked first">{cells(4)}</span>
      <span className="cells marked rest">{cells(8)}</span>
      <span className="finger" />
    </span>,
    <span key="add" className="pic add"><span className="cells">{cells(12)}</span><span className="ok"><IconCheck /></span></span>,
  ]
  return (
    <div className="guide">
      <b>{t('drop.guideTitle')}</b>
      <ol>{steps.map((x, i) => <li key={x}><span aria-hidden="true">{pictures[i]}</span><span>{x}</span></li>)}</ol>
    </div>
  )
}
