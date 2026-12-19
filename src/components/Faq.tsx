import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { filterFaq, type Group } from './faqFilter'
import { blocks, boldParts } from './faqText'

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
            <details key={i.q + (searching ? ' open' : '')} open={searching}>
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

function Inline({ text }: { text: string }): ReactNode {
  return boldParts(text).map((p, i) => (i % 2 ? <b key={i}>{p}</b> : p))
}

export function Answer({ text }: { text: string }) {
  return (
    <div className="answer">
      {blocks(text).map((b, i) => b.list
        ? <ul key={i}>{b.items.map((it, j) => <li key={j}><Inline text={it} /></li>)}</ul>
        : <p key={i}><Inline text={b.text} /></p>)}
    </div>
  )
}
