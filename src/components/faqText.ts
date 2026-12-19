/**
 * FAQ answers are plain text with a tiny bit of structure: blank lines between paragraphs, lines starting with "- " as a
 * list and **bold**. No HTML is ever taken from the text.
 */
export type Block = { list: false; text: string } | { list: true; items: string[] }

export function blocks(answer: string): Block[] {
  return answer.split(/\n\s*\n/).map((b) => {
    const lines = b.split('\n').map((l) => l.trim()).filter(Boolean)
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
  .map((b) => (b.list ? b.items.map((i) => `• ${i}`).join('\n') : b.text).replaceAll('**', '').replace(LINK, '$1'))
  .join('\n')
