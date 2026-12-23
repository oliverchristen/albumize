import { blocks, LINK, plain } from '../components/faqText.ts'
import { LANG_CODES, LANGUAGES, PAGE_PATH, POLICY_PATH, PRINCIPLES_PATH, type Lang } from '../languages.ts'
import { LESENEST_URL, artgraderUrl } from '../otherApps.ts'

/**
 * Search engines and AI assistants read the HTML before any JavaScript runs. These helpers put the start page's
 * content, the FAQ and structured data (JSON-LD) into index.html at build time, from the UI texts of each language, so
 * there is one source for both. React replaces the static content when the app starts.
 */

export const SITE_URL = 'https://albumize.pages.dev/'
export const REPO_URL = 'https://github.com/oliverchristen/albumize'

export type { Lang }
/** Each language has its own address, so search engines index each. German is the default at the root. */
export const PAGE_URL = Object.fromEntries(LANG_CODES.map((l) => [l, SITE_URL + PAGE_PATH[l]])) as Record<Lang, string>
const OG_LOCALE: Record<Lang, string> = { de: 'de_CH', en: 'en_GB', fr: 'fr_CH', it: 'it_CH', es: 'es_ES' }
/** hreflang links to every language of a page; the root (German, which picks the browser's language) is the default. */
const POLICY_URL = Object.fromEntries(LANG_CODES.map((l) => [l, SITE_URL + POLICY_PATH[l]])) as Record<Lang, string>
const PRINCIPLES_URL = Object.fromEntries(LANG_CODES.map((l) => [l, SITE_URL + PRINCIPLES_PATH[l]])) as Record<Lang, string>
const alternates = (url: Record<Lang, string>, tag: 'link' | 'xhtml:link') =>
  [...LANG_CODES.map((l) => `<${tag} rel="alternate" hreflang="${l}" href="${url[l]}" />`), `<${tag} rel="alternate" hreflang="x-default" href="${url.de}" />`]

interface Texts {
  seo: { title: string; description: string; ogTitle: string; ogDescription: string; imageAlt: string; noscript: string; startFailed: string; reload: string }
  drop: { headline: string; lead: string; privacyTitle: string; privacy: string[]; qualityTitle: string; quality: string; similarTitle: string; similar: string; beautyTitle: string; beauty: string; showTitle: string; show: string; formats: string }
  faq: { title: string; groups: { title: string; items: { id: string; q: string; a: string }[] }[] }
  footer: { licence: string; source: string; moreTools: string; colon: string; lesenest: string; artgrader: string }
}


const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** JSON inside a script tag: no "</script>" can end it early. */
/** A FAQ answer as HTML: paragraphs, lists and bold, all text escaped. */
const html = (answer: string) => blocks(answer).map((b) => {
  const inline = (t: string) => esc(t).split('**').map((p, i) => (i % 2 ? `<strong>${p}</strong>` : p)).join('').replace(LINK, '<a href="$2">$1</a>')
  if (!b.list) return `<p>${inline(b.text)}</p>`
  const tag = b.ordered ? 'ol' : 'ul'
  return `<${tag}>${b.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${tag}>`
}).join('')
const json = (v: unknown) => JSON.stringify(v, null, 2).replace(/</g, '\\u003c')

/** The language-dependent part of <head>: title, description, canonical and alternate addresses, social previews. */
export function headTags(t: Texts, lang: Lang): string {
  return [
    `<title>${esc(t.seo.title)}</title>`,
    `<meta name="description" content="${esc(t.seo.description)}" />`,
    `<link rel="canonical" href="${PAGE_URL[lang]}" />`,
    ...alternates(PAGE_URL, 'link'),
    `<meta property="og:url" content="${PAGE_URL[lang]}" />`,
    `<meta property="og:title" content="${esc(t.seo.ogTitle)}" />`,
    `<meta property="og:description" content="${esc(t.seo.ogDescription)}" />`,
    `<meta property="og:image:alt" content="${esc(t.seo.imageAlt)}" />`,
    `<meta property="og:locale" content="${OG_LOCALE[lang]}" />`,
    ...LANG_CODES.filter((l) => l !== lang).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}" />`),
    `<meta name="twitter:title" content="${esc(t.seo.ogTitle)}" />`,
    `<meta name="twitter:description" content="${esc(t.seo.ogDescription)}" />`,
  ].join('\n    ')
}

