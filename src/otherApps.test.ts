import { describe, expect, it } from 'vitest'
import { artgraderUrl } from './otherApps'

describe('artgraderUrl', () => {
  it('links the page in the language of the app, English where ArtGrader has none', () => {
    expect(artgraderUrl('de')).toBe('https://oliverchristen.github.io/ArtGrader/de/')
    expect(artgraderUrl('fr')).toBe('https://oliverchristen.github.io/ArtGrader/fr/')
    expect(artgraderUrl('it-CH')).toBe('https://oliverchristen.github.io/ArtGrader/it/')
    expect(artgraderUrl('es')).toBe('https://oliverchristen.github.io/ArtGrader/en/')
  })
})
