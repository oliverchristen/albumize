import type { TFunction } from 'i18next'
import type { Reason } from '../selection/select'

export function reasonText(t: TFunction, r: Reason | undefined): string {
  if (!r || r.kind === 'chosen') return ''
  if (r.kind === 'flags') return r.flags.map((f) => t(`flag.${f}`)).join(', ')
  if (r.kind === 'bestOf') return t('reason.bestOf', { n: r.n })
  if (r.kind === 'weak') return r.parts.map((k) => t(`weak.${k}`)).join(', ')
  return t(`reason.${r.kind}`)
}

/** Keys of the reasons a photo was left out, one per cause: a photo with two weak points counts under both. */
export function reasonKeys(r: Reason | undefined): string[] {
  if (!r) return []
  // `views.flagged` gathers every photo with a flaw, as the "Rejected" tile counts them.
  if (r.kind === 'flags') return ['views.flagged', ...r.flags.map((f) => `flag.${f}`)]
  if (r.kind === 'weak') return r.parts.map((k) => `weak.${k}`)
  return [`reason.${r.kind}`]
}
