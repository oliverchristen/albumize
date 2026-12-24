// Small surprises in the overview. Which words start them, and the camera flash with the photos as instant pictures.
import type { Lang } from '../languages'
import { scrollToId } from '../stickyHeader'
import { isTouch } from './media'

/** What people say for a photo, on top of "cheese", which everyone knows. */
const SAY: Record<Lang, string[]> = { de: ['spaghetti'], en: [], fr: ['ouistiti'], it: [], es: ['patata'] }
const FOOD: Record<Lang, string[]> = {
  de: ['essen', 'food'],
  en: ['food'],
  fr: ['nourriture', 'repas'],
  it: ['cibo'],
  es: ['comida'],
}

const word = (text: string) => text.normalize('NFC').trim().toLowerCase().replace(/[\s!.…]+$/, '')
export const isCheese = (text: string, lang: Lang) => word(text) === 'cheese' || SAY[lang].includes(word(text))
export const isFood = (text: string, lang: Lang) => FOOD[lang].includes(word(text))

/** The texts for step after step past the last photo; the last one stays. */
const PAST_END = ['viewer.last', 'viewer.lastReally', 'viewer.lastNothing', 'viewer.lastDuck']
export const pastEndText = (step: number) => PAST_END[Math.min(step, PAST_END.length) - 1]

/** How long (ms) the photos stay instant pictures, and how long they take to turn back. */
export const CHEESE_MS = 5000
const BACK_MS = 400

/**
 * A camera flash, then the photos in the window drop in as instant pictures. Only those: an album has thousands. All of
 * it lies over the page or is a transform, so nothing moves. Returns the function that ends it at once.
 */
export function playCheese(box: HTMLElement): () => void {
  // The keyboard of a phone would cover the photos.
  if (isTouch() && document.activeElement instanceof HTMLElement) document.activeElement.blur()
  const flash = document.createElement('div')
  flash.className = 'cheese-flash'
  flash.setAttribute('aria-hidden', 'true')
  document.body.append(flash)
  // On phones the photos start below the fold: go to them, unseen behind the flash.
  const list = box.querySelector('.cards')
  if (list && list.getBoundingClientRect().top > innerHeight / 2) scrollToId('views', 'instant')
  let cards: HTMLElement[] = []
  const mark = (state: string) => { for (const c of cards) c.dataset.polaroid = state }
  // One frame later: the end of a search before has put other photos on the page.
  const frame = requestAnimationFrame(() => {
    cards = [...box.querySelectorAll<HTMLElement>('.photo')].filter((c) => {
      const r = c.getBoundingClientRect()
      return r.bottom > 0 && r.top < innerHeight
    })
    for (const c of cards) {
      c.style.setProperty('--tilt', `${(Math.random() * 10 - 5).toFixed(1)}deg`)
      c.style.setProperty('--wait', `${Math.round(Math.random() * 500)}ms`)
    }
    mark('in')
  })
  const back = setTimeout(() => mark('out'), CHEESE_MS)
  const end = () => {
    cancelAnimationFrame(frame)
    clearTimeout(back)
    clearTimeout(over)
    flash.remove()
    for (const c of cards) {
      delete c.dataset.polaroid
      c.style.removeProperty('--tilt')
      c.style.removeProperty('--wait')
    }
  }
  const over = setTimeout(end, CHEESE_MS + BACK_MS)
  return end
}
