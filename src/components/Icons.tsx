// Small line icons, drawn for this app.
const base = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }

export const Logo = () => (
  <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
    <rect x="3" y="7" width="20" height="18" rx="3" transform="rotate(-8 13 16)" fill="#cfe3f7" />
    <rect x="9" y="6" width="20" height="18" rx="3" fill="#fff" stroke="#2b2840" strokeWidth="1.5" />
    <path d="M12 20l4-5 3 3 2-2 4 4" fill="none" stroke="#6f5bd3" strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="25" cy="8" r="5" fill="#6f5bd3" />
    <path d="M22.8 8l1.5 1.5 2.9-3" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
)
export const IconSharp = () => <svg {...base}><circle cx="12" cy="12" r="3" /><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" /></svg>
export const IconSimilar = () => <svg {...base}><rect x="3" y="7" width="12" height="12" rx="2" /><path d="M9 3h10a2 2 0 0 1 2 2v10" /></svg>
export const IconSpark = () => <svg {...base}><path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" /></svg>
export const IconCheck = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
export const IconMenu = () => <svg {...base}><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></svg>
