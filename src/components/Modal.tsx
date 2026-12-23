import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  children: ReactNode
  className?: string
  /** Escape or a click beside the dialog. */
  onCancel(): void
}

/** A modal dialog above the page: it never changes the page's layout. Focus stays inside while it is open. */
export function Modal({ title, children, className = '', onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    const opener = document.activeElement
    if (d && !d.open) d.showModal()
    return () => {
      d?.close()
      // The browser gives the focus back only to a dialog that is still on the page; here it is gone already.
      if (document.activeElement && document.activeElement !== document.body) return
      const back = opener instanceof HTMLElement && opener.isConnected ? opener : null
      // An entry of a closed menu cannot take the focus, its menu button can.
      const target = back?.closest('details:not([open])')?.querySelector('summary') ?? back
      if (target && target !== document.body) target.focus({ preventScroll: true })
      else document.querySelector('main')?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref} className={`modal ${className}`} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onCancel() }}
      onClick={(e) => { if (e.target === e.currentTarget) onCancel() }}
    >
      <div className="modal-body">
        <b>{title}</b>
        {children}
      </div>
    </dialog>
  )
}
