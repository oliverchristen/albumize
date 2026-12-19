/**
 * The privacy policy (Swiss revFADP and EU GDPR) as static pages: /datenschutz/ in German, /en/privacy/ in English.
 * Plain HTML without JavaScript, so it can be read and linked on its own.
 */
import { SITE_URL } from './seo.ts'

export type PolicyLang = 'de' | 'en'
export const POLICY_PATH: Record<PolicyLang, string> = { de: 'datenschutz/', en: 'en/privacy/' }
export const POLICY_URL: Record<PolicyLang, string> = { de: SITE_URL + POLICY_PATH.de, en: SITE_URL + POLICY_PATH.en }

const CONTACT = { name: 'Oliver Christen', email: 'albumize.ch@gmail.com' }
const UPDATED = { de: '19. Dezember 2026', en: '19 December 2026' }

interface Section { h: string; body: string[] }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** Text with [label](https://…) links; everything else is escaped. */
const rich = (s: string) => esc(s).replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+|mailto:[^)\s]+)\)/g, '<a href="$2">$1</a>')

const TEXT: Record<PolicyLang, { title: string; lead: string; sections: Section[]; back: string; other: string; updated: string }> = {
  de: {
    title: 'Datenschutzerklärung',
    lead: 'Albumize ist eine kostenlose Web-App ohne Konto und ohne Server, der Fotos annimmt. Deine Fotos verlassen dein Gerät nie. Diese Erklärung gilt nach dem Schweizer Datenschutzgesetz (DSG) und der EU-Datenschutz-Grundverordnung (DSGVO).',
    sections: [
      { h: 'Verantwortlich', body: [`${CONTACT.name}, Schweiz. E-Mail: [${CONTACT.email}](mailto:${CONTACT.email})`] },
      { h: 'Deine Fotos', body: ['Albumize liest und bewertet deine Fotos nur in deinem Browser. Es werden keine Fotos, Vorschaubilder oder Bewertungen an uns oder an Dritte gesendet. Der Browser gibt der Seite nur die Fotos und Ordner frei, die du selbst wählst.'] },
      { h: 'Hosting: Cloudflare', body: [
        'Die Seite wird von Cloudflare Pages ausgeliefert (Cloudflare, Inc., USA). Beim Aufruf verarbeitet Cloudflare technisch nötige Daten, vor allem deine IP-Adresse, die aufgerufene Adresse, Zeitpunkt und Browser-Kennung, um die Seite auszuliefern und vor Angriffen zu schützen. Wir werten diese Daten nicht aus.',
        'Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren Betrieb (Art. 6 Abs. 1 lit. f DSGVO). Cloudflare ist unter dem EU-U.S. und dem Swiss-U.S. Data Privacy Framework zertifiziert. [Datenschutz bei Cloudflare](https://www.cloudflare.com/privacypolicy/)',
      ] },
      { h: 'KI-Modell: Hugging Face', body: [
        'In den Modi „Ausgewogen“ und „Genau“ lädt dein Browser einmalig die Bildmodelle CLIP und DINOv2 von Hugging Face (Hugging Face, Inc., USA). Im WLAN geschieht das schon auf der Startseite, damit die Modelle bereit sind, wenn du Fotos wählst. Hugging Face sieht dabei deine IP-Adresse und welche Datei geladen wird, nie ein Foto. Im Modus „Schnell“ findet kein Abruf statt.',
        'Rechtsgrundlage ist unser berechtigtes Interesse, die Funktionen der App bereitzustellen (Art. 6 Abs. 1 lit. f DSGVO). [Datenschutz bei Hugging Face](https://huggingface.co/privacy)',
      ] },
      { h: 'Speicher in deinem Browser', body: [
        'Damit du später weitermachen kannst, speichert Albumize nur lokal in deinem Browser: Messwerte und kleine Vorschaubilder deiner Fotos, deine Änderungen, den Zugriff auf gewählte Ordner, bei einzeln gewählten Fotos eine Kopie, sowie Sprache und Einstellungen. Die KI-Modelle liegen im Cache des Browsers.',
        'Diese Daten erreichen uns nie. Daten von Fotos, die du ein Jahr nicht verwendest, löscht Albumize selbst. Du kannst alles jederzeit auf der Startseite mit „Gespeicherte Daten löschen“ oder in den Einstellungen deines Browsers löschen.',
      ] },
      { h: 'Keine Cookies, kein Tracking', body: ['Albumize setzt keine Cookies und verwendet keine Statistik-, Werbe- oder Tracking-Dienste.'] },
      { h: 'Links', body: ['Links zu GitHub (Quellcode) und zu anderen Seiten öffnen fremde Angebote. Dort gelten deren Datenschutzerklärungen.'] },
      { h: 'Deine Rechte', body: [
        `Du kannst Auskunft, Berichtigung, Löschung und Einschränkung verlangen und der Bearbeitung widersprechen. Da wir selbst keine Personendaten speichern, betrifft das vor allem die Daten bei Cloudflare und Hugging Face. Schreib an [${CONTACT.email}](mailto:${CONTACT.email}).`,
        'Du kannst dich auch bei einer Aufsichtsbehörde beschweren, in der Schweiz beim [Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (EDÖB)](https://www.edoeb.admin.ch/), in der EU bei der Behörde deines Wohnsitzes.',
      ] },
    ],
    back: 'Zurück zu Albumize',
    other: 'English',
    updated: `Stand: ${UPDATED.de}`,
  },
  en: {
    title: 'Privacy policy',
    lead: 'Albumize is a free web app without an account and without a server that takes photos. Your photos never leave your device. This policy follows the Swiss Federal Act on Data Protection (FADP) and the EU General Data Protection Regulation (GDPR).',
    sections: [
      { h: 'Controller', body: [`${CONTACT.name}, Switzerland. Email: [${CONTACT.email}](mailto:${CONTACT.email})`] },
      { h: 'Your photos', body: ['Albumize reads and rates your photos only in your browser. No photos, previews or ratings are sent to us or to third parties. The browser gives the page only the photos and folders you pick yourself.'] },
      { h: 'Hosting: Cloudflare', body: [
        'The site is served by Cloudflare Pages (Cloudflare, Inc., USA). When you visit, Cloudflare processes technically necessary data, mainly your IP address, the address visited, time and browser identifier, to deliver the site and protect it from attacks. We do not analyse this data.',
        'The legal basis is our legitimate interest in running the site securely (Art. 6(1)(f) GDPR). Cloudflare is certified under the EU-U.S. and Swiss-U.S. Data Privacy Framework. [Cloudflare privacy policy](https://www.cloudflare.com/privacypolicy/)',
      ] },
      { h: 'AI model: Hugging Face', body: [
        'In “Balanced” and “Precise” mode your browser loads the image models CLIP and DINOv2 once from Hugging Face (Hugging Face, Inc., USA). Over Wi-Fi this already happens on the start page, so the models are ready when you choose photos. Hugging Face sees your IP address and which file is loaded, never a photo. “Fast” mode makes no such request.',
        'The legal basis is our legitimate interest in providing the app’s features (Art. 6(1)(f) GDPR). [Hugging Face privacy policy](https://huggingface.co/privacy)',
      ] },
      { h: 'Storage in your browser', body: [
        'So you can continue later, Albumize stores only locally in your browser: measurements and small previews of your photos, your changes, access to folders you picked, a copy of photos picked one by one, and your language and settings. The AI models stay in the browser cache.',
        'This data never reaches us. Albumize deletes the data of photos you have not used for a year. You can delete everything at any time on the start page with “Delete saved data” or in your browser settings.',
      ] },
      { h: 'No cookies, no tracking', body: ['Albumize sets no cookies and uses no analytics, advertising or tracking services.'] },
      { h: 'Links', body: ['Links to GitHub (source code) and other sites open third-party services. Their privacy policies apply there.'] },
      { h: 'Your rights', body: [
        `You can request access, correction, deletion and restriction, and object to processing. As we store no personal data ourselves, this mainly concerns the data at Cloudflare and Hugging Face. Write to [${CONTACT.email}](mailto:${CONTACT.email}).`,
        'You can also complain to a supervisory authority: in Switzerland the [Federal Data Protection and Information Commissioner (FDPIC)](https://www.edoeb.admin.ch/), in the EU the authority where you live.',
      ] },
    ],
    back: 'Back to Albumize',
    other: 'Deutsch',
    updated: `Last updated: ${UPDATED.en}`,
  },
}

