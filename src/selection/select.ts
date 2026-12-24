import { colorDistance, cosine, hamming } from '../analysis/metrics'
import { hasResult, type Photo } from '../analysis/types'
import { nextTask } from '../nextTask'
import { contentKind } from '../ml/content'

export interface Settings {
  /** Number of photos in the album. */
  target: number
  /** 0..100: weight of attractiveness against quality. */
  weight: number
  /** 1..5: how loosely similar photos are grouped (1 only near-identical, 5 also similar). */
  similarity: number
  /** 0..4: how strictly blurred photos are sorted out (0 off). */
  blur: number
  /** Sort out photos where someone has both eyes closed. */
  eyes: boolean
  /** Sort out documents and screenshots (receipts, notes, whiteboards …). */
  docs: boolean
  /** Spread the album over the whole event in time. */
  spread: boolean
}

export const DEFAULT_SETTINGS: Settings = { target: 60, weight: 50, similarity: 3, blur: 2, eyes: true, docs: true, spread: true }

/**
 * A choice by hand. A photo added is `extra`: it comes on top of the album size, so the album grows and every other
 * photo stays. `in` comes only from choices saved by older versions: it counts towards the size, so the photo takes the
 * place of another one.
 */
export type Override = 'in' | 'out' | 'extra'

export type Flag = 'blurred' | 'dark' | 'bright' | 'overexposed' | 'lowRes' | 'eyesClosed' | 'document' | 'screenshot'

export type Reason =
  | { kind: 'manualIn' }
  | { kind: 'manualOut' }
  | { kind: 'bestOf'; n: number }
  | { kind: 'chosen' }
  | { kind: 'flags'; flags: Flag[] }
  | { kind: 'similarChosen' }
  /** Scored just below the last chosen photo. */
  | { kind: 'close' }
  /** Clearly below the chosen photos; `parts` names its weakest points. */
  | { kind: 'weak'; parts: string[] }
  /** Clearly below the chosen photos, without one weak point that stands out. */
  | { kind: 'lower' }

export interface Rating {
  total: number
  quality: number
  attractiveness: number
  flags: Flag[]
  /** Parts of the rating, each 0..1, for display. Keys are translation keys. */
  parts: Record<string, number>
  reason: Reason
}

export interface Result {
  selected: Set<number>
  /** Photos in the album on top of the size in the settings (see `Override`). */
  extras: number
  /** Groups of similar photos, each sorted best first. Single photos form a group of one. */
  groups: Photo[][]
  ratings: Map<number, Rating>
  /** Fewest photos the album can hold: those the user added. */
  min: number
  /** Most photos the album can hold: those the user added and the best of every other group that is not sorted out. */
  max: number
}

const clamp = (x: number) => Math.max(0, Math.min(1, x))

/**
 * The list in the order of a number per photo, lowest first; equal ones keep their order. The numbers are worked out
 * once and not in every comparison, which is several times faster with thousands of photos.
 */
function sortedBy(list: Photo[], value: (p: Photo) => number): Photo[] {
  const v = Float64Array.from(list, value)
  return Array.from(list.keys()).sort((a, b) => v[a] - v[b]).map((i) => list[i])
}

/** Percentile rank (0..1) of each photo for one measure within the collection. */
function ranks(list: Photo[], value: (p: Photo) => number): Map<number, number> {
  const v = Float64Array.from(list, value)
  // Typed arrays sort numbers without a comparison function: the fastest way for thousands of photos.
  const sorted = v.slice().sort()
  const n = sorted.length
  const rank = new Map<number, number>()
  // Equal values share the mean of their ranks, so that ties do not depend on the order of the photos.
  for (let i = 0; i < n;) {
    let j = i
    while (j + 1 < n && sorted[j + 1] === sorted[i]) j++
    rank.set(sorted[i], n > 1 ? (i + j) / 2 / (n - 1) : 0.5)
    i = j + 1
  }
  return new Map(list.map((p, i) => [p.id, rank.get(v[i])!]))
}

/** CLIP cosine similarity above which two photos count as similar, per similarity level. */
const COS = [1, 0.965, 0.945, 0.925, 0.905, 0.88]
/** dHash distance (of 64) below which two photos count as similar when there are no embeddings. */
const HASH = [0, 4, 7, 10, 13, 17]
/** Seconds within which a looser rule groups a burst of shots. */
const BURST = [0, 5, 10, 20, 40, 90]

