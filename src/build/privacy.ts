/**
 * The privacy policy (Swiss revFADP and EU GDPR) as static pages, one per language (see POLICY_PATH): /datenschutz/
 * in German, /en/privacy/ in English and so on. Plain HTML without JavaScript, so it can be read and linked on its own.
 */
import { LANG_CODES, LANGUAGES, PAGE_PATH, POLICY_PATH, type Lang } from '../languages.ts'
import { SITE_URL } from './seo.ts'

export type PolicyLang = Lang
export { POLICY_PATH }
export const POLICY_URL = Object.fromEntries(LANG_CODES.map((l) => [l, SITE_URL + POLICY_PATH[l]])) as Record<Lang, string>

const CONTACT = { name: 'Oliver Christen', email: 'albumize.ch@gmail.com' }
const UPDATED: Record<Lang, string> = { de: '20. Dezember 2026', en: '20 December 2026', fr: '20 décembre 2026', it: '20 dicembre 2026', es: '20 de diciembre de 2026' }

interface Section { h: string; body: string[] }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** Text with [label](https://…) links; everything else is escaped. */
const rich = (s: string) => esc(s).replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+|mailto:[^)\s]+)\)/g, '<a href="$2">$1</a>')

const TEXT: Record<Lang, { title: string; lead: string; sections: Section[]; back: string; updated: string }> = {
  de: {
    title: 'Datenschutzerklärung',
    lead: 'Albumize ist eine kostenlose Web-App ohne Konto und ohne Server, der Fotos annimmt. Deine Fotos bleiben auf deinem Gerät, mit einer seltenen Ausnahme beim Teilen (siehe unten). Diese Erklärung gilt nach dem Schweizer Datenschutzgesetz (DSG) und der EU-Datenschutz-Grundverordnung (DSGVO).',
    sections: [
      { h: 'Verantwortlich', body: [`${CONTACT.name}, Schweiz. E-Mail: [${CONTACT.email}](mailto:${CONTACT.email})`] },
      { h: 'Deine Fotos', body: ['Albumize liest und bewertet deine Fotos nur in deinem Browser. Es werden keine Fotos, Vorschaubilder oder Bewertungen an uns oder an Dritte gesendet. Der Browser gibt der Seite nur die Fotos und Ordner frei, die du selbst wählst.', 'Teilst du auf Android Fotos aus einer anderen App an die installierte Albumize-App, nimmt Albumize sie in deinem Browser an. Nur wenn du die Website-Daten von Albumize gelöscht hast, die App aber installiert bleibt, schickt der Browser die geteilten Fotos samt Aufnahmeort an Cloudflare. Albumize hat keinen Server, der sie annimmt, speichert oder auswertet. Öffne Albumize nach dem Löschen der Website-Daten einmal, bevor du wieder Fotos teilst.'] },
      { h: 'Hosting: Cloudflare', body: [
        'Die Seite wird von Cloudflare Pages ausgeliefert (Cloudflare, Inc., USA). Beim Aufruf verarbeitet Cloudflare technisch nötige Daten, vor allem deine IP-Adresse, die aufgerufene Adresse, Zeitpunkt und Browser-Kennung, um die Seite auszuliefern und vor Angriffen zu schützen. Wir werten diese Daten nicht aus.',
        'Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren Betrieb (Art. 6 Abs. 1 lit. f DSGVO). Cloudflare ist unter dem EU-U.S. und dem Swiss-U.S. Data Privacy Framework zertifiziert. [Datenschutz bei Cloudflare](https://www.cloudflare.com/de-de/privacypolicy/)',
      ] },
      { h: 'KI-Modell: Hugging Face', body: [
        'In den Modi „Ausgewogen“ und „Genau“ lädt dein Browser einmalig die Bildmodelle CLIP und DINOv2 von Hugging Face (Hugging Face, Inc., USA). Im WLAN und am Computer geschieht das schon auf der Startseite, damit die Modelle bereit sind, wenn du Fotos wählst. Hugging Face sieht dabei deine IP-Adresse und welche Datei geladen wird, nie ein Foto. Im Modus „Schnell“ findet kein Abruf statt.',
        'Rechtsgrundlage ist unser berechtigtes Interesse, die Funktionen der App bereitzustellen (Art. 6 Abs. 1 lit. f DSGVO). [Datenschutz bei Hugging Face](https://huggingface.co/privacy)',
      ] },
      { h: 'Speicher in deinem Browser', body: [
        'Damit du später weitermachen kannst, speichert Albumize nur lokal in deinem Browser: Messwerte und kleine Vorschaubilder deiner Fotos, deine Änderungen, den Zugriff auf gewählte Ordner, bei einzeln gewählten Fotos eine Kopie, sowie Sprache und Einstellungen. Die KI-Modelle liegen im Cache des Browsers.',
        'Diese Daten erreichen uns nie. Daten von Fotos, die du ein Jahr nicht verwendest, löscht Albumize selbst. Du kannst alles jederzeit auf der Startseite mit „Gespeicherte Daten löschen“ oder in den Einstellungen deines Browsers löschen.',
      ] },
      { h: 'Keine Cookies, kein Tracking', body: ['Albumize setzt keine Cookies und verwendet keine Statistik-, Werbe- oder Tracking-Dienste.'] },
      { h: 'Links', body: ['Links zu GitHub (Quellcode) und zu anderen Seiten öffnen fremde Angebote. Dort gelten deren Datenschutzerklärungen.', 'Die Ansicht eines Fotos zeigt bei Fotos mit GPS-Position einen Link zu Google Maps. Erst wenn du ihn anklickst, erhält Google die Position dieses Fotos. [Datenschutz bei Google](https://policies.google.com/privacy?hl=de)'] },
      { h: 'Deine Rechte', body: [
        `Du kannst Auskunft, Berichtigung, Löschung und Einschränkung verlangen und der Bearbeitung widersprechen. Da wir selbst keine Personendaten speichern, betrifft das vor allem die Daten bei Cloudflare und Hugging Face. Schreib an [${CONTACT.email}](mailto:${CONTACT.email}).`,
        'Du kannst dich auch bei einer Aufsichtsbehörde beschweren, in der Schweiz beim [Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (EDÖB)](https://www.edoeb.admin.ch/de), in der EU bei der Behörde deines Wohnsitzes.',
      ] },
    ],
    back: 'Zurück zu Albumize',
    updated: `Stand: ${UPDATED.de}`,
  },
  en: {
    title: 'Privacy policy',
    lead: 'Albumize is a free web app without an account and without a server that takes photos. Your photos stay on your device, with one rare exception when sharing (see below). This policy follows the Swiss Federal Act on Data Protection (FADP) and the EU General Data Protection Regulation (GDPR).',
    sections: [
      { h: 'Controller', body: [`${CONTACT.name}, Switzerland. Email: [${CONTACT.email}](mailto:${CONTACT.email})`] },
      { h: 'Your photos', body: ['Albumize reads and rates your photos only in your browser. No photos, previews or ratings are sent to us or to third parties. The browser gives the page only the photos and folders you pick yourself.', 'If you share photos on Android from another app to the installed Albumize app, Albumize takes them in your browser. Only if you have deleted the site data of Albumize while the app stays installed does the browser send the shared photos, with their location, to Cloudflare. Albumize has no server that takes, stores or analyses them. After deleting the site data, open Albumize once before you share photos again.'] },
      { h: 'Hosting: Cloudflare', body: [
        'The site is served by Cloudflare Pages (Cloudflare, Inc., USA). When you visit, Cloudflare processes technically necessary data, mainly your IP address, the address visited, time and browser identifier, to deliver the site and protect it from attacks. We do not analyse this data.',
        'The legal basis is our legitimate interest in running the site securely (Art. 6(1)(f) GDPR). Cloudflare is certified under the EU-U.S. and Swiss-U.S. Data Privacy Framework. [Cloudflare privacy policy](https://www.cloudflare.com/privacypolicy/)',
      ] },
      { h: 'AI model: Hugging Face', body: [
        'In “Balanced” and “Precise” mode your browser loads the image models CLIP and DINOv2 once from Hugging Face (Hugging Face, Inc., USA). Over Wi-Fi and on a computer this already happens on the start page, so the models are ready when you choose photos. Hugging Face sees your IP address and which file is loaded, never a photo. “Fast” mode makes no such request.',
        'The legal basis is our legitimate interest in providing the app’s features (Art. 6(1)(f) GDPR). [Hugging Face privacy policy](https://huggingface.co/privacy)',
      ] },
      { h: 'Storage in your browser', body: [
        'So you can continue later, Albumize stores only locally in your browser: measurements and small previews of your photos, your changes, access to folders you picked, a copy of photos picked one by one, and your language and settings. The AI models stay in the browser cache.',
        'This data never reaches us. Albumize deletes the data of photos you have not used for a year. You can delete everything at any time on the start page with “Delete saved data” or in your browser settings.',
      ] },
      { h: 'No cookies, no tracking', body: ['Albumize sets no cookies and uses no analytics, advertising or tracking services.'] },
      { h: 'Links', body: ['Links to GitHub (source code) and other sites open third-party services. Their privacy policies apply there.', 'For a photo with a GPS position, the photo view shows a link to Google Maps. Only when you click it does Google receive the position of this photo. [Google privacy policy](https://policies.google.com/privacy?hl=en)'] },
      { h: 'Your rights', body: [
        `You can request access, correction, deletion and restriction, and object to processing. As we store no personal data ourselves, this mainly concerns the data at Cloudflare and Hugging Face. Write to [${CONTACT.email}](mailto:${CONTACT.email}).`,
        'You can also complain to a supervisory authority: in Switzerland the [Federal Data Protection and Information Commissioner (FDPIC)](https://www.edoeb.admin.ch/en), in the EU the authority where you live.',
      ] },
    ],
    back: 'Back to Albumize',
    updated: `Last updated: ${UPDATED.en}`,
  },
  fr: {
    title: 'Politique de confidentialité',
    lead: 'Albumize est une application web gratuite, sans compte et sans serveur qui reçoit des photos. Tes photos restent sur ton appareil, avec une rare exception lors du partage (voir plus bas). Cette politique suit la loi fédérale suisse sur la protection des données (LPD) et le règlement général de l’UE sur la protection des données (RGPD).',
    sections: [
      { h: 'Responsable', body: [`${CONTACT.name}, Suisse. E-mail : [${CONTACT.email}](mailto:${CONTACT.email})`] },
      { h: 'Tes photos', body: ['Albumize lit et évalue tes photos uniquement dans ton navigateur. Aucune photo, aucun aperçu et aucune évaluation ne sont envoyés à nous ou à des tiers. Le navigateur ne donne à la page que les photos et dossiers que tu choisis toi-même.', 'Si tu partages sur Android des photos d’une autre app vers l’app Albumize installée, Albumize les reçoit dans ton navigateur. Seulement si tu as supprimé les données du site d’Albumize alors que l’app reste installée, le navigateur envoie les photos partagées, avec leur lieu de prise de vue, à Cloudflare. Albumize n’a pas de serveur qui les reçoit, les enregistre ou les analyse. Après avoir supprimé les données du site, ouvre Albumize une fois avant de partager à nouveau des photos.'] },
      { h: 'Hébergement : Cloudflare', body: [
        'Le site est servi par Cloudflare Pages (Cloudflare, Inc., États-Unis). Lors d’une visite, Cloudflare traite les données techniquement nécessaires, surtout ton adresse IP, l’adresse consultée, l’heure et l’identifiant du navigateur, pour livrer le site et le protéger contre les attaques. Nous n’analysons pas ces données.',
        'La base légale est notre intérêt légitime à un fonctionnement sûr (art. 6, par. 1, let. f RGPD). Cloudflare est certifiée selon le EU-U.S. et le Swiss-U.S. Data Privacy Framework. [Confidentialité chez Cloudflare](https://www.cloudflare.com/fr-fr/privacypolicy/)',
      ] },
      { h: 'Modèle d’IA : Hugging Face', body: [
        'En mode « Équilibré » et « Précis », ton navigateur charge une seule fois les modèles d’image CLIP et DINOv2 depuis Hugging Face (Hugging Face, Inc., États-Unis). En Wi-Fi et sur un ordinateur, cela se fait déjà sur la page d’accueil, pour que les modèles soient prêts quand tu choisis tes photos. Hugging Face voit alors ton adresse IP et quel fichier est chargé, jamais une photo. Le mode « Rapide » ne fait aucune requête de ce type.',
        'La base légale est notre intérêt légitime à fournir les fonctions de l’application (art. 6, par. 1, let. f RGPD). [Confidentialité chez Hugging Face](https://huggingface.co/privacy)',
      ] },
      { h: 'Stockage dans ton navigateur', body: [
        'Pour que tu puisses continuer plus tard, Albumize enregistre uniquement en local dans ton navigateur : les mesures et de petits aperçus de tes photos, tes modifications, l’accès aux dossiers choisis, une copie des photos choisies une par une, ainsi que la langue et les réglages. Les modèles d’IA restent dans le cache du navigateur.',
        'Ces données ne nous parviennent jamais. Albumize supprime lui-même les données des photos que tu n’as pas utilisées depuis un an. Tu peux tout supprimer à tout moment sur la page d’accueil avec « Supprimer les données enregistrées » ou dans les réglages de ton navigateur.',
      ] },
      { h: 'Pas de cookies, pas de suivi', body: ['Albumize ne pose aucun cookie et n’utilise aucun service de statistiques, de publicité ou de suivi.'] },
      { h: 'Liens', body: ['Les liens vers GitHub (code source) et d’autres sites ouvrent des services de tiers. Leurs politiques de confidentialité s’y appliquent.', 'Pour une photo avec une position GPS, la vue de la photo montre un lien vers Google Maps. Google ne reçoit la position de cette photo que si tu cliques sur ce lien. [Confidentialité chez Google](https://policies.google.com/privacy?hl=fr)'] },
      { h: 'Tes droits', body: [
        `Tu peux demander l’accès, la rectification, l’effacement et la limitation, et t’opposer au traitement. Comme nous ne stockons nous-mêmes aucune donnée personnelle, cela concerne surtout les données chez Cloudflare et Hugging Face. Écris à [${CONTACT.email}](mailto:${CONTACT.email}).`,
        'Tu peux aussi déposer une plainte auprès d’une autorité de contrôle : en Suisse auprès du [Préposé fédéral à la protection des données et à la transparence (PFPDT)](https://www.edoeb.admin.ch/fr), dans l’UE auprès de l’autorité de ton lieu de résidence.',
      ] },
    ],
    back: 'Retour à Albumize',
    updated: `Mise à jour : ${UPDATED.fr}`,
  },
  it: {
    title: 'Informativa sulla privacy',
    lead: 'Albumize è un’app web gratuita, senza account e senza un server che riceve foto. Le tue foto restano sul tuo dispositivo, con una rara eccezione quando le condividi (vedi sotto). Questa informativa segue la legge federale svizzera sulla protezione dei dati (LPD) e il regolamento generale UE sulla protezione dei dati (GDPR).',
    sections: [
      { h: 'Titolare', body: [`${CONTACT.name}, Svizzera. E-mail: [${CONTACT.email}](mailto:${CONTACT.email})`] },
      { h: 'Le tue foto', body: ['Albumize legge e valuta le tue foto solo nel tuo browser. Nessuna foto, anteprima o valutazione viene inviata a noi o a terzi. Il browser dà alla pagina solo le foto e le cartelle che scegli tu.', 'Se su Android condividi foto da un’altra app con l’app Albumize installata, Albumize le riceve nel tuo browser. Solo se hai cancellato i dati del sito di Albumize mentre l’app resta installata, il browser invia le foto condivise, con il luogo dello scatto, a Cloudflare. Albumize non ha un server che le riceve, le salva o le analizza. Dopo aver cancellato i dati del sito, apri Albumize una volta prima di condividere di nuovo delle foto.'] },
      { h: 'Hosting: Cloudflare', body: [
        'Il sito è fornito da Cloudflare Pages (Cloudflare, Inc., USA). Durante la visita, Cloudflare tratta i dati tecnicamente necessari, soprattutto il tuo indirizzo IP, l’indirizzo visitato, l’ora e l’identificativo del browser, per fornire il sito e proteggerlo dagli attacchi. Non analizziamo questi dati.',
        'La base giuridica è il nostro legittimo interesse a un funzionamento sicuro (art. 6, par. 1, lett. f GDPR). Cloudflare è certificata secondo l’EU-U.S. e lo Swiss-U.S. Data Privacy Framework. [Privacy presso Cloudflare](https://www.cloudflare.com/it-it/privacypolicy/)',
      ] },
      { h: 'Modello di IA: Hugging Face', body: [
        'Nelle modalità «Bilanciata» e «Precisa» il tuo browser carica una sola volta i modelli di immagine CLIP e DINOv2 da Hugging Face (Hugging Face, Inc., USA). Con il Wi-Fi e sul computer questo avviene già sulla pagina iniziale, così i modelli sono pronti quando scegli le foto. Hugging Face vede il tuo indirizzo IP e quale file viene caricato, mai una foto. La modalità «Veloce» non fa questa richiesta.',
        'La base giuridica è il nostro legittimo interesse a offrire le funzioni dell’app (art. 6, par. 1, lett. f GDPR). [Privacy presso Hugging Face](https://huggingface.co/privacy)',
      ] },
      { h: 'Memoria nel tuo browser', body: [
        'Per permetterti di continuare più tardi, Albumize salva solo in locale nel tuo browser: misure e piccole anteprime delle tue foto, le tue modifiche, l’accesso alle cartelle scelte, una copia delle foto scelte una per una, e lingua e impostazioni. I modelli di IA restano nella cache del browser.',
        'Questi dati non ci raggiungono mai. Albumize elimina da solo i dati delle foto che non usi da un anno. Puoi eliminare tutto in qualsiasi momento sulla pagina iniziale con «Elimina i dati salvati» o nelle impostazioni del browser.',
      ] },
      { h: 'Niente cookie, niente tracciamento', body: ['Albumize non imposta cookie e non usa servizi di statistica, pubblicità o tracciamento.'] },
      { h: 'Link', body: ['I link a GitHub (codice sorgente) e ad altri siti aprono servizi di terzi. Lì valgono le loro informative sulla privacy.', 'Per una foto con posizione GPS, la vista della foto mostra un link a Google Maps. Google riceve la posizione di questa foto solo se clicchi sul link. [Privacy presso Google](https://policies.google.com/privacy?hl=it)'] },
      { h: 'I tuoi diritti', body: [
        `Puoi chiedere accesso, rettifica, cancellazione e limitazione, e opporti al trattamento. Poiché noi non salviamo dati personali, questo riguarda soprattutto i dati presso Cloudflare e Hugging Face. Scrivi a [${CONTACT.email}](mailto:${CONTACT.email}).`,
        'Puoi anche presentare un reclamo a un’autorità di controllo: in Svizzera all’[Incaricato federale della protezione dei dati e della trasparenza (IFPDT)](https://www.edoeb.admin.ch/it), nell’UE all’autorità del tuo luogo di residenza.',
      ] },
    ],
    back: 'Torna ad Albumize',
    updated: `Aggiornato il ${UPDATED.it}`,
  },
  es: {
    title: 'Política de privacidad',
    lead: 'Albumize es una aplicación web gratuita, sin cuenta y sin un servidor que reciba fotos. Tus fotos se quedan en tu dispositivo, con una rara excepción al compartir (ver abajo). Esta política sigue la Ley Federal suiza de Protección de Datos (LPD) y el Reglamento General de Protección de Datos de la UE (RGPD).',
    sections: [
      { h: 'Responsable', body: [`${CONTACT.name}, Suiza. Correo: [${CONTACT.email}](mailto:${CONTACT.email})`] },
      { h: 'Tus fotos', body: ['Albumize lee y valora tus fotos solo en tu navegador. No se envían fotos, miniaturas ni valoraciones a nosotros ni a terceros. El navegador solo da a la página las fotos y carpetas que tú eliges.', 'Si en Android compartes fotos de otra app con la app Albumize instalada, Albumize las recibe en tu navegador. Solo si has borrado los datos del sitio de Albumize y la app sigue instalada, el navegador envía las fotos compartidas, con su ubicación, a Cloudflare. Albumize no tiene un servidor que las reciba, guarde o analice. Después de borrar los datos del sitio, abre Albumize una vez antes de volver a compartir fotos.'] },
      { h: 'Alojamiento: Cloudflare', body: [
        'El sitio lo sirve Cloudflare Pages (Cloudflare, Inc., EE. UU.). Al visitarlo, Cloudflare trata datos técnicamente necesarios, sobre todo tu dirección IP, la dirección visitada, la hora y el identificador del navegador, para entregar el sitio y protegerlo de ataques. No analizamos estos datos.',
        'La base jurídica es nuestro interés legítimo en un funcionamiento seguro (art. 6.1.f RGPD). Cloudflare está certificada según el EU-U.S. y el Swiss-U.S. Data Privacy Framework. [Privacidad en Cloudflare](https://www.cloudflare.com/es-es/privacypolicy/)',
      ] },
      { h: 'Modelo de IA: Hugging Face', body: [
        'En los modos «Equilibrado» y «Preciso», tu navegador carga una sola vez los modelos de imagen CLIP y DINOv2 desde Hugging Face (Hugging Face, Inc., EE. UU.). Con wifi y en un ordenador, esto ocurre ya en la página de inicio, para que los modelos estén listos cuando elijas las fotos. Hugging Face ve tu dirección IP y qué archivo se carga, nunca una foto. El modo «Rápido» no hace esta petición.',
        'La base jurídica es nuestro interés legítimo en ofrecer las funciones de la aplicación (art. 6.1.f RGPD). [Privacidad en Hugging Face](https://huggingface.co/privacy)',
      ] },
      { h: 'Almacenamiento en tu navegador', body: [
        'Para que puedas continuar más tarde, Albumize guarda solo de forma local en tu navegador: medidas y pequeñas miniaturas de tus fotos, tus cambios, el acceso a las carpetas elegidas, una copia de las fotos elegidas una a una, y el idioma y los ajustes. Los modelos de IA quedan en la caché del navegador.',
        'Estos datos nunca nos llegan. Albumize borra por sí mismo los datos de las fotos que no usas desde hace un año. Puedes borrarlo todo en cualquier momento en la página de inicio con «Borrar datos guardados» o en los ajustes de tu navegador.',
      ] },
      { h: 'Sin cookies, sin seguimiento', body: ['Albumize no usa cookies ni servicios de estadísticas, publicidad o seguimiento.'] },
      { h: 'Enlaces', body: ['Los enlaces a GitHub (código fuente) y a otros sitios abren servicios de terceros. Allí se aplican sus políticas de privacidad.', 'Para una foto con posición GPS, la vista de la foto muestra un enlace a Google Maps. Google solo recibe la posición de esta foto si haces clic en el enlace. [Privacidad en Google](https://policies.google.com/privacy?hl=es)'] },
      { h: 'Tus derechos', body: [
        `Puedes solicitar el acceso, la rectificación, la supresión y la limitación, y oponerte al tratamiento. Como nosotros no guardamos datos personales, esto afecta sobre todo a los datos en Cloudflare y Hugging Face. Escribe a [${CONTACT.email}](mailto:${CONTACT.email}).`,
        'También puedes reclamar ante una autoridad de control: en Suiza ante el [Comisionado Federal de Protección de Datos y Transparencia (FDPIC)](https://www.edoeb.admin.ch/en), en la UE ante la autoridad de tu lugar de residencia.',
      ] },
    ],
    back: 'Volver a Albumize',
    updated: `Última actualización: ${UPDATED.es}`,
  },
}

