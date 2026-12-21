// Works out the CLIP text vectors for src/ml/content.json, with the same CLIP model and commit as the app.
// Run: node scripts/content-prompts.mjs (needs access to huggingface.co). The app itself never loads the text model.
import { writeFileSync } from 'node:fs'
import { AutoTokenizer, CLIPTextModelWithProjection } from '@huggingface/transformers'

const MODEL = 'Xenova/clip-vit-base-patch32'
const REVISION = '6b7c523703ae26e39be4b03774966f8571c7f523'

/** Not for an album: documents and things photographed only to keep information. */
const DOCUMENT = [
  'a photo of a receipt',
  'a photo of an invoice',
  'a photo of a printed document',
  'a scanned page of text',
  'a photo of a form filled in by hand',
  'a photo of handwritten notes',
  'a photo of a whiteboard with writing',
  'a photo of a presentation slide',
  'a photo of a ticket',
  'a photo of a business card',
  'a photo of an ID card',
  'a photo of a QR code',
  'a photo of a barcode',
  'a photo of a label with text',
  'a photo of a chart or diagram',
  'a photo of a computer screen',
]
/** Not for an album: screen captures. */
const SCREENSHOT = [
  'a screenshot of a phone',
  'a screenshot of a chat',
  'a screenshot of a website',
  'a screenshot of an app',
  'a screenshot of a computer desktop',
]
/** Album photos, so that the comparison has something to weigh against. */
const PHOTO = [
  'a photo of people',
  'a portrait of a person',
  'a selfie',
  'a group photo of friends',
  'a photo of a child',
  'a photo of a family',
  'a photo of a pet',
  'a photo of an animal',
  'a landscape photo',
  'a photo of mountains',
  'a photo of the sea and a beach',
  'a photo of a sunset',
  'a photo of a city street',
  'a photo of a building',
  'a photo of a room',
  'a photo of food',
  'a photo of a party',
  'a photo of a wedding',
  'a photo of flowers',
  'a photo of a car',
  'a photo of a painting in a museum',
  'a photo of a sign on a trip',
  'a photo of a restaurant menu',
  'a photo of a sports game',
  'a photo of a concert',
]

const tokenizer = await AutoTokenizer.from_pretrained(MODEL, { revision: REVISION })
const model = await CLIPTextModelWithProjection.from_pretrained(MODEL, { revision: REVISION, dtype: 'fp32' })
const all = [...DOCUMENT, ...SCREENSHOT, ...PHOTO]
const { text_embeds: e } = await model(tokenizer(all, { padding: true, truncation: true }))
const [n, dim] = e.dims
const data = e.data
/** Each vector at length 1, stored as signed bytes with one scale, in Base64: about 0.7 KB per prompt. */
const encode = (i) => {
  const v = Array.from(data.subarray(i * dim, (i + 1) * dim))
  const len = Math.hypot(...v)
  const max = Math.max(...v.map((x) => Math.abs(x / len)))
  const scale = max / 127
  const bytes = Int8Array.from(v, (x) => Math.round(x / len / scale))
  return { scale, q: Buffer.from(bytes.buffer).toString('base64') }
}
const kinds = [...DOCUMENT.map(() => 'document'), ...SCREENSHOT.map(() => 'screenshot'), ...PHOTO.map(() => 'photo')]
const prompts = all.map((text, i) => ({ text, kind: kinds[i], ...encode(i) }))
if (prompts.length !== n) throw new Error('count')
writeFileSync(new URL('../src/ml/content.json', import.meta.url), JSON.stringify({ source: `${MODEL}@${REVISION}, text_embeds`, prompts }, null, 1) + '\n')
console.log(`${n} prompts, ${dim} values each`)
