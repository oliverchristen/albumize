import { plain } from './faqText.ts'

export interface Group { title: string; items: { id: string; q: string; a: string }[] }

/** The question in an address such as `#faq-offline`. The ids are the same in every language and must not change. */
export const questionHash = (id: string) => `#faq-${id}`
export const parseQuestion = (hash: string): string | undefined => /^#faq-([a-z-]+)$/.exec(hash)?.[1]

/** Lower case without accents, so "ahnlich" finds "ähnlich". */
export const fold = (s: string) => s.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

/** The groups with only the questions that contain every word of the query (in question or answer). */
export function filterFaq(groups: Group[], query: string): Group[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return groups
  return groups
    .map((g) => ({ ...g, items: g.items.filter((i) => { const text = fold(`${g.title} ${i.q} ${plain(i.a)}`); return words.every((w) => text.includes(w)) }) }))
    .filter((g) => g.items.length)
}
