// Tests the document and screenshot detection (src/ml/content.ts) on Wikimedia Commons images: share of each
// category above each limit. Run: node scripts/content-eval.mjs (needs huggingface.co and wikimedia.org).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { AutoProcessor, CLIPVisionModelWithProjection, RawImage } from '@huggingface/transformers'

const MODEL = 'Xenova/clip-vit-base-patch32'
const REVISION = '6b7c523703ae26e39be4b03774966f8571c7f523'
const UA = 'albumize-eval/1.0 (https://github.com/oliverchristen/albumize)'
const PER = 40

/** Commons categories: true = not for an album, false = album photo, null = borderline (a sign, a menu …). */
const CATEGORIES = {
  Receipts: true, Invoices: true, Business_cards: true, Whiteboards: true, Handwriting: true, 'QR_codes': true,
  Tickets: true, Forms: true, Screenshots: true, 'Android_screenshots': true, 'IOS_screenshots': true,
  Letters: true, Diagrams: true,
  'Quality_images_of_people': false, 'Portrait_photographs': false, 'Group_photographs': false, Selfies: false,
  'Quality_images_of_animals': false, 'Quality_images_of_food_and_drink': false, Beaches: false, Weddings: false,
  'Quality_images_of_landscapes': false, 'Children_playing': false, 'Birthday_parties': false, Concerts: false,
  'Street_photography': false, 'Living_rooms': false,
  Menus: null, 'Information_signs': null, 'Museum_labels': null, 'Road_signs': null, 'Book_covers': null,
  Posters: null, Graffiti: null, Paintings: null,
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function list(cat) {
  const q = new URLSearchParams({
    action: 'query', generator: 'categorymembers', gcmtitle: `Category:${cat}`, gcmtype: 'file', gcmlimit: '100',
    prop: 'imageinfo', iiprop: 'url|mime', iiurlwidth: '512', format: 'json',
  })
  for (let i = 0; i < 4; i++) {
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${q}`, { headers: { 'User-Agent': UA } })
    if (res.ok) {
      const pages = Object.values((await res.json()).query?.pages ?? {})
      return pages
        .filter((p) => /image\/(jpeg|png)/.test(p.imageinfo?.[0]?.mime ?? ''))
        .slice(0, PER)
        .map((p) => ({ title: p.title, url: p.imageinfo[0].thumburl, png: p.imageinfo[0].mime === 'image/png' }))
    }
    await sleep(2000 * (i + 1))
  }
  return []
}

const data = JSON.parse(readFileSync(new URL('../src/ml/content.json', import.meta.url), 'utf8'))
const prompts = data.prompts.map((p) => ({ kind: p.kind, v: Float32Array.from(new Int8Array(Buffer.from(p.q, 'base64')), (x) => x * p.scale) }))
function score(emb) {
  const logits = prompts.map(({ v }) => 100 * v.reduce((s, x, i) => s + x * emb[i], 0))
  const max = Math.max(...logits)
  const exp = logits.map((l) => Math.exp(l - max))
  const sum = exp.reduce((a, b) => a + b, 0)
  const s = { document: 0, screenshot: 0, top: '' }
  prompts.forEach(({ kind }, i) => { if (kind !== 'photo') s[kind] += exp[i] / sum })
  s.top = data.prompts[logits.indexOf(max)].text
  return s
}

const processor = await AutoProcessor.from_pretrained(MODEL, { revision: REVISION })
const model = await CLIPVisionModelWithProjection.from_pretrained(MODEL, { revision: REVISION, dtype: 'q8' })
const LIMITS = [0.5, 0.7, 0.8, 0.9, 0.95]
const rows = []
const notes = []
const totals = { true: [], false: [], null: [] }
for (const [cat, bad] of Object.entries(CATEGORIES)) {
  const files = await list(cat)
  const scores = []
  for (const f of files) {
    try {
      const res = await fetch(f.url, { headers: { 'User-Agent': UA } })
      if (!res.ok) continue
      const img = await RawImage.fromBlob(await res.blob())
      const { image_embeds: e } = await model(await processor(img))
      const v = Array.from(e.data)
      const n = Math.hypot(...v)
      const s = score(v.map((x) => x / n))
      const both = s.document + s.screenshot
      scores.push(both)
      totals[bad].push(both)
      if ((bad === false && both >= 0.8) || (bad === true && both < 0.9) || bad === null) notes.push(`| ${cat} | ${f.title.replace(/\|/g, '/')} | ${both.toFixed(3)} | ${s.top} |`)
    } catch (e) { console.warn(cat, f.title, e.message) }
  }
  rows.push(`| ${cat} | ${bad === null ? 'borderline' : bad ? 'sort out' : 'album'} | ${scores.length} | ${LIMITS.map((l) => scores.length ? `${Math.round(100 * scores.filter((x) => x >= l).length / scores.length)} %` : '–').join(' | ')} |`)
  console.log(rows.at(-1))
  await sleep(500)
}
const head = `| Category | Expected | n | ${LIMITS.map((l) => `≥ ${l}`).join(' | ')} |\n|---|---|---|${LIMITS.map(() => '---').join('|')}|`
const sum = (k, label) => `| **all ${label}** | | ${totals[k].length} | ${LIMITS.map((l) => totals[k].length ? `${(100 * totals[k].filter((x) => x >= l).length / totals[k].length).toFixed(1)} %` : '–').join(' | ')} |`
mkdirSync(new URL('./out/', import.meta.url), { recursive: true })
writeFileSync(new URL('./out/content-eval.md', import.meta.url), [
  '# Share of images sorted out, per limit', '', head, ...rows, sum('true', 'sort out'), sum('false', 'album'), sum('null', 'borderline'),
  '', '## Album photos ≥ 0.8, documents < 0.9, all borderline', '', '| Category | File | Score | Closest prompt |', '|---|---|---|---|', ...notes, '',
].join('\n'))