/** Photos taken further apart than this are never grouped: two hours apart, a scene is a new moment for the album. */
const MAX_APART = 2 * 3600 * 1000
/**
 * DINOv2 cosine similarity per level (precise mode). Measured on 49 photos: different photos stayed below 0.63, series
 * and burst-like shots mostly above 0.65 (docs/models.md).
 */
const DINO = [1, 0.85, 0.75, 0.66, 0.6, 0.54]

/** Lowest similarity any level can use; only pairs above it are remembered. */
const MIN_COS = COS[5] - 0.05
const MIN_DINO = DINO[5] - 0.05

/** Both photos have DINOv2 features: compare those, else CLIP. */
const byDino = (a: Photo, b: Photo) => !!(a.dino && b.dino)
const vec = (p: Photo, dino: boolean) => (dino ? p.dino : p.emb)

const apart = (a: Photo, b: Photo) => a.hasExifTime && b.hasExifTime && Math.abs(a.time - b.time) > MAX_APART

/**
 * CLIP similarities of nearby pairs, worked out once per photo: with thousands of photos, comparing every pair
 * again each time the rating updates would stall a phone.
 */
const neighbours = new WeakMap<Photo, Map<Photo, number>>()

/**
 * Compares the photos not compared yet with the others, one photo per step. Photos with a capture time only meet those
 * taken within `MAX_APART`: comparing 25,000 photos with one another took over five seconds.
 */
function* compareNew(photos: Photo[]): Generator<void> {
  const all = photos.filter((p) => p.emb)
  if (all.every((p) => neighbours.has(p))) return
  const timed = sortedBy(all.filter((p) => p.hasExifTime), (p) => p.time)
  const list = [...timed, ...all.filter((p) => !p.hasExifTime)]
  const times = Float64Array.from(timed, (p) => p.time)
  // The pairs of each photo in `list`, missing until it had its turn. Kept here too: looking them up is slow.
  const pairs = list.map((p) => neighbours.get(p))
  let first = 0
  for (let i = 0; i < list.length; i++) {
    const a = list[i], dated = i < timed.length
    // The first photo taken at most MAX_APART before this one.
    if (dated) while (times[first] < times[i] - MAX_APART) first++
    if (pairs[i]) continue
    const mine = new Map<Photo, number>()
    // Only with photos that had their turn: so each pair is compared once.
    const link = (k: number) => {
      const theirs = pairs[k]
      if (!theirs) return
      const b = list[k], d = byDino(a, b)
      const c = cosine(vec(a, d)!, vec(b, d)!)
      if (c >= (d ? MIN_DINO : MIN_COS)) { mine.set(b, c); theirs.set(a, c) }
    }
    for (let k = dated ? first : 0; k < timed.length && (!dated || times[k] <= times[i] + MAX_APART); k++) link(k)
    for (let k = timed.length; k < list.length; k++) link(k)
    neighbours.set(a, mine)
    pairs[i] = mine
    yield
  }
}

export function similar(a: Photo, b: Photo, level: number): boolean {
  if (apart(a, b)) return false
  const close = a.hasExifTime && b.hasExifTime && Math.abs(a.time - b.time) <= BURST[level] * 1000
  if (a.emb && b.emb) {
    const d = byDino(a, b)
    const limit = (d ? DINO : COS)[level]
    const c = neighbours.get(a)?.get(b) ?? (neighbours.has(a) && neighbours.has(b) ? -1 : cosine(vec(a, d)!, vec(b, d)!))
    return c >= limit || (close && c >= limit - 0.05)
  }
  const ma = a.metrics!, mb = b.metrics!
  const hd = hashDistance(ma.hash, mb.hash)
  // The colour grid only for hashes close enough: most pairs fail on the hash, and this runs for many pairs.
  if (hd <= HASH[level] && colorDistance(ma.col, mb.col) < 40) return true
  return close && hd <= HASH[level] + 10 && colorDistance(ma.col, mb.col) < 30
}

/** dHash as two 32-bit words, made once per photo: comparing them is far faster than comparing 64 values. */
const packed = new WeakMap<number[], Uint32Array>()
function pack(hash: number[]): Uint32Array {
  let w = packed.get(hash)
  if (!w) {
    w = new Uint32Array(Math.ceil(hash.length / 32))
    hash.forEach((bit, i) => { if (bit) w![i >> 5] |= 1 << (i & 31) })
    packed.set(hash, w)
  }
  return w
}
const bits = (x: number) => {
  x -= (x >>> 1) & 0x55555555
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
  return (Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24)
}
/** Number of different bits of two dHashes; the same as `hamming`. */
export function hashDistance(a: number[], b: number[]): number {
  if (a.length !== b.length) return hamming(a, b)
  const x = pack(a), y = pack(b)
  let d = 0
  for (let i = 0; i < x.length; i++) d += bits(x[i] ^ y[i])
  return d
}

