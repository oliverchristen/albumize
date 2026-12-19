import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { filterFaq, type Group } from './faqFilter'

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
              <p>{i.a}</p>
            </details>
          ))}
        </div>
      ))}
      {!groups.length && <p className="hint" role="status">{t('faq.none')}</p>}
    </section>
  )
}
