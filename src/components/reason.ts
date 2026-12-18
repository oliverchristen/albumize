import type { TFunction } from 'i18next'
import type { Reason } from '../selection/select'

export function reasonText(t: TFunction, r: Reason | undefined): string {
  if (!r || r.kind === 'chosen') return ''
  if (r.kind === 'flags') return r.flags.map((f) => t(`flag.${f}`)).join(', ')
  if (r.kind === 'bestOf') return t('reason.bestOf', { n: r.n })
  return t(`reason.${r.kind}`)
}
