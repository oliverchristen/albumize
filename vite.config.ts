import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { headersFile } from './src/build/headers.ts'
import { llmsTxt, robotsTxt, sitemap, staticContent, structuredData } from './src/build/seo.ts'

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

function mediapipeAssets(): Plugin {
  return {
    name: 'albumize-mediapipe-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0].replace(/^\//, '') ?? ''
        const name = path.replace(/^mediapipe\//, '')
        if (!path.startsWith('mediapipe/') || !MEDIAPIPE_FILES.includes(name)) return next()
        res.setHeader('Content-Type', name.endsWith('.js') ? 'text/javascript' : 'application/wasm')
        res.end(readFileSync(join(mediapipeDir, name)))
      })
    },
    generateBundle() {
      for (const name of MEDIAPIPE_FILES) {
        this.emitFile({ type: 'asset', fileName: `mediapipe/${name}`, source: readFileSync(join(mediapipeDir, name)) })
      }
    },
  }
}

const texts = (lang: string) => JSON.parse(readFileSync(new URL(`./src/locales/${lang}.json`, import.meta.url), 'utf8'))

/** Content, structured data and files for search engines and AI assistants (see src/build/seo.ts). */
function seo(): Plugin {
  return {
    name: 'albumize-seo',
    transformIndexHtml(html) {
      const de = texts('de')
      return html
        .replace('<!--static-content-->', staticContent(de))
        .replace('<!--structured-data-->', structuredData(de))
    },
    generateBundle() {
      const today = new Date().toISOString().slice(0, 10)
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llmsTxt(texts('de'), texts('en')) })
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(today) })
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robotsTxt })
    },
  }
}

/**
 * ONNX Runtime's engine (27 MB) is over Cloudflare Pages' 25 MB file limit. Transformers.js loads it from jsDelivr
 * anyway, so the copy the bundler picks up is dropped.
 */
function dropOnnxWasm(): Plugin {
  return {
    name: 'albumize-drop-onnx-wasm',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const name of Object.keys(bundle)) if (/ort-wasm.*\.wasm$/.test(name)) delete bundle[name]
    },
  }
}

export default defineConfig({
  plugins: [react(), seo(), mediapipeAssets(), securityHeaders(), dropOnnxWasm()],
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