export function staticContent(t: Texts, lang: Lang): string {
  return `
      <main class="static">
        <h1>Albumize</h1>
        <h2>${esc(t.drop.headline)}</h2>
        <p>${esc(t.drop.lead)}</p>
        <ul>
          <li><strong>${esc(t.drop.qualityTitle)}:</strong> ${esc(t.drop.quality)}</li>
          <li><strong>${esc(t.drop.similarTitle)}:</strong> ${esc(t.drop.similar)}</li>
          <li><strong>${esc(t.drop.beautyTitle)}:</strong> ${esc(t.drop.beauty)}</li>
          <li><strong>${esc(t.drop.showTitle)}:</strong> ${esc(t.drop.show)}</li>
        </ul>
        <h2>${esc(t.drop.privacyTitle)}</h2>
        <ul>
          ${t.drop.privacy.map((x) => `<li>${esc(x)}</li>`).join('\n          ')}
        </ul>
        <p>${esc(t.drop.formats)}</p>
        <h2>${esc(t.faq.title)}</h2>
        ${t.faq.groups.map((g) => `<h3>${esc(g.title)}</h3>\n        ` + g.items.map((i) => `<h4 id="faq-${i.id}">${esc(i.q)}</h4>\n        ${html(i.a)}`).join('\n        ')).join('\n        ')}
        <p>${esc(t.footer.licence)} · <a href="${REPO_URL}">${esc(t.footer.source)}</a></p>
        <p>${esc(t.footer.moreTools)}</p>
        <ul>
          <li><a href="${LESENEST_URL}">Lesenest</a>${esc(t.footer.colon)}${esc(t.footer.lesenest)}</li>
          <li><a href="${artgraderUrl(lang)}">ArtGrader</a>${esc(t.footer.colon)}${esc(t.footer.artgrader)}</li>
        </ul>
        <noscript><p>${esc(t.seo.noscript)}</p></noscript>
        <div id="start-failed" role="alert" hidden><span>${esc(t.seo.startFailed)}</span> <button type="button">${esc(t.seo.reload)}</button></div>
      </main>`
}

export function structuredData(t: Texts, lang: Lang): string {
  const app = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Albumize',
    url: PAGE_URL[lang],
    description: t.seo.description,
    applicationCategory: 'MultimediaApplication',
    applicationSubCategory: 'Photo selection',
    operatingSystem: 'Any (web browser)',
    browserRequirements: 'Requires JavaScript and WebAssembly. Best in Chrome or Edge.',
    inLanguage: [...LANG_CODES],
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'CHF' },
    license: 'https://www.gnu.org/licenses/agpl-3.0.html',
    codeRepository: REPO_URL,
    author: { '@type': 'Person', name: 'Oliver Christen' },
    featureList: [t.drop.quality, t.drop.similar, t.drop.beauty, t.drop.show],
    image: SITE_URL + 'og-image.png',
  }
  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: lang,
    url: PAGE_URL[lang],
    mainEntity: t.faq.groups.flatMap((g) => g.items).map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: plain(i.a) } })),
  }
  return `<script type="application/ld+json">\n${json(app)}\n    </script>\n    <script type="application/ld+json">\n${json(faq)}\n    </script>`
}

/** llms.txt (https://llmstxt.org): a plain summary for AI assistants. */
export function llmsTxt(de: Texts, en: Texts): string {
  return [
    '# Albumize',
    '',
    `> ${en.seo.description}`,
    '',
    `Albumize is a free, open-source web app at ${SITE_URL} (UI in German, English, French, Italian and Spanish). It rates every photo of a collection`,
    'in the browser and picks the best ones for a photo album. Nothing is uploaded.',
    '',
    '## How it works',
    '',
    `- ${en.drop.qualityTitle}: ${en.drop.quality}`,
    `- ${en.drop.similarTitle}: ${en.drop.similar}`,
    `- ${en.drop.beautyTitle}: ${en.drop.beauty}`,
    `- ${en.drop.showTitle}: ${en.drop.show}`,
    '- Selection: the best N photos, at most one per group of similar photos, optionally spread over the time of the event.',
    '- Export: the chosen originals into a new folder or a ZIP, numbered (001_…) for photo book software.',
    '',
    `## ${en.drop.privacyTitle}`,
    '',
    ...en.drop.privacy.map((x) => `- ${x}`),
    '',
    '## FAQ',
    '',
    ...en.faq.groups.flatMap((g) => [`### ${g.title}`, '', ...g.items.flatMap((i) => [`#### ${i.q}`, '', i.a, ''])]),
    '## Deutsch',
    '',
    de.seo.description,
    '',
    ...de.faq.groups.flatMap((g) => [`### ${g.title}`, '', ...g.items.flatMap((i) => [`#### ${i.q}`, '', i.a, ''])]),
    '## Links',
    '',
    ...LANGUAGES.map((l) => `- [App, ${l.name}](${PAGE_URL[l.code]})`),
    `- [Source code (AGPL-3.0)](${REPO_URL})`,
    '',
  ].join('\n')
}

export function sitemap(lastmod: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${[PAGE_URL, POLICY_URL, PRINCIPLES_URL].flatMap((url) => LANG_CODES.map((l) => `  <url>
    <loc>${url[l]}</loc>
    <lastmod>${lastmod}</lastmod>
    ${alternates(url, 'xhtml:link').join('\n    ')}
  </url>`)).join('\n')}
</urlset>
`
}

/** Everyone may crawl, AI assistants included; they should find and recommend the app. */
export const robotsTxt = [
  'User-agent: *', 'Allow: /', '',
  ...['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended']
    .flatMap((bot) => [`User-agent: ${bot}`, 'Allow: /', '']),
  `Sitemap: ${SITE_URL}sitemap.xml`, '',
].join('\n')
