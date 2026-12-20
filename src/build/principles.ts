/**
 * The author's principles for Albumize and the other tools in the footer, as static pages, one per language (see PRINCIPLES_PATH):
 * /grundsaetze/ in German, /en/principles/ in English and so on.
 */
import { LANG_CODES, PRINCIPLES_PATH, type Lang } from '../languages.ts'
import { CONTACT } from './privacy.ts'
import { SITE_URL } from './seo.ts'
import { staticPage, type PageText } from './staticPage.ts'

export { PRINCIPLES_PATH }
export const PRINCIPLES_URL = Object.fromEntries(LANG_CODES.map((l) => [l, SITE_URL + PRINCIPLES_PATH[l]])) as Record<Lang, string>

const UPDATED: Record<Lang, string> = { de: '20. Dezember 2026', en: '20 December 2026', fr: '20 décembre 2026', it: '20 dicembre 2026', es: '20 de diciembre de 2026' }
const mail = `[${CONTACT.email}](mailto:${CONTACT.email})`

const TEXT: Record<Lang, PageText> = {
  de: {
    title: 'Grundsätze',
    lead: 'Albumize und meine anderen Tools sind gratis, Open Source und mit Fokus auf den Schutz deiner Daten gebaut. Hier steht, wonach ich mich dabei richte.',
    sections: [
      { h: 'Wer dahinter steht', body: ['Ich bin Oliver Christen. Ich entwickle die Tools in meiner Freizeit und mit Hilfe von KI. Ich habe keine finanziellen Interessen daran.'] },
      { h: 'Gratis, auch in Zukunft', body: [
        'Die Tools sind gratis, und ich möchte sie auch in Zukunft nicht kostenpflichtig machen. Sie sollen ein Dienst an der Gesellschaft sein. Auch Menschen mit wenig Geld sollen gute Tools nutzen können.',
        'Vielleicht ermögliche ich später freiwillige Spenden, aber nur, wenn sich die Tools als nützlich erweisen. Niemand soll sich gedrängt fühlen.',
      ] },
      { h: 'Zeit sparen, nicht verschwenden', body: ['Die Tools sollen konkrete Probleme lösen und Dinge einfacher machen. Sie sollen dir Zeit sparen, nicht Zeit kosten, und sie sollen nicht süchtig machen.'] },
      { h: 'Keine Werbung, kein Tracking', body: [
        'Die Tools bleiben werbefrei und verfolgen nicht, was du tust. Darum braucht es auch keinen Cookie-Banner.',
        'Heute erhebt Albumize keine Statistiken. Vielleicht messe ich später technische Werte, zum Beispiel Ladezeiten oder Fehler, um die Tools zu verbessern. Dann nur ohne Rückschluss auf dich, und es steht vorher in der [Datenschutzerklärung](/datenschutz/).',
      ] },
      { h: 'Gesetz und Ethik', body: [`Nach bestem Wissen halten sich die Tools an die Gesetze und sind ethisch unbedenklich. Sie sollen niemandem schaden. Fällt dir etwas auf, schreib mir: ${mail}`] },
      { h: 'Wenn dir Albumize gefällt', body: ['Empfiehl es weiter. Das hilft mehr als alles andere.'] },
    ],
    back: 'Zurück zu Albumize',
    updated: `Stand: ${UPDATED.de}`,
  },
  en: {
    title: 'Principles',
    lead: 'Albumize and my other tools are free, open source and built with a focus on protecting your data. This page says what guides me.',
    sections: [
      { h: 'Who is behind it', body: ['I am Oliver Christen. I build the tools in my free time, with the help of AI. I have no financial interest in them.'] },
      { h: 'Free, also in the future', body: [
        'The tools are free, and I do not plan to charge for them in the future. They are meant as a service to society. People with little money should be able to use good tools too.',
        'Maybe I will later make voluntary donations possible, but only if the tools prove useful. Nobody should feel pushed.',
      ] },
      { h: 'Save time, do not waste it', body: ['The tools should solve real problems and make things easier. They should save you time, not cost you time, and they should not be addictive.'] },
      { h: 'No ads, no tracking', body: [
        'The tools stay free of ads and do not follow what you do. That is also why no cookie banner is needed.',
        'Today Albumize collects no statistics. Maybe I will later measure technical values, for example load times or errors, to improve the tools. If so, only without any link to you, and the [privacy policy](/en/privacy/) will say so first.',
      ] },
      { h: 'Law and ethics', body: [`To the best of my knowledge, the tools follow the law and are ethically sound. They should harm nobody. If you notice something, write to me: ${mail}`] },
      { h: 'If you like Albumize', body: ['Tell others about it. That helps more than anything else.'] },
    ],
    back: 'Back to Albumize',
    updated: `Last updated: ${UPDATED.en}`,
  },
  fr: {
    title: 'Principes',
    lead: 'Albumize et mes autres outils sont gratuits, open source et conçus pour protéger tes données. Voici ce qui me guide.',
    sections: [
      { h: 'Qui est derrière', body: ['Je suis Oliver Christen. Je développe les outils pendant mon temps libre, avec l’aide de l’IA. Je n’ai aucun intérêt financier.'] },
      { h: 'Gratuits, aussi à l’avenir', body: [
        'Les outils sont gratuits, et je ne veux pas les rendre payants à l’avenir. Ils doivent être un service à la société. Les personnes qui ont peu d’argent doivent aussi pouvoir utiliser de bons outils.',
        'Peut-être que je permettrai plus tard des dons volontaires, mais seulement si les outils se montrent utiles. Personne ne doit ressentir de pression.',
      ] },
      { h: 'Gagner du temps, pas en perdre', body: ['Les outils doivent résoudre des problèmes concrets et rendre les choses plus simples. Ils doivent te faire gagner du temps, pas t’en faire perdre, et ne pas rendre dépendant.'] },
      { h: 'Pas de publicité, pas de suivi', body: [
        'Les outils restent sans publicité et ne suivent pas ce que tu fais. C’est aussi pourquoi aucune bannière de cookies n’est nécessaire.',
        'Aujourd’hui, Albumize ne collecte aucune statistique. Peut-être que je mesurerai plus tard des valeurs techniques, par exemple des temps de chargement ou des erreurs, pour améliorer les outils. Si c’est le cas, seulement sans lien avec toi, et la [politique de confidentialité](/fr/confidentialite/) le dira d’abord.',
      ] },
      { h: 'Loi et éthique', body: [`À ma connaissance, les outils respectent la loi et ne posent pas de problème éthique. Ils ne doivent nuire à personne. Si tu remarques quelque chose, écris-moi : ${mail}`] },
      { h: 'Si Albumize te plaît', body: ['Parles-en autour de toi. C’est ce qui aide le plus.'] },
    ],
    back: 'Retour à Albumize',
    updated: `Mise à jour : ${UPDATED.fr}`,
  },
  it: {
    title: 'Principi',
    lead: 'Albumize e i miei altri strumenti sono gratuiti, open source e pensati per proteggere i tuoi dati. Qui trovi ciò che mi guida.',
    sections: [
      { h: 'Chi c’è dietro', body: ['Sono Oliver Christen. Sviluppo gli strumenti nel mio tempo libero, con l’aiuto dell’IA. Non ho interessi finanziari.'] },
      { h: 'Gratuiti, anche in futuro', body: [
        'Gli strumenti sono gratuiti e non voglio renderli a pagamento in futuro. Devono essere un servizio alla società. Anche chi ha pochi soldi deve poter usare buoni strumenti.',
        'Forse più avanti renderò possibili donazioni volontarie, ma solo se gli strumenti si dimostrano utili. Nessuno deve sentire pressioni.',
      ] },
      { h: 'Risparmiare tempo, non sprecarlo', body: ['Gli strumenti devono risolvere problemi concreti e rendere le cose più semplici. Devono farti risparmiare tempo, non fartelo perdere, e non devono creare dipendenza.'] },
      { h: 'Niente pubblicità, niente tracciamento', body: [
        'Gli strumenti restano senza pubblicità e non seguono ciò che fai. Per questo non serve nemmeno un banner dei cookie.',
        'Oggi Albumize non raccoglie statistiche. Forse più avanti misurerò valori tecnici, per esempio tempi di caricamento o errori, per migliorare gli strumenti. In quel caso solo senza alcun legame con te, e l’[informativa sulla privacy](/it/privacy/) lo dirà prima.',
      ] },
      { h: 'Legge ed etica', body: [`Per quanto ne so, gli strumenti rispettano la legge e sono eticamente corretti. Non devono nuocere a nessuno. Se noti qualcosa, scrivimi: ${mail}`] },
      { h: 'Se Albumize ti piace', body: ['Consiglialo ad altri. È l’aiuto più grande.'] },
    ],
    back: 'Torna ad Albumize',
    updated: `Aggiornato il ${UPDATED.it}`,
  },
  es: {
    title: 'Principios',
    lead: 'Albumize y mis otras herramientas son gratuitas, de código abierto y pensadas para proteger tus datos. Aquí explico lo que me guía.',
    sections: [
      { h: 'Quién está detrás', body: ['Soy Oliver Christen. Desarrollo las herramientas en mi tiempo libre, con ayuda de la IA. No tengo intereses económicos.'] },
      { h: 'Gratis, también en el futuro', body: [
        'Las herramientas son gratuitas y no quiero que sean de pago en el futuro. Quieren ser un servicio a la sociedad. También las personas con poco dinero deben poder usar buenas herramientas.',
        'Quizá más adelante haga posibles donaciones voluntarias, pero solo si las herramientas resultan útiles. Nadie debe sentir ninguna presión.',
      ] },
      { h: 'Ahorrar tiempo, no perderlo', body: ['Las herramientas deben resolver problemas concretos y hacer las cosas más fáciles. Deben ahorrarte tiempo, no hacértelo perder, y no deben crear adicción.'] },
      { h: 'Sin publicidad, sin seguimiento', body: [
        'Las herramientas seguirán sin publicidad y no siguen lo que haces. Por eso tampoco hace falta un aviso de cookies.',
        'Hoy Albumize no recoge estadísticas. Quizá más adelante mida valores técnicos, por ejemplo tiempos de carga o errores, para mejorar las herramientas. En ese caso, solo sin ninguna relación contigo, y la [política de privacidad](/es/privacidad/) lo dirá antes.',
      ] },
      { h: 'Ley y ética', body: [`Según mi leal saber y entender, las herramientas cumplen la ley y son éticamente correctas. No deben hacer daño a nadie. Si notas algo, escríbeme: ${mail}`] },
      { h: 'Si te gusta Albumize', body: ['Recomiéndalo. Es lo que más ayuda.'] },
    ],
    back: 'Volver a Albumize',
    updated: `Última actualización: ${UPDATED.es}`,
  },
}

export const principlesPage = (lang: Lang): string => staticPage(lang, TEXT[lang], PRINCIPLES_PATH, PRINCIPLES_URL)
