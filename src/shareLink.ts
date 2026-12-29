/** Opens the system share sheet with the link, or copies the link where there is none. */
export async function shareLink(data: ShareData & { url: string }): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  try {
    if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
      await navigator.share(data)
      return 'shared'
    }
    await navigator.clipboard.writeText(data.url)
    return 'copied'
  } catch (e) {
    return (e as Error).name === 'AbortError' ? 'cancelled' : 'failed'
  }
}
