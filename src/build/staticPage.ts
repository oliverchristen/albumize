/**
 * Plain static pages (privacy policy, principles), one per language. HTML without JavaScript, so each can be read and
 * linked on its own.
 */
import { LANGUAGES, PAGE_PATH, type Lang } from '../languages.ts'

export interface Section { h: string; body: string[] }
export interface PageText { title: string; lead: string; sections: Section[]; back: string; updated: string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/**
 * Text with [label](https://…) links; everything else is escaped. A link to "/path/" is relative to the site root,
 * so it also works in a local build.
 */
const rich = (s: string, root: string) => esc(s)
  .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+|mailto:[^)\s]+)\)/g, '<a href="$2">$1</a>')
  .replace(/\[([^\]]+)\]\(\/([a-z/-]*)\)/g, (_m, label: string, path: string) => `<a href="${root}${path}">${label}</a>`)

/** The page in one language; `paths` and `urls` give the page's address in each language. */
export function staticPage(lang: Lang, t: PageText, paths: Record<Lang, string>, urls: Record<Lang, string>): string {
  // Back to the root from datenschutz/ (one level) or en/privacy/ (two levels).
  const root = '../'.repeat(paths[lang].split('/').filter(Boolean).length)
  const others = LANGUAGES.filter((l) => l.code !== lang)
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(t.title)} · Albumize</title>
<meta name="description" content="${esc(t.lead)}" />
<link rel="canonical" href="${urls[lang]}" />
${LANGUAGES.map((l) => `<link rel="alternate" hreflang="${l.code}" href="${urls[l.code]}" />`).join('\n')}
<link rel="icon" type="image/svg+xml" href="${root}favicon.svg" />
<meta name="color-scheme" content="light dark" />
<style>
  :root { color-scheme: light dark; --bg: light-dark(#f7f5fc, #15141d); --ink: light-dark(#2b2840, #ece9f6); --mute: light-dark(#5d5873, #a9a5bf); --accent: light-dark(#5b45c9, #b3a5f6); }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.6 system-ui, sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 32px 20px 64px; }
  h1 { font-size: 32px; line-height: 1.2; margin: 24px 0 12px; }
  h2 { font-size: 19px; margin: 28px 0 6px; }
  p { margin: 0 0 10px; }
  .lead { font-size: 18px; }
  .small { color: var(--mute); font-size: 14px; }
  a { color: var(--accent); }
  nav { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 12px; }
  nav span { display: flex; flex-wrap: wrap; gap: 4px 12px; }
</style>
</head>
<body>
<main>
<nav><a href="${root}${PAGE_PATH[lang]}">← ${esc(t.back)}</a><span>${others.map((o) => `<a href="${root}${paths[o.code]}" hreflang="${o.code}" lang="${o.code}">${esc(o.name)}</a>`).join('')}</span></nav>
<h1>${esc(t.title)}</h1>
<p class="lead">${esc(t.lead)}</p>
${t.sections.map((s) => `<h2>${esc(s.h)}</h2>\n${s.body.map((b) => `<p>${rich(b, root)}</p>`).join('\n')}`).join('\n')}
<p class="small">${esc(t.updated)}</p>
</main>
</body>
</html>
`
}
