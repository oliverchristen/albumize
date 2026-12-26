/** The latest July that is over, as an example of a month to search for: "Juli 2026". */
export function exampleMonth(lang: string, now = new Date()): string {
  const year = now.getMonth() > 6 ? now.getFullYear() : now.getFullYear() - 1
  // Month and year apart: Spanish would join them to "julio de 2026".
  return `${new Date(year, 6, 1).toLocaleDateString(lang, { month: 'long' })} ${year}`
}
