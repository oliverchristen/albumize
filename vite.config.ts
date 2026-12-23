import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { ENGINE_PATCH, patchEngineMemory } from './src/build/engineMemory.ts'
import { headersFile } from './src/build/headers.ts'
import { isTransformersWeb, patchInferenceQueue } from './src/build/inferenceQueue.ts'
import { serviceWorker } from './src/build/sw.ts'
import { versionId } from './src/build/version.ts'
import { POLICY_PATH, policyPage } from './src/build/privacy.ts'
import { PRINCIPLES_PATH, principlesPage } from './src/build/principles.ts'
import { headTags, llmsTxt, robotsTxt, sitemap, staticContent, structuredData, type Lang } from './src/build/seo.ts'
import { LANG_CODES, PAGE_PATH } from './src/languages.ts'

// Writes dist/_headers (security headers, read by Cloudflare Pages).
function securityHeaders(): Plugin {
  return {
    name: 'albumize-security-headers',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: headersFile() })
    },
  }
}

const mediapipeDir = fileURLToPath(new URL('./node_modules/@mediapipe/tasks-vision/wasm', import.meta.url))

/** MediaPipe's WebAssembly engine, served from our own origin instead of a CDN. */
const MEDIAPIPE_FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']
const MEDIAPIPE_VERSION: string = JSON.parse(readFileSync(new URL('./node_modules/@mediapipe/tasks-vision/package.json', import.meta.url), 'utf8')).version
/** The face model's address carries its SHA-256, so a new model never comes from an old cache. */
const FACE_MODEL_HASH = createHash('sha256').update(readFileSync(new URL('./public/models/face_landmarker.task', import.meta.url))).digest('hex').slice(0, 12)

/**
 * The engine's path carries its version (mediapipe/<version>/), as the ONNX engine's does: the service worker keeps
 * these files, and an old engine must never meet a new loader script after an update.
 */
function mediapipeAssets(): Plugin {
  const dir = `mediapipe/${MEDIAPIPE_VERSION}/`
  return {
    name: 'albumize-mediapipe-assets',
    config: () => ({ define: { __MEDIAPIPE__: JSON.stringify({ version: MEDIAPIPE_VERSION, faceModel: FACE_MODEL_HASH }) } }),
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0].replace(/^\//, '') ?? ''
        const name = path.slice(dir.length)
        if (!path.startsWith(dir) || !MEDIAPIPE_FILES.includes(name)) return next()
        res.setHeader('Content-Type', name.endsWith('.js') ? 'text/javascript' : 'application/wasm')
        res.end(readFileSync(join(mediapipeDir, name)))
      })
    },
    generateBundle() {
      for (const name of MEDIAPIPE_FILES) {
        this.emitFile({ type: 'asset', fileName: dir + name, source: readFileSync(join(mediapipeDir, name)) })
      }
    },
  }
}

const texts = (lang: string) => JSON.parse(readFileSync(new URL(`./src/locales/${lang}.json`, import.meta.url), 'utf8'))

/** Content, structured data and files for search engines and AI assistants (see src/build/seo.ts). */
function seo(): Plugin {
  // Generated parts carry markers, so the page of each other language can swap them.
  const mark = (name: string, body: string) => `<!--${name}-->${body}<!--/${name}-->`
  const parts = (lang: Lang) => {
    const t = texts(lang)
    return { head: headTags(t, lang), 'static-content': staticContent(t, lang), 'structured-data': structuredData(t, lang) }
  }
  return {
    name: 'albumize-seo',
    transformIndexHtml(html) {
      let out = html
      for (const [name, body] of Object.entries(parts('de'))) out = out.replace(`<!--${name}-->`, mark(name, body))
      return out
    },
    generateBundle(_options, bundle) {
      const today = new Date().toISOString().slice(0, 10)
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llmsTxt(texts('de'), texts('en')) })
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(today) })
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robotsTxt })
      for (const lang of LANG_CODES) this.emitFile({ type: 'asset', fileName: `${POLICY_PATH[lang]}index.html`, source: policyPage(lang) })
      for (const lang of LANG_CODES) this.emitFile({ type: 'asset', fileName: `${PRINCIPLES_PATH[lang]}index.html`, source: principlesPage(lang) })
      // en/index.html, fr/index.html …: the same app; <base> makes its relative links point to the root.
      const index = bundle['index.html']
      if (index?.type !== 'asset') return
      for (const lang of LANG_CODES.filter((l) => l !== 'de')) {
        let page = String(index.source).replace('<html lang="de">', `<html lang="${lang}">`).replace('<base href="./" />', '<base href="../" />')
        for (const [name, body] of Object.entries(parts(lang))) {
          page = page.replace(new RegExp(`<!--${name}-->[\\s\\S]*?<!--/${name}-->`), () => mark(name, body))
        }
        this.emitFile({ type: 'asset', fileName: `${PAGE_PATH[lang]}index.html`, source: page })
      }
    },
  }
}

/**
 * ONNX Runtime's engine, served from our own origin instead of jsDelivr. The engine (27 MB) is over Cloudflare Pages'
 * 25 MB file limit, so it is split into parts; src/ml/engine.ts joins them and checks the SHA-256 sum.
 */
