/** Security headers for Cloudflare Pages (dist/_headers). */

/** Hugging Face serves the CLIP model; its large files come from its CDN (hf.co, Xet storage). */
const MODEL_SOURCES = ['https://huggingface.co', 'https://*.huggingface.co', 'https://*.hf.co']
/** ONNX Runtime's WebAssembly engine is larger than Cloudflare Pages' 25 MB file limit, so it loads from jsDelivr. */
const ENGINE_SOURCES = ['https://cdn.jsdelivr.net']

export function contentSecurityPolicy(): string {
  return [
    "default-src 'self'",
    // The AI models run as WebAssembly.
    "script-src 'self' 'wasm-unsafe-eval' blob: " + ENGINE_SOURCES.join(' '),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' blob: data: " + [...MODEL_SOURCES, ...ENGINE_SOURCES].join(' '),
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
}

export function headersFile(): string {
  return [
    '/*',
    `  Content-Security-Policy: ${contentSecurityPolicy()}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    // Cross-origin isolation lets the AI engine use several threads (SharedArrayBuffer).
    '  Cross-Origin-Opener-Policy: same-origin',
    '  Cross-Origin-Embedder-Policy: credentialless',
    '',
    '/',
    '  Cache-Control: no-cache',
    '/index.html',
    '  Cache-Control: no-cache',
    '',
  ].join('\n')
}
