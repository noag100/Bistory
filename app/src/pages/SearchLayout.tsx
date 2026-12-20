import type { ReactNode } from 'react'
import AccessibilityMenu from '../components/AccessibilityMenu'
import { BUSINESS_NAME, SERVICE_PAGES } from '../content/search-pages'

// מסגרת משותפת לדפים שעוזרים לחיפוש (/services/<slug>, /faq): כמו הדפים המשפטיים, בלי התפריטים של המערכת.
// כל הקישורים והתמונות מ־/, כי חלק מהדפים בכתובת עם שתי רמות.
export const SITE = 'https://bistory-red.vercel.app'

/** מספרים, שעות ומילים באנגלית בכיוון הנכון בתוך טקסט עברי */
export function Txt({ children }: { children: string }) {
  return (
    <>
      {children.split(/(\d[\d:]*|[A-Za-z]+)/).map((part, i) => (i % 2 ? <bdi key={i}>{part}</bdi> : part))}
    </>
  )
}

export default function SearchLayout({ current, children }: { current: string; children: ReactNode }) {
  const links = [
    ...SERVICE_PAGES.map((p) => ({ href: `/services/${p.slug}`, label: p.name })),
    { href: '/faq', label: 'שאלות נפוצות' },
    { href: '/about', label: `אודות ${BUSINESS_NAME}` },
  ].filter((l) => l.href !== current)

  return (
    <div className="legal-page">
      <div className="legal-top">
        <a href="/about" className="legal-home"><img src="/logo.png" alt="BISTORY — כל ביס אגדה, לדף האודות" className="legal-logo" /></a>
        <AccessibilityMenu />
      </div>
      <main id="main-content" tabIndex={-1} className="statement legal">
        {children}
        <p className="search-start">
          <a href="/#/">להרכבת מארז באתר</a>
        </p>
        <nav aria-label="עוד באתר" className="legal-links">
          {links.map((l, i) => (
            <span key={l.href}>
              {i > 0 && <span aria-hidden="true"> · </span>}
              <a href={l.href}>{l.label}</a>
            </span>
          ))}
        </nav>
        <p className="about-copy">© 2026 <bdi dir="ltr">{BUSINESS_NAME}</bdi></p>
      </main>
    </div>
  )
}
