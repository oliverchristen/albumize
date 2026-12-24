// Which photos fit a search text. The numbers are measured, see "Search by text" in docs/models.md.
import { cosine } from '../analysis/metrics'
import type { Photo } from '../analysis/types'
import type { Lang } from '../languages'
import { photoMean } from './content'
import { normalise } from './normalise'

/** A lone word can mean something else in another language (French "chat"); the sentence tells the language. */
const SENTENCE: Record<Lang, (q: string) => string> = {
  de: (q) => `ein Foto von ${q}`,
  en: (q) => `a photo of ${q}`,
  fr: (q) => `une photo de ${q}`,
  it: (q) => `una foto di ${q}`,
  es: (q) => `una foto de ${q}`,
}
/** Photos from this score on are hits. Lower finds more of them, but more wrong ones too. */
export const MATCH = 0.05

/** The texts to encode for a query. The model hardly knows the Swiss spelling "Fussball", so German "ss" also goes in as "ß". It takes a lone "Essen" for the city. */
export function searchTexts(query: string, lang: Lang): string[] {
  const q = query.trim()
  const text = SENTENCE[lang](lang === 'de' && /^essen\W*$/i.test(q) ? 'Food' : q)
  return lang === 'de' && text.includes('ss') ? [text, text.replaceAll('ss', 'ß')] : [text]
}

/**
 * One vector for the texts of a query. The product with a photo's vector is its score: how much better the query fits
 * than the average text about a photo. Without that comparison, some photos fit every query.
 */
export function searchVector(texts: Float32Array[]): Float32Array {
  const mean = normalise(texts[0].map((_, i) => texts.reduce((sum, v) => sum + v[i], 0)))
  const common = photoMean()
  return mean.map((x, i) => x - common[i])
}

/** The photos that fit, best first. */
export function matching(photos: Photo[], vector: Float32Array): Photo[] {
  return photos
    .flatMap((p) => { const score = p.emb ? cosine(vector, p.emb) : 0; return score >= MATCH ? [{ p, score }] : [] })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p)
}
