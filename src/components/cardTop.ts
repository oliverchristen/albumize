type Locate = (id: number) => number | undefined

let locate: Locate | undefined

/** Set by the list of photos on the page (see Cards.tsx); returns the function that takes it back. */
export function setCardTop(fn: Locate): () => void {
  locate = fn
  return () => { if (locate === fn) locate = undefined }
}

/** Where the card of a photo is now, from the top of the window (px), also while it is not on the page; undefined when the view does not show it. */
export const cardTop = (id: number) => locate?.(id)
