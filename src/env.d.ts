/// <reference types="vite/client" />

/** ONNX Runtime engine served from this site (see vite.config.ts). */
declare const __ORT_ENGINE__: { version: string; variants: Record<string, { parts: number; sha256: string }> }

/** MediaPipe engine version and the face model's SHA-256 (first 12 digits), for addresses that change with them. */
declare const __MEDIAPIPE__: { version: string; faceModel: string }

/** The commit this build comes from (full SHA, or 'dev'), see vite.config.ts. */
declare const __BUILD__: string
