/**
 * A name for the album from the capture dates of its photos, e.g. "12. Juli 2026", "12.–19. Juli 2026" or
 * "Juni–August 2026"; '' without dates. A few photos with a wrong date (camera clock not set) do not widen the range.
 */
export function suggestName(times: number[], lang: string): string {
  if (!times.length) return ''
  const sorted = [...times].sort((a, b) => a - b)
  const cut = Math.floor(sorted.length * 0.02)
  const from = new Date(sorted[cut]), to = new Date(sorted[sorted.length - 1 - cut])
  const long = to.getTime() - from.getTime() > 31 * 86_400_000
  const format = new Intl.DateTimeFormat(lang, long ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long', year: 'numeric' })
  return format.formatRange(from, to)
}
