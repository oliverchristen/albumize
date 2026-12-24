/** A copy scaled to length 1, so the dot product of two is their cosine similarity. */
export function normalise(raw: ArrayLike<number>): Float32Array {
  const v = Float32Array.from(raw)
  let n = 0
  for (const x of v) n += x * x
  n = Math.sqrt(n) || 1
  for (let i = 0; i < v.length; i++) v[i] /= n
  return v
}
