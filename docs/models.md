# Models

All models run in the browser. Each file is pinned to a Hugging Face commit and checked by SHA-256
(`src/ml/integrity.ts`).

| Model | Mode | Use | Download |
|---|---|---|---|
| CLIP ViT-B/32 | Balanced, Precise | similar photos, aesthetics (LAION head) | about 90 MB |
| MediaPipe face landmarker | Precise | closed eyes, smiles | about 4 MB |
| DINOv2 small | Precise | similar photos and series | 24 MB (q8, CPU) or 14 MB (q4f16, GPU), 44 MB (fp16, GPU second try) |
| Multilingual CLIP text model (`sentence-transformers/clip-ViT-B-32-multilingual-v1`, q8, CPU) | search by text, on the first search | your text as a CLIP vector | 139 MB |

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

## GPU or CPU

CLIP and DINOv2 use WebGPU (q4f16) where the GPU has 16-bit floats, on phones too; otherwise WebAssembly (q8).
Some phone GPUs stall, crash the tab or return wrong values. So each model first runs a test batch: two synthetic
images, four times each (`src/ml/gpuCheck.ts`). The answers must come within 30 s, be finite, be the same for the same
image and differ between the two images. A model that fails, or whose tab closes during the test, uses WebAssembly on
that device until the browser version changes. On the next visit, such a device tries the model in plain 16 bit
(fp16: CLIP 176 MB, DINOv2 44 MB): on some phones the GPU driver breaks down on the 4-bit shader (`MatMulNBits`) only. Plausible but wrong values pass the test. The face model stays on the
CPU on phones.

## Documents and screenshots

CLIP compares each photo's embedding with 46 short texts: 21 for documents and screenshots ("a photo of a receipt",
"a screenshot of a chat" …) and 25 for album photos. The text vectors are worked out once with
`scripts/content-prompts.mjs` and stored in `src/ml/content.json` (37 KB); the app never loads CLIP's text model.
A photo is sorted out when the document and screenshot texts get at least 90 % of the probability (`LIMIT` in
`src/ml/content.ts`). Screenshots are also known by their file name, and a PNG without camera data counts as a
screenshot from 50 %.

Test (December 2026, `scripts/content-eval.mjs`, q8 model on CPU): up to 40 images per Wikimedia Commons category.

| Category | n | Sorted out at 0.9 | at 0.95 |
|---|---|---|---|
| Receipts | 40 | 95 % | 93 % |
| Invoices | 15 | 100 % | 100 % |
| Business cards | 27 | 74 % | 67 % |
| Whiteboards | 37 | 84 % | 81 % |
| Handwriting | 37 | 81 % | 76 % |
| QR codes | 24 | 92 % | 92 % |
| Screenshots (all, Android, iOS) | 48 | 83 % | 77 % |
| Letters | 16 | 56 % | 50 % |
| Album photos (people, groups, selfies, weddings, children, parties, concerts, streets, beaches, landscapes, animals, rooms) | 439 | 0.2 % (1) | 0.2 % (1) |
| Road signs | 16 | 0 % | 0 % |
| Paintings | 40 | 8 % | 0 % |
| Museum labels | 40 | 70 % | 58 % |
| Book covers | 40 | 65 % | 55 % |
| Posters | 40 | 38 % | 20 % |

The one album photo above the limit is a photo of a painting with a caption in the selfies category. The closest
miss was a wedding photo at 0.898. A photo sorted out by mistake comes back with one click, and the setting
"Sort out documents and screenshots" turns the check off.

## Search by text

The text model turns the query into a CLIP vector; the photos have theirs from the analysis. Four steps make single
words work (`src/ml/searchMatch.ts`):

- The query goes into a sentence of the page language ("ein Foto von …"). A lone "chat" or "moto" does not tell its
  language.
- A photo's score is its similarity to the query minus its mean similarity to the 25 album-photo texts of
  `src/ml/content.json`. Some photos are close to every text.
- In German, "ss" also goes in as "ß": the model hardly knows "Fussball" (average precision 0.26, with "ß" 0.59, both
  together 0.54).
- A lone German "Essen" goes in as "Food": the model takes it for the city and finds no food.

Test (December 2026, q8 models on CPU): Flickr8k test photos. A photo counts as right when at least two of its five
captions name the subject, for precision when one does. 11 subjects (children, dog, snow, beach, football, bicycle,
mountains, swimming pool, climbing, motorcycle, sunset) in 5 languages. The method and the limit were chosen on the
first 700 photos; the other 300 only check them (without subjects that fewer than 3 of them show).

| | Photos | Mean average precision | Precision at `MATCH` 0.05 | Recall at 0.05 |
|---|---|---|---|---|
| Bare word, plain similarity | 700 | 0.56 | | |
| As built | 700 | 0.81 | 69 % | 81 % |
| As built, other photos | 300 | 0.77 | 66 % | 78 % |

The hits stand best first, so most wrong ones come late. A subject that no photo shows still gives a few hits.
