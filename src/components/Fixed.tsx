import type { ReactNode } from 'react'

/**
 * Shows `children` in a place as tall as the tallest of `sizes`: all texts that can stand there lie in it, unseen. So
 * the place keeps its height whatever text comes, and it is no taller than the language and width on screen need.
 */
export function Fixed({ className, sizes, children }: { className?: string; sizes: ReactNode[]; children: ReactNode }) {
  return (
    <p className={`fixed ${className ?? ''}`}>
      {sizes.map((s, i) => <span key={i} className="sizer" aria-hidden>{s}</span>)}
      <span>{children}</span>
    </p>
  )
}