/** Sharpness on a fixed log scale (measured on the 1024 px copy): sharp enough counts fully, more detail adds nothing. */
export function sharpness(v: number): number {
  return clamp(Math.log(Math.max(v, 1) / 25) / Math.log(400 / 25))
}

/** The slow parts below pause after each photo (`yield`), so they can run in small steps: see `rateInSteps`. */
type Steps<T> = Generator<void, T>
/** All steps at once. */
function atOnce<T>(steps: Steps<T>): T {
  for (;;) { const r = steps.next(); if (r.done) return r.value }
}

function* rate(photos: Photo[], s: RateSettings): Steps<Map<number, Omit<Rating, 'reason'>>> {
  const ok = photos.filter((p) => hasResult(p) && p.metrics)
  const rContrast = ranks(ok, (p) => p.metrics!.std)
  const rColor = ranks(ok, (p) => p.metrics!.colorful)
  const withAes = ok.filter((p) => p.aes !== undefined)
  const rAes = ranks(withAes, (p) => p.aes!)
  const sharpSorted = Float64Array.from(ok, (p) => p.metrics!.sharp).sort()
  const median = sharpSorted[sharpSorted.length >> 1] || 1
  // Blurred means far less sharp than the typical photo of this collection (the camera and its settings set the scale),
  // but never more than a fixed limit: a portrait has less fine detail than a landscape and is still sharp.
  const blurLimit = Math.min([0, 0.08, 0.15, 0.25, 0.35][s.blur] * median, [0, 40, 80, 150, 250][s.blur])
  const out = new Map<number, Omit<Rating, 'reason'>>()
  for (const p of ok) {
    const m = p.metrics!
    const sharp = sharpness(m.sharp), contrast = rContrast.get(p.id)!, color = rColor.get(p.id)!
    const exposure = clamp(1 - clamp(Math.abs(m.mean - 0.48) / 0.4) * 0.7 - clamp(m.hi * 6) * 0.5 - clamp((m.lo - 0.02) * 5) * 0.3)
    const mp = (p.width * p.height) / 1e6
    const resolution = clamp(mp / 4)
    const f = p.faces
    // Unflattering expressions only lower the score; unlike closed eyes they never sort a photo out.
    const eyesOpen = f && f.faces ? clamp(1 - (f.closed + 0.5 * (f.half ?? 0)) / f.faces) : 1
    const expression = f && f.faces ? clamp(1 - 0.5 * ((f.talking ?? 0) + (f.away ?? 0)) / f.faces) : 1
    const quality = clamp(0.46 * sharp + 0.2 * exposure + 0.12 * contrast + 0.04 * resolution + 0.1 * eyesOpen + 0.08 * expression)
    const smile = f && f.faces ? f.smile : 0.5
    let attractiveness: number
    const parts: Record<string, number> = { sharpness: sharp, exposure, contrast, resolution }
    if (f && f.faces) { parts.eyesOpen = eyesOpen; parts.expression = expression }
    if (p.aes !== undefined) {
      const aes = rAes.get(p.id)!
      attractiveness = clamp(0.6 * aes + 0.15 * color + 0.1 * m.comp + 0.15 * smile)
      parts.aesthetics = aes
    } else {
      const satOk = 1 - clamp(Math.abs(m.sat - 0.35) / 0.5)
      attractiveness = clamp(0.4 * color + 0.25 * m.comp + 0.2 * satOk + 0.15 * smile)
    }
    parts.colourfulness = color
    parts.composition = m.comp
    if (f && f.faces) parts.smile = f.smile
    const flags: Flag[] = []
    // Skin is smooth and shows little detail even when sharp, so a photo with faces gets more room.
    if (m.sharp < (f && f.faces ? 0.5 : 1) * blurLimit) flags.push('blurred')
    if (m.mean < 0.12) flags.push('dark')
    else if (m.mean > 0.88) flags.push('bright')
    if (m.hi > 0.25) flags.push('overexposed')
    if (mp < 0.8) flags.push('lowRes')
    if (s.eyes && f && f.closed > 0) flags.push('eyesClosed')
    const kind = s.docs ? contentKind(p) : null
    if (kind) flags.push(kind)
    const w = s.weight / 100
    out.set(p.id, { total: (1 - w) * quality + w * attractiveness, quality, attractiveness, flags, parts })
    yield
  }
  return out
}

