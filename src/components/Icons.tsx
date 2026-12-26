// Small line icons, drawn for this app.
const base = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }

export const Logo = () => (
  <svg width="34" height="34" viewBox="0 0 512 512" aria-hidden="true"><defs><linearGradient id="logo-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2d2558"/><stop offset="1" stopColor="#15142a"/></linearGradient><linearGradient id="logo-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5b6cc4"/><stop offset=".5" stopColor="#f4a6c4"/><stop offset=".7" stopColor="#ffbf80"/><stop offset=".71" stopColor="#3b3f7a"/><stop offset="1" stopColor="#262a5c"/></linearGradient></defs>
<rect width="512" height="512" rx="112" fill="url(#logo-bg)"/>
<rect x="84" y="150" width="104" height="104" rx="18" fill="#3c3670"/><rect x="84" y="268" width="104" height="104" rx="18" fill="#3c3670"/><rect x="324" y="150" width="104" height="104" rx="18" fill="#3c3670"/><rect x="324" y="268" width="104" height="104" rx="18" fill="#3c3670"/>
<rect x="164" y="120" width="184" height="282" rx="22" fill="#fff"/><rect x="178" y="134" width="156" height="210" rx="12" fill="url(#logo-sky)"/>
<path d="M248 330q8-60 40-92" fill="none" stroke="#15142a" strokeWidth="8"/><ellipse cx="292" cy="232" rx="36" ry="18" fill="#15142a"/>
<circle cx="256" cy="372" r="18" fill="#b3a5f6"/><path d="M247 372l6 6 12-13" fill="none" stroke="#15142a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/></svg>
)
/** A photo that comes in: for drag and drop. */
export const IconDrop = () => <svg {...base}><path d="M12 3v11M8 10l4 4 4-4" /><path d="M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3" /></svg>
export const IconSearch = () => <svg {...base}><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21" /></svg>
export const IconSharp = () => <svg {...base}><circle cx="12" cy="12" r="3" /><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" /></svg>
export const IconSimilar = () => <svg {...base}><rect x="3" y="7" width="12" height="12" rx="2" /><path d="M9 3h10a2 2 0 0 1 2 2v10" /></svg>
export const IconSpark = () => <svg {...base}><path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" /></svg>
export const IconCheck = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
export const IconMarkMany = () => <svg {...base}><rect x="3" y="7" width="14" height="14" rx="3" /><path d="M7 14l2.5 2.5L13.5 12M8 3h10a3 3 0 0 1 3 3v10" /></svg>
export const IconMenu = () => <svg {...base}><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></svg>
export const IconTrash = () => <svg {...base}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
export const IconLock = () => <svg {...base}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
export const IconNoUser = () => <svg {...base}><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0M3 3l18 18" /></svg>
export const IconCode = () => <svg {...base}><path d="M9 8l-5 4 5 4M15 8l5 4-5 4" /></svg>
export const IconShield = () => <svg {...base}><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>
export const IconOffline = () => <svg {...base}><path d="M2 8.8a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0" /><circle cx="12" cy="19.5" r="0.8" /><path d="M3 3l18 18" /></svg>
export const IconChevron = () => <svg {...base} width={14} height={14} strokeWidth={2.5}><path d="M6 9l6 6 6-6" /></svg>
export const IconShareApp = () => <svg {...base}><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" /></svg>
export const IconClose = () => <svg {...base}><path d="M6 6l12 12M18 6L6 18" /></svg>
export const IconFullscreen = () => <svg {...base}><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg>
export const IconFullscreenEnd = () => <svg {...base}><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" /></svg>
export const IconChevronLeft = () => <svg {...base}><path d="M15 5l-7 7 7 7" /></svg>
export const IconChevronRight = () => <svg {...base}><path d="M9 5l7 7-7 7" /></svg>
export const IconArrowLeft = () => <svg {...base}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
export const IconArrowRight = () => <svg {...base}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
