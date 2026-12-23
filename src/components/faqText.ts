/**
 * FAQ answers are plain text with a tiny bit of structure: blank lines between paragraphs, lines starting with "- " as a
 * list, lines starting with "1. " as numbered steps and **bold**. No HTML is ever taken from the text.
 */
export type Block = { list: false; text: string } | { list: true; ordered?: true; items: string[] }

const STEP = /^\d+\. /

export function blocks(answer: string): Block[] {
  return answer.split(/\n\s*\n/).map((b) => {
    const lines = b.split('\n').map((l) => l.trim()).filter(Boolean)
    if (lines.every((l) => STEP.test(l))) return { list: true as const, ordered: true as const, items: lines.map((l) => l.replace(STEP, '')) }
    return lines.every((l) => l.startsWith('- '))
      ? { list: true as const, items: lines.map((l) => l.slice(2)) }
      : { list: false as const, text: lines.join(' ') }
  })
}

/** Links: [label](address), only to this site (relative) or https. */
export const LINK = /\[([^\]]+)\]\(((?:https:\/\/|mailto:|[a-z][a-z/-]*\/)[^)\s]*)\)/g

/** Splits **bold** parts: odd entries are bold. */
export const boldParts = (s: string) => s.split('**')

/** The answer as plain text, for search and structured data. */
export const plain = (answer: string) => blocks(answer)
  .map((b) => (b.list ? b.items.map((it, i) => `${b.ordered ? `${i + 1}.` : '•'} ${it}`).join('\n') : b.text).replaceAll('**', '').replace(LINK, '$1'))
  .join('\n')
