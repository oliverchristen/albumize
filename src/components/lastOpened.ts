/** When a folder was last opened, as "yesterday" or "3 days ago", a date after a month; '' for today. */
export function lastOpened(opened: number, lang: string, now = Date.now()): string {
  const day = (t: number) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000 }
  const days = day(now) - day(opened)
  if (days <= 0) return ''
  if (days > 30) return new Date(opened).toLocaleDateString(lang)
  return new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(-days, 'day')
}
