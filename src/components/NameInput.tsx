import { useRef, useState, type InputHTMLAttributes } from 'react'

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: string
  /** The new name, trimmed; '' when the user emptied the field. */
  onCommit(name: string): void
}

/**
 * A text field for a name that takes the new name when the user leaves it or presses Enter; Escape keeps the old one.
 * While typing, the name elsewhere stays as it is: an empty field does not fall back to the suggested name.
 */
export function NameInput({ value, onCommit, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  const cancel = useRef(false)
  const commit = () => {
    const name = draft?.trim()
    if (!cancel.current && name !== undefined && name !== value) onCommit(name)
    cancel.current = false
    setDraft(null)
  }
  return (
    <input
      type="text" maxLength={80} enterKeyHint="done" {...rest}
      value={draft ?? value}
      onFocus={(e) => { setDraft(value); e.currentTarget.select() }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') cancel.current = true
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
      }}
    />
  )
}