export function policyPage(lang: PolicyLang): string {
  const t = TEXT[lang]
  const other: PolicyLang = lang === 'de' ? 'en' : 'de'
  // Two levels deep (datenschutz/, en/privacy/) need different ways back to the root.
  const root = lang === 'de' ? '../' : '../../'
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(t.title)} · Albumize</title>
<meta name="description" content="${esc(t.lead)}" />
<link rel="canonical" href="${POLICY_URL[lang]}" />
<link rel="alternate" hreflang="de" href="${POLICY_URL.de}" />
<link rel="alternate" hreflang="en" href="${POLICY_URL.en}" />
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
  nav { display: flex; justify-content: space-between; gap: 12px; }
</style>
</head>
<body>
<main>
<nav><a href="${root}${lang === 'en' ? 'en/' : ''}">← ${esc(t.back)}</a><a href="${root}${POLICY_PATH[other]}" hreflang="${other}" lang="${other}">${esc(t.other)}</a></nav>
<h1>${esc(t.title)}</h1>
<p class="lead">${esc(t.lead)}</p>
${t.sections.map((s) => `<h2>${esc(s.h)}</h2>\n${s.body.map((b) => `<p>${rich(b)}</p>`).join('\n')}`).join('\n')}
<p class="small">${esc(t.updated)}</p>
</main>
</body>
</html>
`
}