const ortDir = fileURLToPath(new URL('./node_modules/onnxruntime-web/dist', import.meta.url))
const ORT_VERSION: string = JSON.parse(readFileSync(new URL('./node_modules/onnxruntime-web/package.json', import.meta.url), 'utf8')).version
/** The loader script is patched (see src/build/engineMemory.ts), so the address carries the patch as well. */
const ORT_PATH = `${ORT_VERSION}-${ENGINE_PATCH}`
const PART = 20 * 1024 * 1024
/** '' is the plain engine (older Safari without WebGPU), '.asyncify' the one with WebGPU, as Transformers.js chooses. */
const ORT_VARIANTS = ['', '.asyncify'].map((variant) => {
  const wasm = readFileSync(join(ortDir, `ort-wasm-simd-threaded${variant}.wasm`))
  return { variant, wasm, parts: Math.ceil(wasm.length / PART), sha256: createHash('sha256').update(wasm).digest('hex') }
})
const ortFiles = () => ORT_VARIANTS.flatMap(({ variant, wasm, parts }) => [
  { name: `ort-wasm-simd-threaded${variant}.mjs`, data: Buffer.from(patchEngineMemory(readFileSync(join(ortDir, `ort-wasm-simd-threaded${variant}.mjs`), 'utf8'))) },
  ...Array.from({ length: parts }, (_, i) => ({ name: `ort-wasm-simd-threaded${variant}.wasm.${i}`, data: wasm.subarray(i * PART, (i + 1) * PART) })),
])

function onnxEngine(): Plugin {
  return {
    name: 'albumize-onnx-engine',
    config: () => ({
      define: {
        __ORT_ENGINE__: JSON.stringify({
          version: ORT_PATH,
          variants: Object.fromEntries(ORT_VARIANTS.map(({ variant, parts, sha256 }) => [variant, { parts, sha256 }])),
        }),
      },
    }),
    configureServer(server) {
      const files = new Map(ortFiles().map((f) => [`ort/${ORT_PATH}/${f.name}`, f.data]))
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0].replace(/^\//, '') ?? ''
        const data = files.get(path)
        if (!data) return next()
        res.setHeader('Content-Type', path.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream')
        res.end(data)
      })
    },
    generateBundle(_options, bundle) {
      // The copy the bundler picks up is too large for Cloudflare Pages.
      for (const name of Object.keys(bundle)) if (/ort-wasm.*\.wasm$/.test(name)) delete bundle[name]
      for (const f of ortFiles()) this.emitFile({ type: 'asset', fileName: `ort/${ORT_PATH}/${f.name}`, source: f.data })
    },
  }
}

/** Fixes the model-run queue of Transformers.js (see src/build/inferenceQueue.ts), in the build and in `npm run dev`. */
const inferenceQueue = {
  name: 'albumize-inference-queue',
  transform(code: string, id: string) { return isTransformersWeb(id) ? { code: patchInferenceQueue(code), map: null } : null },
}

/**
 * Writes dist/sw.js once the build is on disk: it stores the app's own files for offline use. Large files (AI engine,
 * face model) and files only for search engines are left out, as is version.txt, which must come from the network; the worker stores the engine on first use.
 */
function offline(): Plugin {
  let outDir = 'dist'
  const skip = /^(ort|mediapipe|models)\/|^(_headers|_redirects|sitemap\.xml|robots\.txt|llms\.txt|og-image\.png|google.*|version\.txt|sw\.js)$/
  const walk = (dir: string, prefix = ''): string[] => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p, prefix + n + '/') : [prefix + n]
  })
  return {
    name: 'albumize-offline',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir },
    closeBundle() {
      const files = walk(outDir).filter((f) => !skip.test(f) && statSync(join(outDir, f)).size < 3_000_000).sort()
      const hash = createHash('sha256')
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)))
      // The cache of the large files (AI engines, face model) is renewed when one of them changes, so old copies go.
      const runtime = createHash('sha256').update([ORT_PATH, MEDIAPIPE_VERSION, FACE_MODEL_HASH].join('|')).digest('hex').slice(0, 12)
      writeFileSync(join(outDir, 'sw.js'), serviceWorker(hash.digest('hex').slice(0, 12), files, runtime))
    },
  }
}

/** The commit this build comes from, shown in the footer (linked) so a test can tell which version runs. */
function buildId(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA
  try { return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim() } catch { return 'dev' }
}

const BUILD = buildId()

/** Writes dist/version.txt: an open page compares it with its own version (see src/newVersion.ts). */
const versionFile: Plugin = {
  name: 'albumize-version',
  apply: 'build',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.txt', source: versionId(BUILD) + '\n' }) },
}

export default defineConfig({
  define: { __BUILD__: JSON.stringify(BUILD) },
  plugins: [react(), { ...seo(), enforce: 'post' }, mediapipeAssets(), securityHeaders(), onnxEngine(), versionFile, offline(), inferenceQueue],
  optimizeDeps: { rolldownOptions: { plugins: [inferenceQueue] } },
  build: { chunkSizeWarningLimit: 700 },
  base: './',
  worker: { format: 'es' },
  server: {
    headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
