/// <reference types="vite/client" />

/** ONNX Runtime engine served from this site (see vite.config.ts). */
declare const __ORT_ENGINE__: { version: string; variants: Record<string, { parts: number; sha256: string }> }