export function policyPage(lang: PolicyLang): string {
  const t = TEXT[lang]
  // Back to the root from datenschutz/ (one level) or en/privacy/ (two levels).
  const root = '../'.repeat(POLICY_PATH[lang].split('/').filter(Boolean).length)
  const others = LANGUAGES.filter((l) => l.code !== lang)
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(t.title)} · Albumize</title>
<meta name="description" content="${esc(t.lead)}" />
<link rel="canonical" href="${POLICY_URL[lang]}" />
${LANG_CODES.map((l) => `<link rel="alternate" hreflang="${l}" href="${POLICY_URL[l]}" />`).join('\n')}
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
<nav><a href="${root}${PAGE_PATH[lang]}">← ${esc(t.back)}</a><span>${others.map((o) => `<a href="${root}${POLICY_PATH[o.code]}" hreflang="${o.code}" lang="${o.code}">${esc(o.name)}</a>`).join('')}</span></nav>
<h1>${esc(t.title)}</h1>
<p class="lead">${esc(t.lead)}</p>
${t.sections.map((s) => `<h2>${esc(s.h)}</h2>\n${s.body.map((b) => `<p>${rich(b)}</p>`).join('\n')}`).join('\n')}
<p class="small">${esc(t.updated)}</p>
</main>
</body>
</html>
`
}
