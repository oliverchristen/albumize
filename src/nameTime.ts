/** Date, and time if there is one, as phones and messengers write them: 20240714_183005, 2024-07-14 at 6.30.05 PM … */
const NAME_DATE = /(?<!\d)((?:19|20)\d\d)([-_.]?)(0[1-9]|1[0-2])\2(0[1-9]|[12]\d|3[01])(?!\d)(?:(?:[-_.T\s]| [\p{L} ]{1,9} )([01]?\d|2[0-3])([-_.:]?)([0-5]\d)\6([0-5]\d)(?:\s([AP])M)?)?/u

/**
 * The capture time told by a photo's file name, local time in ms, or null without a date. A name with a date only
 * (WhatsApp: IMG-20240714-WA0003.jpg) gets the time of the file if that is from the same day, else the end of the day.
 */
export function nameTime(name: string, fileTime: number): number | null {
  // Only the file's own name: a folder's date tells when a trip began.
  const m = NAME_DATE.exec(name.slice(name.lastIndexOf('/') + 1))
  if (!m) return null
  const [, y, , mo, d, h, , mi, s, half] = m
  const day = new Date(+y, +mo - 1, +d)
  // A date that does not exist, such as 31 February.
  if (day.getDate() !== +d) return null
  if (h !== undefined) return new Date(+y, +mo - 1, +d, half ? (+h % 12) + (half === 'P' ? 12 : 0) : +h, +mi, +s).getTime()
  return new Date(fileTime).toDateString() === day.toDateString() ? fileTime : new Date(+y, +mo - 1, +d, 23, 59, 59).getTime()
}
