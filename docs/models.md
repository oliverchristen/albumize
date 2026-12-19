# Models

All models run in the browser. Each file is pinned to a Hugging Face commit and checked by SHA-256
(`src/ml/integrity.ts`).

| Model | Mode | Use | Download |
|---|---|---|---|
| CLIP ViT-B/32 | Balanced, Precise | similar photos, aesthetics (LAION head) | about 90 MB |
| MediaPipe face landmarker | Precise | closed eyes, smiles | about 4 MB |
| DINOv2 small | Precise | similar photos and series | 24 MB (q8, CPU) or 14 MB (q4f16, GPU) |

## DINOv2 versus CLIP for similar photos

Test (December 2026, Chrome on a Windows laptop): 49 Wikimedia Commons quality images in 7 themes, synthetic burst
variants (small shift, crop, brightness change) and 17 real series (photos from the same shoot). For each model the
threshold is the highest similarity between two different photos, so neither model merges different photos.

| | CLIP | DINOv2 |
|---|---|---|
| Highest similarity of different photos | 0.877 | 0.626 |
| Burst variants found (easy / hard) | 84 % / 88 % | 100 % / 100 % |
| Real series found | 35 % | 94 % |
| Time per photo, CPU (wasm) | 199 ms | 341 ms |
| Time per photo, GPU (WebGPU, fp16) | | about 52 ms |

DINOv2 judges image structure, CLIP judges content. CLIP stays for aesthetics, because the LAION head needs it.
Thresholds per similarity level: `DINO` in `src/selection/select.ts`.
