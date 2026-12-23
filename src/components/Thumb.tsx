import { useEffect, useRef, useState } from 'react'
import type { Photo } from '../analysis/types'
import { useThumbUrl } from '../thumbs'
import { trackOnScreen } from './onScreen'

/** Photos at the start of a view that show at once: more than one screen on a large monitor. */
const EAGER = 80

/**
 * A photo's thumbnail in a grid, on the page only near the window (see Cards.tsx). `index` is its place in the view: the
 * first ones are drawn as soon as they are loaded, so they do not pop in after the page.
 */
export function Thumb({ photo, index }: { photo: Photo; index: number }) {
  const ref = useRef<HTMLImageElement>(null)
  // Only the place when the photo first shows counts: a photo that moves down later keeps its picture.
  const [eager] = useState(index < EAGER)
  // Again once its file can be opened: a photo from storage shows before.
  const opens = !!(photo.file || photo.source)
  useEffect(() => (ref.current && opens ? trackOnScreen(ref.current, photo) : undefined), [photo, opens])
  return <img ref={ref} fetchPriority={eager ? 'high' : undefined} decoding={eager ? 'sync' : undefined} src={useThumbUrl(photo)} alt="" />
}
