/** The author's other apps, linked in the footer. Lesenest has one address for all languages. */
export const LESENEST_URL = 'https://lesenest.pages.dev/'
/** ArtGrader has a page in German, English, French and Italian; other languages get English. */
const ARTGRADER_LANGS = ['de', 'en', 'fr', 'it']
export const artgraderUrl = (lang: string) => {
  const l = lang.slice(0, 2)
  return `https://oliverchristen.github.io/ArtGrader/${ARTGRADER_LANGS.includes(l) ? l : 'en'}/`
}