/**
 * Groups similar photos around a leader: photos are taken best first, and each joins the first group whose leader
 * (its best photo) it resembles, else it starts a new group. Unlike linking any two similar photos, this never chains
 * a whole event into one group through a series of small steps.
 */
export const group = (photos: Photo[], level: number, score: (p: Photo) => number): Photo[][] => atOnce(groupSteps(photos, level, score))

function* groupSteps(photos: Photo[], level: number, score: (p: Photo) => number): Steps<Photo[][]> {
  yield* compareNew(photos)
  const groups: Photo[][] = []
  // Groups by the time of their leader, in stretches of MAX_APART: a photo with a capture time can only resemble the
  // leaders of its own and the two next stretches (or leaders without a time). Without this, thousands of photos
  // compare with thousands of leaders each time the rating updates. Each list holds group numbers in rising order.
  const stretch = (p: Photo) => Math.floor(p.time / MAX_APART)
  const timed = new Map<number, number[]>()
  const untimed: number[] = []
  const firstMatch = (list: number[] | undefined, p: Photo) => {
    if (list) for (const i of list) if (similar(groups[i][0], p, level)) return i
    return Infinity
  }
  for (const p of sortedBy(photos, (x) => -score(x))) {
    yield
    let found = -1
    if (p.hasExifTime) {
      const k = stretch(p)
      const i = Math.min(firstMatch(timed.get(k - 1), p), firstMatch(timed.get(k), p), firstMatch(timed.get(k + 1), p), firstMatch(untimed, p))
      if (i !== Infinity) found = i
    } else {
      found = groups.findIndex((x) => similar(x[0], p, level))
    }
    if (found >= 0) { groups[found].push(p); continue }
    const n = groups.push([p]) - 1
    if (p.hasExifTime) {
      const list = timed.get(stretch(p))
      if (list) list.push(n)
      else timed.set(stretch(p), [n])
    } else untimed.push(n)
  }
  return groups
}

/**
 * Picks the album: at most one photo per group of similar photos, none with a flag, best rating first.
 * With `spread`, the time line is cut into stretches with the same number of photos and each stretch gets
 * its share of the album first, so a long event is not represented only by its best-lit hour.
 */
/** Score gap to the last chosen photo that still counts as a close miss. */
const CLOSE = 0.08
/** Part scores (0..1, mostly ranks within the collection) below this count as a weak point. A missing smile does not: many good photos have none. */
const WEAK = 0.3

/** What the choice of the album starts from. It depends neither on the album size nor on the photos chosen by hand. */
export interface Rated {
  ok: Photo[]
  base: Map<number, Omit<Rating, 'reason'>>
  groups: Photo[][]
  groupOf: Map<number, Photo[]>
  /** The photos without a flaw, best first. */
  best: Photo[]
  byTime: Photo[]
}

/** The settings `rateAndGroup` uses: with the others changed, its result stays good. */
export type RateSettings = Pick<Settings, 'weight' | 'similarity' | 'blur' | 'eyes' | 'docs'>

/** Rates and groups the photos: the slow part of `select`, needed again only when the photos or these settings change. */
export const rateAndGroup = (photos: Photo[], s: RateSettings): Rated => atOnce(ratedSteps(photos, s))

/** The same in small steps, with room for the page between them. Undefined when `go` returns false: no longer wanted. */
export async function rateInSteps(photos: Photo[], s: RateSettings, go: () => boolean): Promise<Rated | undefined> {
  const steps = ratedSteps(photos, s)
  for (;;) {
    const until = performance.now() + STEP_MS
    do { const r = steps.next(); if (r.done) return r.value } while (performance.now() < until)
    await nextTask()
    if (!go()) return undefined
  }
}

/** Longest time in one go (ms): half a frame, so the page stays smooth. */
const STEP_MS = 8

function* ratedSteps(photos: Photo[], s: RateSettings): Steps<Rated> {
  const ok = photos.filter((p) => hasResult(p) && p.metrics)
  const base = yield* rate(ok, s)
  const total = (p: Photo) => base.get(p.id)!.total
  const groups = yield* groupSteps(ok, s.similarity, total)
  const groupOf = new Map<number, Photo[]>()
  for (const g of groups) for (const p of g) groupOf.set(p.id, g)
  yield
  const best = sortedBy(ok.filter((p) => base.get(p.id)!.flags.length === 0), (p) => -total(p))
  yield
  return { ok, base, groups, groupOf, best, byTime: sortedBy(ok, (p) => p.time) }
}

