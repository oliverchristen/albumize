import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { filterFaq, type Group } from './faqFilter'
import { blocks, boldParts, LINK } from './faqText'

export function Faq() {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const groups = filterFaq(t('faq.groups', { returnObjects: true }) as Group[], query)
  const searching = query.trim() !== ''
  return (
    <section className="faq">
      <h2>{t('faq.title')}</h2>
      <input type="search" className="faq-search" placeholder={t('faq.search')} aria-label={t('faq.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
      {groups.map((g) => (
        <div key={g.title} className="faq-group">
          <h3>{g.title}</h3>
          {g.items.map((i) => (
            // While searching, the hits open so the answer is visible at once.
            <details key={i.q + (searching ? ' open' : '')} id={i.id && `faq-${i.id}`} open={searching}>
              <summary>{i.q}</summary>
              <Answer text={i.a} />
            </details>
          ))}
        </div>
      ))}
      {!groups.length && <p className="hint" role="status">{t('faq.none')}</p>}
    </section>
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
