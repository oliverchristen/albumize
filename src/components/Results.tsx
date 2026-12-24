import { useCallback, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import type { Photo } from '../analysis/types'
import type { Override, Result } from '../selection/select'
import type { SortOrder } from '../App'
import { IconCheck, IconFullscreen } from './Icons'
import { reasonKeys, reasonText } from './reason'
import { Cards } from './Cards'
import { gridLayout, groupLayout } from './cardLayout'
import { SearchBar } from './SearchBar'
import { Thumb } from './Thumb'
import { prepare } from './fullImages'
import { matching } from '../ml/searchMatch'
import { usePhotoSearch } from './usePhotoSearch'
import { similarGroups, viewBase, viewList } from './viewList'

export type View = 'selected' | 'groups' | 'rest' | 'all'
const VIEWS: View[] = ['selected', 'groups', 'rest', 'all']
const NONE: Photo[] = []

interface Props {
  photos: Photo[]
  result: Result
  overrides: Map<number, Override>
  view: View
  onView(v: View): void
  sort: SortOrder
  onSort(s: SortOrder): void
  onOpen(list: Photo[], index: number): void
  /** Puts a photo into the album or takes it out; `byKey` when done with the keyboard. */
  onToggle(p: Photo, byKey: boolean): void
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
  // Sorting thousands of photos takes time: only when the result changed, which it does whenever the photos did.
  // Not when only something else on the page did, such as a note that comes or goes.
  const okCount = result.ratings.size
  const search = usePhotoSearch()
  const vector = search.found?.vector
  /** Photos that fit the search, best first; undefined without a search. */
  const hits = useMemo(() => vector && matching(photos.filter((p) => result.ratings.has(p.id)), vector), [photos, result, vector])
  const searchable = !okCount || photos.some((p) => p.emb)
  // With a search: the groups with at least one hit, whole, the group of the best hit first.
  const groups = useMemo(() => {
    const all = similarGroups(result)
    if (!hits) return all
    const rank = new Map(hits.map((p, i) => [p.id, i]))
    const best = (g: Photo[]) => Math.min(...g.map((p) => rank.get(p.id) ?? Infinity))
    return all.map((g) => ({ g, at: best(g) })).filter((x) => x.at < Infinity).sort((a, b) => a.at - b.at).map((x) => x.g)
  }, [result, hits])
  // The tabs count the whole views, also during a search.
  const groupCount = useMemo(() => similarGroups(result).length, [result])
  const flat = useMemo(() => groups.flat(), [groups])
  const base = useMemo(() => (view === 'groups' ? NONE : viewBase(photos, result, view)), [photos, result, view])
  const list = useMemo(() => {
    if (view === 'groups') return flat
    const all = viewList(photos, result, { view, sort, cause })
    if (!hits) return all
    const inView = new Set(all)
    return hits.filter((p) => inView.has(p))
  }, [photos, result, view, sort, cause, flat, hits])
  /** How many photos each reason left out, largest first. */
  const causes = useMemo(() => {
    const counts = new Map<string, number>()
    if (view === 'rest') for (const p of base) for (const k of reasonKeys(result.ratings.get(p.id)?.reason)) counts.set(k, (counts.get(k) ?? 0) + 1)
    return [...counts].sort((a, b) => Number(b[0] === 'views.flagged') - Number(a[0] === 'views.flagged') || b[1] - a[1])
  }, [base, result, view])
  const keys = useMemo(() => (view === 'groups' ? groups.map((g) => g[0].id) : list.map((p) => p.id)), [view, groups, list])
  const layout = useCallback(
    (width: number, narrow: boolean) => (view === 'groups' ? groupLayout(groups.map((g) => g.length), width, narrow) : gridLayout(keys.length, width, narrow)),
    [view, groups, keys],
  )
  const find = useCallback((id: number) => (view === 'groups' ? groups.findIndex((g) => g.some((p) => p.id === id)) : keys.indexOf(id)), [view, groups, keys])
  const box = useRef<HTMLDivElement>(null)
  // A photo whose tick was just used can leave this view, and the focus with it: the photo now in its place takes over.
  const ticked = useRef<{ id: number; index: number; byKey: boolean } | null>(null)
  useLayoutEffect(() => {
    const last = ticked.current
    ticked.current = null
    if (!last || !box.current || document.activeElement !== document.body || box.current.querySelector(`[data-photo="${last.id}"]`)) return
    const next = box.current.querySelector<HTMLElement>(`[data-index="${Math.min(last.index, list.length - 1)}"] .tick`) ?? box.current.querySelector<HTMLElement>('[aria-selected="true"]')
    next?.focus({ preventScroll: !last.byKey })
  })
  // Every count gets room for as many digits as the number of photos, so the tabs do not move while they count.
  const digits = String(photos.length).length
  const counts: Record<View, number> = {
    selected: result.selected.size,
    groups: groupCount,
    rest: okCount - result.selected.size,
    all: okCount,
  }

  const card = (p: Photo, list: Photo[], i: number, style?: CSSProperties) => {
    const r = result.ratings.get(p.id)
    const inAlbum = result.selected.has(p.id)
    const o = overrides.get(p.id)
    const name = p.file?.name ?? p.name
    const score = Math.round((r?.total ?? 0) * 100)
    const pin = o && t(o === 'in' ? 'views.pinIn' : 'views.pinOut')
    const why = reasonText(t, r?.reason)
    return (
      <div key={p.id} data-key={p.id} data-photo={p.id} data-index={i} style={style} className={'photo' + (inAlbum ? ' in' : ' out')}>
        <button
          type="button" className="open" onClick={() => onOpen(list, i)} aria-label={[t('views.open', { name }), `${t('views.byScore')} ${score}`, pin, why].filter(Boolean).join(', ')}
          onPointerEnter={(e) => void prepare(p, e.pointerType === 'mouse' ? 80 : 0)} onFocus={() => void prepare(p)}
        >
          <Thumb photo={p} index={i} />
          <span className="score">{score}</span>
          {pin && <span className="pin">{pin}</span>}
          {why && <span className="meta">{why}</span>}
        </button>
        <button
          type="button" className="tick" aria-pressed={inAlbum}
          // The click of a key has no click count.
          onClick={(e) => { const byKey = e.detail === 0; ticked.current = { id: p.id, index: i, byKey }; onToggle(p, byKey) }}
          // The pressed state tells whether the photo is in the album, so the label stays the same.
          aria-label={`${t('viewer.inAlbum')}: ${name}`} title={inAlbum ? t('viewer.remove') : t('viewer.add')}
        >
          <IconCheck />
        </button>
      </div>
    )
  }

  // A new search starts at the top of a new list.
  const searched = search.found?.text ?? ''
  let body
  if (view === 'groups') {
    const starts: number[] = []
    groups.reduce((n, g) => { starts.push(n); return n + g.length }, 0)
    body = groups.length
      ? <Cards key={`groups ${searched}`} keys={keys} layout={layout} find={find} item={(gi, style) => {
        const g = groups[gi]
        return (
          <section key={g[0].id} data-key={g[0].id} className="group" style={style}>
            <h3>{t('views.groupTitle', { count: g.length })}</h3>
            <div className="grid small">{g.map((p, i) => card(p, flat, starts[gi] + i))}</div>
          </section>
        )
      }} />
      : <div className="empty">{t(hits ? 'search.none' : 'views.noGroups')}</div>
  } else {
    let summary = null
    if (view === 'rest' && base.length) {
      // A tap on a reason shows only those photos.
      const active = causes.some(([k]) => k === cause) ? cause : ''
      summary = (
        <div className="causes" role="group" aria-label={t('views.causes')}>
          <button type="button" aria-pressed={!active} onClick={() => onCause('')}>{t('views.allCauses')} <b>{base.length}</b></button>
          {causes.map(([k, n]) => (
            <button key={k} type="button" aria-pressed={active === k} onClick={() => onCause(active === k ? '' : k)}>
              {t(k)} <b>{n}</b>
            </button>
          ))}
        </div>
      )
    }
    body = (
      <>
        {summary}
        {list.length
          ? <Cards key={`${view} ${sort} ${cause} ${searched}`} keys={keys} layout={layout} find={find} item={(i, style) => card(list[i], list, i, style)} />
          : <div className="empty">{photos.length && !okCount ? t('views.analysing') : t(hits ? 'search.none' : 'views.empty')}</div>}
      </>
    )
  }

  return (
    <div ref={box}>
      <div className="tabs" role="tablist" id="views">
        {VIEWS.map((v) => (
          <button key={v} type="button" role="tab" className={v} aria-selected={view === v} onClick={() => onView(v)}>
            {t(`views.${v}`)} <span className="count" style={{ minWidth: digits + 'ch' }}>{counts[v]}</span>
          </button>
        ))}
      </div>
      {overrides.size > 0 && (
        <div className="manual" role="status">
          <span>{t('views.manual', { count: overrides.size })}</span>
          <button type="button" onClick={() => {
            // This line goes away now.
            box.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true })
            onClearOverrides()
          }}>{t('export.clear')}</button>
        </div>
      )}
      <SearchBar search={search} hits={view === 'groups' ? groups.length : list.length} groups={view === 'groups'} possible={searchable} />
      <div className="toolbar">
        <div className="sort" role="radiogroup" aria-label={t('views.sort')} aria-disabled={!!hits}>
          {(['time', 'score'] as const).map((s) => (
            <label key={s} className={sort === s && !hits ? 'on' : ''}>
              <input type="radio" name="sort" value={s} checked={sort === s && !hits} disabled={!!hits} onChange={() => onSort(s)} />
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
