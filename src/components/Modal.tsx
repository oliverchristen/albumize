import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  children: ReactNode
  /** Escape or a click beside the dialog. */
  onCancel(): void
}

/** A modal dialog above the page: it never changes the page's layout. Focus stays inside while it is open. */
export function Modal({ title, children, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={ref} className="modal" aria-label={title}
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
