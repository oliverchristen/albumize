# Albumize

**Use it now: [albumize.pages.dev](https://albumize.pages.dev/)**

Picks the best photos for a photo album from hundreds of photos, right in the browser. The photos stay on the device:
nothing is uploaded.

Three accuracy modes: Fast (simple measures only), Balanced (adds CLIP and LAION) and Precise (adds faces and DINOv2 for series).

Results are saved in the browser (IndexedDB): analyses, thumbnails and manual choices. Choosing the same photos again
later restores them at once. Data of photos not chosen again for a year is deleted; the start page can delete all of it.
Photos picked one by one (or from Drive, OneDrive …) are also copied into browser-private storage (OPFS), since the
browser forgets its access to them; the app asks first when the copy is large. The copies never leave the device.
On iPhone, iPad and other touch browsers without a folder picker, the app keeps copies without asking, for as many albums
as fit; the album opened longest ago makes room for a new one (`src/keepAlbum.ts`).

The address names the open folder and photo (`src/place.ts`: `#album/<folder>`, `#photo/<folder>/<photo>`, ids only, no
file names), so a reload opens the same place again. It works on the same device only. An address that no longer exists
opens the nearest place: the overview instead of a missing photo, the start page instead of a missing folder.

"Show album" shows only the album's photos to other people, full screen: no ratings, no side bar, no photos left out.

On Android, photos reach the browser without their GPS position (Chrome lacks `ACCESS_MEDIA_LOCATION`), in the photo
picker, the file picker and when shared, so the photo view cannot link to Google Maps there. The installed app is a
share target (`src/share.ts`): photos shared from a gallery app open in Albumize at once.

The UI speaks German (default), English, French, Italian and Spanish. It follows the browser language; each language has its own address (/en/, /fr/, /it/, /es/).

HEIC photos: Safari reads them itself. Elsewhere `src/analysis/heic.ts` takes the HEVC data out of the file and hands it
to the device's own decoder (WebCodecs); Albumize ships no HEVC decoder. Chrome finds one on most computers. Edge on
Windows may find none; such photos are listed as not readable.

## Features

- **Image quality**: sharpness of the subject (width of the sharpest edges in 4 directions, so a blurred background or
  a plain sky does not count against a sharp photo, and camera shake shows), exposure, clipping, contrast, resolution.
- **Closed eyes**: [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)
  finds faces and reads the eye-blink and smile blendshapes. Photos where someone has both eyes closed are sorted out
  (switchable); small faces in the background do not count.
- **No similar photos**: [CLIP ViT-B/32](https://huggingface.co/Xenova/clip-vit-base-patch32) image embeddings group
  near-identical photos and bursts (cosine similarity, looser within a few seconds of each other). Only the best photo of
  each group goes into the album. Without the AI models a difference hash (dHash) and colour grid do this.
- **Search by text**: a [multilingual CLIP text model](https://huggingface.co/sentence-transformers/clip-ViT-B-32-multilingual-v1)
  finds photos of a described content in the open view, on the device. It is downloaded on the first search (139 MB),
  after a yes (`src/ml/textSearch.ts`).
- **Attractiveness**: the [LAION Aesthetics Predictor V1](https://github.com/LAION-AI/aesthetic-predictor), a linear head on
  the same CLIP embedding, plus smiles, colourfulness and composition.
- **Selection**: the best N photos, at most one per group of similar photos. Optionally spread over time: the time line is
  cut into stretches with the same number of photos, and each stretch gets its share of the album first.
- **Review**: views for the selection, the groups of similar photos and the photos left out, each with the reason. Any photo
  can be kept in or out by hand. A full-size view shows how each photo was rated.
- **Export**: copy the selected originals, unchanged, into a new folder (Chrome and Edge, File System Access API) or download
  them as a ZIP. File names can carry the album order (`001_…`), so photo book software keeps the sequence.

## How it works

| Step | Where | What |
| --- | --- | --- |
| Decode and measure | Web Workers (`src/analysis/`) | downscale to 1024 px, sharpness, exposure, colour, dHash, EXIF capture time, thumbnail |
| AI models | main thread (`src/ml/`) | CLIP embedding and LAION score, faces, eyes, smiles |
| Rating and selection | `src/selection/select.ts` | percentile ranks within the collection, flags, grouping, selection |
| Offline use | service worker (`src/build/sw.ts`, written to `dist/sw.js`) | stores the app on the first visit, the AI engine on first use; pages network first |
| New version while open | `version.txt` from the build, compared in `src/newVersion.ts` | a note with a reload button; it says when a reload would stop an analysis or export |

Models load once (about 130 MB, plus about 24 MB for DINOv2 in Precise mode) and stay in the browser's cache. If they cannot load, the simple measures apply.

## Search engines and AI assistants

`src/build/seo.ts` puts the start page's text, the FAQ and JSON-LD (`WebApplication`, `FAQPage`) into `index.html` at build
time, from `src/locales/de.json`, and writes `robots.txt`, `sitemap.xml` and [`llms.txt`](https://llmstxt.org). The
Open Graph image `public/og-image.png` is a screenshot of the start page.

## Getting started

Requires Node.js 22 (see `.nvmrc`).

```bash
npm install
npm run dev     # development server
npm run check   # type check, lint and unit tests
npm run build   # static build in dist/
```

Hosting on Cloudflare Pages: see [docs/hosting.md](docs/hosting.md).

## Project structure

| Path | Contents |
| --- | --- |
| `src/analysis/` | Worker that decodes and measures photos, EXIF reader, image measures |
| `src/ml/` | CLIP and LAION aesthetic head, MediaPipe face analysis |
| `src/selection/` | Rating, grouping of similar photos, selection |
| `src/export/` | Copy to folder, ZIP |
| `src/components/` | React views |
| `src/locales/` | UI texts (`de`, `en`) |
| `public/models/` | MediaPipe face model |

## Conventions

- Code, identifiers and comments are in English; user-facing text lives only in `src/locales/`.
- German is the default UI language. The English, French, Italian and Spanish translations are machine-made. `src/locales/locales.test.ts` checks that every language has the same texts, placeholders and plural forms.
- CI runs type check, lint, unit tests and the build on every push and pull request.

## Contributing

Issues and pull requests are welcome. Please run `npm run check` before opening a pull request.

## Models and their licences

| Model | Source | Licence |
| --- | --- | --- |
| CLIP ViT-B/32, ONNX (quantised) | OpenAI, converted by [Xenova](https://huggingface.co/Xenova/clip-vit-base-patch32) | MIT |
| DINOv2 small, ONNX (quantised), Precise mode only | Meta AI, converted by [onnx-community](https://huggingface.co/onnx-community/dinov2-small) | Apache-2.0 |
| LAION Aesthetics Predictor V1, ViT-B/32 linear head (`src/ml/laion_vit_b_32.json`, converted from `sa_0_4_vit_b_32_linear.pth`) | [LAION-AI/aesthetic-predictor](https://github.com/LAION-AI/aesthetic-predictor) | MIT |
| Face Landmarker (`public/models/face_landmarker.task`) | [Google MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) | Apache-2.0 |

Libraries: [Transformers.js](https://github.com/huggingface/transformers.js) (Apache-2.0),
[ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT), [MediaPipe Tasks](https://github.com/google-ai-edge/mediapipe)
(Apache-2.0), [JSZip](https://github.com/Stuk/jszip) (MIT), React (MIT), i18next (MIT). Font: Plus Jakarta Sans (SIL Open Font
License), shipped with the app.

Start page photos (`public/hero/`): `best.webp` is the maintainer's own photo. `similar.webp`
([Juan Griego Sunset](https://commons.wikimedia.org/wiki/File:Juan_Griego_Sunset.jpg)) and `blurred.webp`
([Rio skyline from Sugarloaf Mountain](https://commons.wikimedia.org/wiki/File:Rio_skyline_and_Cristo_Redentor_from_Sugarloaf_Mountain,_Brazil.jpg))
are CC0 by Wilfredo Rodríguez, from Wikimedia Commons.

## Licence

Albumize is free and its source code is open. It is under the
[GNU Affero General Public License 3.0](LICENSE) (AGPL-3.0): everyone may use, change and pass on Albumize, also
for commercial purposes. Anyone who passes on a changed version, or offers it to others over a network, must also give
them the source code of that version under the same licence.

Copyright © 2026 Oliver Christen
