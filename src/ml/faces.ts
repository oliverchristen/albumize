// MediaPipe Face Landmarker (Google, Apache-2.0): faces, closed eyes and smiles from the face blendshapes.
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

export function summarise(r: Blend): FaceInfo {
  const faces = (r.faceLandmarks ?? []).map((lm, i) => {
    let x0 = 1, x1 = 0
    for (const p of lm) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x) }
    const bs: Record<string, number> = {}
    for (const c of r.faceBlendshapes?.[i]?.categories ?? []) bs[c.categoryName] = c.score
    return {
      size: x1 - x0,
      closed: Math.min(bs.eyeBlinkLeft ?? 0, bs.eyeBlinkRight ?? 0) > CLOSED,
      smile: ((bs.mouthSmileLeft ?? 0) + (bs.mouthSmileRight ?? 0)) / 2,
    }
  }).filter((f) => f.size >= MIN_FACE)
  return {
    faces: faces.length,
    closed: faces.filter((f) => f.closed).length,
    smile: faces.length ? faces.reduce((a, f) => a + f.smile, 0) / faces.length : 0,
  }
}
