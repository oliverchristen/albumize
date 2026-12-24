// Photos that do not belong in an album: documents (receipts, notes, whiteboards …) and screenshots.
// CLIP compares the photo's embedding, which the app has already, with text vectors worked out once by
// scripts/content-prompts.mjs (src/ml/content.json): no extra model and nearly no extra time.
import type { Photo } from '../analysis/types'
import { cosine } from '../analysis/metrics'
import data from './content.json'

export type ContentKind = 'document' | 'screenshot'
type Kind = ContentKind | 'photo'

/** CLIP's own logit scale: turns cosine similarities into the probabilities CLIP was trained with. */
const LOGIT_SCALE = 100
/**
 * Share of the probability on document and screenshot prompts above which a photo is sorted out. High on purpose:
 * a photo wrongly sorted out costs more than a receipt left in the list (docs/models.md).
 */
export const LIMIT = 0.9
/** A PNG without camera data is sorted out as a screenshot from this share on (iPhone screenshots are IMG_….PNG). */
const PNG_LIMIT = 0.5

/** Names that screenshot tools give their files, in the languages of the app and on the common systems. */
const SCREENSHOT_NAME = /screen[ _-]?shot|bildschirmfoto|capture d.[ée]cran|schermata|captura de pantalla|(^|\/)scr_?\d/i

let prompts: { kind: Kind; v: Float32Array }[] | null = null
function load() {
  prompts ??= data.prompts.map((p) => {
    const bytes = Uint8Array.from(atob(p.q), (c) => c.charCodeAt(0))
    return { kind: p.kind as Kind, v: Float32Array.from(new Int8Array(bytes.buffer), (x) => x * p.scale) }
  })
  return prompts
}

/** Mean vector of the texts about album photos: what every photo has in common with any text about a photo. */
export function photoMean(): Float32Array {
  const photo = load().filter((p) => p.kind === 'photo')
  return Float32Array.from(photo[0].v, (_, i) => photo.reduce((sum, p) => sum + p.v[i], 0) / photo.length)
}

export interface ContentScore { document: number; screenshot: number }
const cache = new WeakMap<Float32Array, ContentScore>()

/** Probability (0..1) that the photo is a document or a screenshot, from its normalised CLIP embedding. */
export function contentScore(emb: Float32Array): ContentScore {
  let s = cache.get(emb)
  if (s) return s
  const list = load()
  const logits = list.map(({ v }) => LOGIT_SCALE * cosine(v, emb))
  const max = Math.max(...logits)
  const exp = logits.map((l) => Math.exp(l - max))
  const sum = exp.reduce((a, b) => a + b, 0)
  s = { document: 0, screenshot: 0 }
  list.forEach(({ kind }, i) => { if (kind !== 'photo') s![kind] += exp[i] / sum })
  cache.set(emb, s)
  return s
}

/** Why the photo is not for an album, or null. */
export function contentKind(p: Pick<Photo, 'name' | 'emb' | 'shot'>): ContentKind | null {
  if (SCREENSHOT_NAME.test(p.name)) return 'screenshot'
  if (!p.emb) return null
  const s = contentScore(p.emb)
  const both = s.document + s.screenshot
  if (/\.png$/i.test(p.name) && !p.shot?.make && both >= PNG_LIMIT) return 'screenshot'
  if (both < LIMIT) return null
  return s.screenshot > s.document ? 'screenshot' : 'document'
}
