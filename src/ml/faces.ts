// MediaPipe Face Landmarker (Google, Apache-2.0): faces, closed eyes, smiles and unflattering expressions from the face
// blendshapes and landmarks.
// The engine and the model are served from this site, not from a CDN.
import type { FaceInfo } from '../analysis/types'

export interface Faces { run(bmp: ImageBitmap): FaceInfo }

interface Blend { faceLandmarks?: { x: number }[][]; faceBlendshapes?: { categories: { categoryName: string; score: number }[] }[] }

let faces: Promise<Faces> | null = null

/** Loads the face model once; a failed load may be tried again. */
export function loadFaces(): Promise<Faces> {
  faces ??= createFaces()
  faces.catch(() => { faces = null })
  return faces
}

async function createFaces(): Promise<Faces> {
  const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision')
  const base = new URL('./', document.baseURI).href
  // Versioned addresses: the service worker keeps these files, and an update must not get an old copy.
  const fileset = await FilesetResolver.forVisionTasks(`${base}mediapipe/${__MEDIAPIPE__.version}`)
  const create = (delegate: 'GPU' | 'CPU') => FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: `${base}models/face_landmarker.task?v=${__MEDIAPIPE__.faceModel}`, delegate },
    runningMode: 'IMAGE',
    numFaces: 12,
    outputFaceBlendshapes: true,
  })
  // Computers use the GPU when they can. Phones use the CPU: some phone GPUs stall on this model.
  const landmarker = matchMedia('(pointer: coarse)').matches
    ? await create('CPU')
    : await create('GPU').catch(() => create('CPU'))
  return { run: (bmp) => summarise(landmarker.detect(bmp) as Blend) }
}

/** Faces narrower than this share of the image width are people in the background and do not count. */
const MIN_FACE = 0.04
/** Blendshape score from which an eye counts as closed. */
const CLOSED = 0.5
/** Blendshape score from which both eyes count as half closed. */
const HALF = 0.35
/** Jaw opening from which a mouth without a smile counts as open mid-speech. */
const JAW_OPEN = 0.25
/** Smile up to which open eyes or an open mouth count as unflattering: a laugh narrows the eyes and opens the mouth. */
const NO_SMILE = 0.3
/** Sideways gaze (blendshapes) from which the eyes look away. */
const LOOK_AWAY = 0.6
/** Nose position between the face edges (0..1, 0.5 frontal) beyond which the head is turned away, about 50 degrees. */
const TURNED = 0.3
/** Landmarks of the MediaPipe face mesh: nose tip, and the left and right edge of the face. */
const NOSE = 1, EDGE_L = 234, EDGE_R = 454

/** True when the head is turned far to the side: the nose lies close to one edge of the face. */
function turned(lm: { x: number }[]): boolean {
  if (lm.length <= EDGE_R) return false
  const w = lm[EDGE_R].x - lm[EDGE_L].x
  if (!w) return false
  return Math.abs((lm[NOSE].x - lm[EDGE_L].x) / w - 0.5) > TURNED
}

export function summarise(r: Blend): FaceInfo {
  const faces = (r.faceLandmarks ?? []).map((lm, i) => {
    let x0 = 1, x1 = 0
    for (const p of lm) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x) }
    const bs: Record<string, number> = {}
    for (const c of r.faceBlendshapes?.[i]?.categories ?? []) bs[c.categoryName] = c.score
    const blink = Math.min(bs.eyeBlinkLeft ?? 0, bs.eyeBlinkRight ?? 0)
    const smile = ((bs.mouthSmileLeft ?? 0) + (bs.mouthSmileRight ?? 0)) / 2
    const closed = blink > CLOSED
    // Both eyes look the same way: out of the left eye and into the right one, or the other way round.
    const gaze = Math.max(((bs.eyeLookOutLeft ?? 0) + (bs.eyeLookInRight ?? 0)) / 2, ((bs.eyeLookInLeft ?? 0) + (bs.eyeLookOutRight ?? 0)) / 2)
    return {
      size: x1 - x0,
      closed,
      half: !closed && blink > HALF && smile < NO_SMILE,
      talking: (bs.jawOpen ?? 0) > JAW_OPEN && smile < NO_SMILE,
      away: gaze > LOOK_AWAY || turned(lm),
      smile,
    }
  }).filter((f) => f.size >= MIN_FACE)
  const count = (k: 'closed' | 'half' | 'talking' | 'away') => faces.filter((f) => f[k]).length
  return {
    faces: faces.length,
    closed: count('closed'),
    half: count('half'),
    talking: count('talking'),
    away: count('away'),
    smile: faces.length ? faces.reduce((a, f) => a + f.smile, 0) / faces.length : 0,
  }
}
