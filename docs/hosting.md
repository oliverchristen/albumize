# Hosting

| Part | Service | Where |
| --- | --- | --- |
| Web app (static files) | Cloudflare Pages | global CDN |
| CLIP model (about 90 MB, downloaded once per browser) | Hugging Face, fixed commit, SHA-256 checked | `Xenova/clip-vit-base-patch32` |
| Text model of the search (139 MB, downloaded once on the first search, after a yes) | Hugging Face, fixed commit, SHA-256 checked | `sentence-transformers/clip-ViT-B-32-multilingual-v1` |
| ONNX Runtime engine (27 MB, over the Pages limit of 25 MB per file) | This site, split into 20 MB parts, SHA-256 checked | `onnxruntime-web` |

There is no server and no database. Photos never leave the visitor's device.

## One-time setup

### 1. Cloudflare

1. Copy the **Account ID** (dashboard, right-hand column of *Workers & Pages*, or *Account home → ⋯ → Copy account ID*).
2. **My Profile → API Tokens → Create Token → Custom token**: permission *Account · Cloudflare Pages · Edit*,
   limited to your account. Copy the token. The token made for Lesenest works too.

The Pages project `albumize` is created by the first deployment, so nothing else is needed in the dashboard.

### 2. GitHub

Repository → **Settings → Secrets and variables → Actions → New repository secret**:

| Name | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | the token from step 1 |
| `CLOUDFLARE_ACCOUNT_ID` | the account ID from step 1 |

Then run **Actions → Check and deploy → Run workflow** on `main` once. The site is at `https://albumize.pages.dev`.

## Security headers

`src/build/headers.ts` writes `dist/_headers`. The Content-Security-Policy allows only this site, Hugging Face (model files). Cross-origin isolation (`COOP: same-origin`, `COEP: credentialless`) lets the AI engine
use several threads.

## Supply chain

- CLIP loads from a fixed Hugging Face commit (`CLIP_REVISION` in `src/ml/integrity.ts`). Every file is checked against
  the SHA-256 sum listed there; other files and other commits answer 404 without a request. To update the model, change
  the commit and the sums together (the API `api/models/<model>/tree/<commit>` lists `lfs.oid` for the large files).
- The ONNX Runtime engine comes from `node_modules` at build time (`vite.config.ts`), split into parts, and is joined and
  checked against its SHA-256 sum in the browser (`src/ml/engine.ts`).
- MediaPipe, its model and the LAION head are served by this site.
