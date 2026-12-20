import { describe, expect, it } from 'vitest'
import { LANG_CODES } from '../languages'
import de from './de.json'
import en from './en.json'
import es from './es.json'
import fr from './fr.json'
import itTexts from './it.json'

const texts: Record<string, unknown> = { de, en, fr, it: itTexts, es }

/** Every text as path → value; plural forms (_one, _many …) count as one key. */
function flat(o: unknown, path = '', out = new Map<string, string[]>()): Map<string, string[]> {
  if (typeof o === 'string') {
    const key = path.replace(/_(zero|one|two|few|many|other)$/, '')
    out.set(key, [...(out.get(key) ?? []), o])
  } else if (Array.isArray(o)) o.forEach((v, i) => flat(v, `${path}[${i}]`, out))
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) flat(v, path ? `${path}.${k}` : k, out)
  return out
}
const placeholders = (values: string[]) => [...new Set(values.flatMap((v) => v.match(/\{\{\w+\}\}/g) ?? []))].sort()
const links = (values: string[]) => values.flatMap((v) => [...v.matchAll(/\]\((https:[^)]+|mailto:[^)]+)\)/g)].map((m) => m[1])).sort()

describe('translations', () => {
  const base = flat(de)
  for (const lang of LANG_CODES.filter((l) => l !== 'de')) {
    const other = flat(texts[lang])
    it(`${lang} has the same texts as German`, () => expect([...other.keys()].sort()).toEqual([...base.keys()].sort()))
    it(`${lang} keeps every placeholder and outside link`, () => {
      for (const [key, values] of base) {
        expect(placeholders(other.get(key) ?? []), key).toEqual(placeholders(values))
        expect(links(other.get(key) ?? []), key).toEqual(links(values))
      }
    })
    it(`${lang} has every plural form`, () => {
      const forms = new Intl.PluralRules(lang).resolvedOptions().pluralCategories
      const json = JSON.stringify(texts[lang])
      for (const m of json.matchAll(/"(\w+)_other"/g)) for (const f of forms) expect(json, `${m[1]}_${f}`).toContain(`"${m[1]}_${f}"`)
    })
  }
})
