import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { pageUrl } from '../i18n'
import { filterFaq, questionHash, type Group } from './faqFilter'
import { blocks, boldParts, LINK } from './faqText'
import { isTouch } from './media'
import { Modal } from './Modal'

interface Props {
  /** In a dialog, which has the title already. */
  dialog?: boolean
  /** In a dialog: the question to show open. */
  question?: string
}

export function Faq({ dialog = false, question }: Props) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const groups = filterFaq(t('faq.groups', { returnObjects: true }) as Group[], query)
  const searching = query.trim() !== ''
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    if (question) section.current?.querySelector(`[data-question="${question}"]`)?.scrollIntoView({ block: 'start' })
  }, [question])
  return (
    <section className="faq" id={dialog ? undefined : 'faq'} tabIndex={dialog ? undefined : -1} ref={section}>
      {!dialog && <h2>{t('faq.title')}</h2>}
      <input type="search" className="faq-search" placeholder={t('faq.search')} aria-label={t('faq.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
      {groups.map((g) => (
        <div key={g.title} className="faq-group">
          <h3>{g.title}</h3>
          {g.items.map((i) => (
            // While searching, the hits open so the answer is visible at once.
            // In a dialog without an id: the start page behind it can have the same question.
            <details key={i.q + (searching ? ' open' : '')} id={dialog ? undefined : `faq-${i.id}`} data-question={i.id} open={searching || i.id === question}>
              <summary>{i.q}</summary>
              <Answer text={i.a} />
              <CopyLink id={i.id} />
            </details>
          ))}
        </div>
      ))}
      {!groups.length && <p className="hint" role="status">{t('faq.none')}</p>}
    </section>
  )
}

/** Copies the address of one question. The button says how it went: a note on the page would lie behind the dialog. */
function CopyLink({ id }: { id: string }) {
  const { t } = useTranslation()
  const [state, setState] = useState<'copy' | 'copied' | 'copyFailed'>('copy')
  useEffect(() => {
    if (state === 'copy') return
    const h = setTimeout(() => setState('copy'), 2500)
    return () => clearTimeout(h)
  }, [state])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pageUrl() + questionHash(id))
      setState('copied')
    } catch {
      setState('copyFailed')
    }
  }
  return (
    <button type="button" className="copy-link fixed" aria-live="polite" onClick={() => void copy()}>
      {(['copy', 'copied', 'copyFailed'] as const).map((s) => <span key={s} className="sizer" aria-hidden>{t(`faq.${s}`)}</span>)}
      <span>{t(`faq.${state}`)}</span>
    </button>
  )
}

/** The FAQ above the open photos. Its size stays the same whatever the search finds. */
export function FaqDialog({ question, onClose }: { question?: string; onClose(): void }) {
  const { t } = useTranslation()
  // On touch screens the search field must not take the focus: the keyboard would cover half of the questions.
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const target = question || isTouch() ? list.current : list.current?.querySelector('input')
    target?.setAttribute('autofocus', '')
  }, [question])
  return (
    <Modal title={t('faq.title')} className="faq-dialog" onCancel={onClose}>
      <div className="faq-scroll" ref={list} tabIndex={-1}><Faq dialog question={question} /></div>
      <div className="confirm"><button type="button" onClick={onClose}>{t('viewer.close')}</button></div>
    </Modal>
  )
}

function Bold({ text }: { text: string }): ReactNode {
  return boldParts(text).map((p, i) => (i % 2 ? <b key={i}>{p}</b> : p))
}

function Inline({ text }: { text: string }): ReactNode {
  const out: ReactNode[] = []
  let at = 0
  for (const m of text.matchAll(LINK)) {
    out.push(<Bold key={at} text={text.slice(at, m.index)} />, <a key={`a${m.index}`} href={m[2]}>{m[1]}</a>)
    at = m.index + m[0].length
  }
  out.push(<Bold key="end" text={text.slice(at)} />)
  return out
}

export function Answer({ text }: { text: string }) {
  return (
    <div className="answer">
      {blocks(text).map((b, i) => {
        if (!b.list) return <p key={i}><Inline text={b.text} /></p>
        const List = b.ordered ? 'ol' : 'ul'
        return <List key={i}>{b.items.map((it, j) => <li key={j}><Inline text={it} /></li>)}</List>
      })}
    </div>
  )
}
