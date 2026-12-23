/**
 * Lets the page handle clicks and draw before long work goes on. Not `setTimeout`: browsers slow it down to once a
 * second in a hidden tab.
 */
export const nextTask = () => new Promise<void>((resolve) => {
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = () => { port1.close(); resolve() }
  port2.postMessage(null)
})