export const select = (photos: Photo[], s: Settings, overrides: Map<number, Override>): Result => choose(rateAndGroup(photos, s), s, overrides)

export function choose({ ok, base, groups, groupOf, best, byTime }: Rated, s: Pick<Settings, 'target' | 'spread'>, overrides: Map<number, Override>): Result {
  const total = (p: Photo) => base.get(p.id)!.total

  const extras = ok.filter((p) => overrides.get(p.id) === 'extra')
  // An album of nothing but extra photos is possible, an empty one is not.
  const target = Math.max(extras.length ? 0 : 1, Math.floor(s.target))
  const selected = new Set<number>()
  const usedGroups = new Set<Photo[]>()
  for (const p of ok) if (overrides.get(p.id) === 'in') { selected.add(p.id); usedGroups.add(groupOf.get(p.id)!) }

  // Extra photos take part as if nobody had chosen them, so the choice of the others stays the same.
  const isExtra = (p: Photo) => overrides.get(p.id) === 'extra'
  const candidates = best.filter((p) => !overrides.has(p.id) || isExtra(p))
  const min = selected.size + extras.length
  /** The best candidate of each group that is still free. */
  const firsts = new Map<Photo[], Photo>()
  for (const p of candidates) { const g = groupOf.get(p.id)!; if (!usedGroups.has(g) && !firsts.has(g)) firsts.set(g, p) }
  const free = [...firsts.values()].filter((p) => !isExtra(p)).length
  const take = (p: Photo) => {
    const g = groupOf.get(p.id)!
    if (usedGroups.has(g) || selected.has(p.id)) return false
    usedGroups.add(g)
    // Its group has its photo, but it does not use up a place.
    if (isExtra(p)) return false
    selected.add(p.id)
    return true
  }

  if (s.spread && ok.length > 1 && target > 1) {
    const k = Math.min(12, target)
    const segOf = new Map<number, number>()
    byTime.forEach((p, i) => segOf.set(p.id, Math.min(k - 1, Math.floor((i * k) / byTime.length))))
    const free = Math.max(0, target - selected.size)
    const quota = new Array<number>(k).fill(Math.floor(free / k))
    for (const id of selected) { const sg = segOf.get(id)!; quota[sg] = Math.max(0, quota[sg] - 1) }
    for (const p of candidates) {
      if (selected.size >= target) break
      const sg = segOf.get(p.id)!
      if (quota[sg] > 0 && take(p)) quota[sg]--
    }
  }
  for (const p of candidates) {
    if (selected.size >= target) break
    take(p)
  }

  for (const p of extras) selected.add(p.id)

  // Score of the weakest photo the selection chose itself: photos just below it were close.
  let cutoff = Infinity
  for (const id of selected) if (!overrides.has(id)) cutoff = Math.min(cutoff, base.get(id)!.total)
  // Close misses: the best few photos left out (a quarter of the album size), and only if their score is near.
  const close = new Set(candidates
    .filter((p) => !selected.has(p.id) && !groupOf.get(p.id)!.some((x) => selected.has(x.id)) && cutoff - total(p) <= CLOSE)
    .slice(0, Math.max(3, Math.ceil(target / 4))).map((p) => p.id))
  const ratings = new Map<number, Rating>()
  for (const p of ok) {
    const r = base.get(p.id)!
    const g = groupOf.get(p.id)!
    let reason: Reason
    const o = overrides.get(p.id)
    if (o === 'in' || o === 'extra') reason = { kind: 'manualIn' }
    else if (o === 'out') reason = { kind: 'manualOut' }
    else if (selected.has(p.id)) reason = g.length > 1 ? { kind: 'bestOf', n: g.length } : { kind: 'chosen' }
    else if (r.flags.length) reason = { kind: 'flags', flags: r.flags }
    else if (g.some((x) => selected.has(x.id))) reason = { kind: 'similarChosen' }
    else if (close.has(p.id)) reason = { kind: 'close' }
    else {
      const weak = Object.entries(r.parts).filter(([k, v]) => v < WEAK && k !== 'smile').sort((a, b) => a[1] - b[1]).slice(0, 2).map(([k]) => k)
      reason = weak.length ? { kind: 'weak', parts: weak } : { kind: 'lower' }
    }
    ratings.set(p.id, { ...r, reason })
  }
  // With `spread`, a group can have given its second best photo before its best one was added on top.
  const max = Math.max(min + free, selected.size)
  return { selected, extras: extras.length, groups, ratings, min, max }
}
