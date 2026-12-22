import { useTranslation } from 'react-i18next'
import { hasResult, type Photo } from '../analysis/types'
import type { Override, Result } from '../selection/select'
import type { SortOrder } from '../App'
import { IconCheck, IconFullscreen } from './Icons'
import { reasonKeys, reasonText } from './reason'
import { Thumb } from './Thumb'
import { prepare } from './fullImages'
import { similarGroups, viewBase, viewList } from './viewList'

export type View = 'selected' | 'groups' | 'rest' | 'all'
const VIEWS: View[] = ['selected', 'groups', 'rest', 'all']

interface Props {
  photos: Photo[]
  result: Result
  overrides: Map<number, Override>
  view: View
  onView(v: View): void
  sort: SortOrder
  onSort(s: SortOrder): void
  onOpen(list: Photo[], index: number): void
  /** Puts a photo into the album or takes it out. */
  onToggle(p: Photo): void
  /** Lets the selection decide again for every photo changed by hand. */
  onClearOverrides(): void
  /** Reason filter in the left-out view (a key from `reasonKeys`), or '' for all. */
  cause: string
  onCause(cause: string): void
  /** Shows the album to other people, full screen. */
  onShow(): void
}

export function Results({ photos, result, overrides, view, onView, sort, onSort, onOpen, onToggle, onClearOverrides, cause, onCause, onShow }: Props) {
  const { t } = useTranslation()
  const ok = photos.filter(hasResult)
  // Every count gets room for as many digits as the number of photos, so the tabs do not move while they count.
  const digits = String(photos.length).length
  const counts: Record<View, number> = {
    selected: result.selected.size,
    groups: result.groups.filter((g) => g.length > 1).length,
    rest: ok.length - result.selected.size,
    all: ok.length,
  }

  const card = (p: Photo, list: Photo[], i: number) => {
    const r = result.ratings.get(p.id)
    const inAlbum = result.selected.has(p.id)
    const o = overrides.get(p.id)
    return (
      <div key={p.id} data-photo={p.id} className={'photo' + (inAlbum ? ' in' : ' out')}>
        <button
          type="button" className="open" onClick={() => onOpen(list, i)} aria-label={t('views.open', { name: p.file?.name ?? p.name })}
          onPointerEnter={(e) => void prepare(p, e.pointerType === 'mouse' ? 80 : 0)} onFocus={() => void prepare(p)}
        >
          <Thumb photo={p} index={i} />
          <span className="score">{Math.round((r?.total ?? 0) * 100)}</span>
          {o && <span className="pin">{o === 'in' ? t('views.pinIn') : t('views.pinOut')}</span>}
          <span className="meta">{reasonText(t, r?.reason) || '\u00a0'}</span>
        </button>
        <button
          type="button" className="tick" aria-pressed={inAlbum} onClick={() => onToggle(p)}
          aria-label={inAlbum ? t('viewer.remove') : t('viewer.add')} title={inAlbum ? t('viewer.remove') : t('viewer.add')}
        >
          <IconCheck />
        </button>
      </div>
    )
  }

  let body
  if (view === 'groups') {
    const groups = similarGroups(result)
    const flat = groups.flat()
    const starts: number[] = []
    groups.reduce((n, g) => { starts.push(n); return n + g.length }, 0)
    body = groups.length
      ? groups.map((g, gi) => {
        const start = starts[gi]
        return (
          <section key={g[0].id} className="group">
            <h3>{t('views.groupTitle', { count: g.length })}</h3>
            <div className="grid small">{g.map((p, i) => card(p, flat, start + i))}</div>
          </section>
        )
      })
      : <div className="empty">{t('views.noGroups')}</div>
  } else {
    const base = viewBase(photos, result, view)
    let summary = null
    if (view === 'rest' && base.length) {
      // How many photos each reason left out, largest first; a tap shows only those photos.
      const counts = new Map<string, number>()
      for (const p of base) for (const k of reasonKeys(result.ratings.get(p.id)?.reason)) counts.set(k, (counts.get(k) ?? 0) + 1)
      const active = counts.has(cause) ? cause : ''
      summary = (
        <div className="causes" role="group" aria-label={t('views.causes')}>
          <button type="button" aria-pressed={!active} onClick={() => onCause('')}>{t('views.allCauses')} <b>{base.length}</b></button>
          {[...counts].sort((a, b) => Number(b[0] === 'views.flagged') - Number(a[0] === 'views.flagged') || b[1] - a[1]).map(([k, n]) => (
            <button key={k} type="button" aria-pressed={active === k} onClick={() => onCause(active === k ? '' : k)}>
              {t(k)} <b>{n}</b>
            </button>
          ))}
        </div>
      )
    }
    const list = viewList(photos, result, { view, sort, cause })
    body = (
      <>
        {summary}
        {list.length
          ? <div className="grid">{list.map((p, i) => card(p, list, i))}</div>
          : <div className="empty">{photos.length && !ok.length ? t('views.analysing') : t('views.empty')}</div>}
      </>
    )
  }

  return (
    <div>
      <div className="tabs" role="tablist" id="views">
        {VIEWS.map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => onView(v)}>
            {t(`views.${v}`)} <span className="count" style={{ minWidth: digits + 'ch' }}>{counts[v]}</span>
          </button>
        ))}
      </div>
      {overrides.size > 0 && (
        <div className="manual" role="status">
          <span>{t('views.manual', { count: overrides.size })}</span>
          <button type="button" onClick={onClearOverrides}>{t('export.clear')}</button>
        </div>
      )}
      <div className="toolbar">
        <div className="sort" role="radiogroup" aria-label={t('views.sort')}>
          {(['time', 'score'] as const).map((s) => (
            <label key={s} className={sort === s ? 'on' : ''}>
              <input type="radio" name="sort" value={s} checked={sort === s} onChange={() => onSort(s)} />
              {t(s === 'time' ? 'views.byTime' : 'views.byScore')}
            </label>
          ))}
        </div>
        <button type="button" className="show" disabled={!result.selected.size} onClick={onShow}><IconFullscreen />{t('views.show')}</button>
      </div>
      {body}
    </div>
  )
}
