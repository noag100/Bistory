import { useEffect, type ReactNode } from 'react'
import AccessibilityMenu from '../components/AccessibilityMenu'

// מסגרת משותפת לדפים הפתוחים (/privacy, /terms): בלי התפריטים של המערכת, כמו דף האודות.
export const BUSINESS = 'BISTORY'
export const SYSTEM_NAME = 'BISTORY — כל ביס אגדה'
export const EMAIL = 'noa94744@gmail.com'
export const UPDATED = '19.12.2026'

/** מייל כקישור, בכיוון שמאל לימין בתוך טקסט עברי */
export function Email() {
  return <a href={`mailto:${EMAIL}`}><bdi dir="ltr">{EMAIL}</bdi></a>
}

/** מקום שעוד צריך להשלים מול בעלת העסק */
export function Todo({ children }: { children?: ReactNode }) {
  return <span className="todo">להשלמה{children ? <> ({children})</> : null}</span>
}

/** שם העסק באנגלית, בכיוון הנכון בתוך טקסט עברי */
export function Biz() {
  return <bdi dir="ltr">{BUSINESS}</bdi>
}

export default function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => { document.title = `${BUSINESS} — ${title}` }, [title])

  return (
    <div className="legal-page">
      <div className="legal-top">
        <a href="/about" className="legal-home"><img src="/logo.png" alt="BISTORY — כל ביס אגדה, לדף האודות" className="legal-logo" /></a>
        <AccessibilityMenu />
      </div>
      <main id="main-content" tabIndex={-1} className="statement legal">
        <h1>{title}</h1>
        <p className="small">עודכן לאחרונה: <bdi>{UPDATED}</bdi></p>
        {children}
        <p className="legal-links">
          <a href="/about">אודות</a>
          <span aria-hidden="true"> · </span>
          <a href="/privacy">מדיניות פרטיות</a>
          <span aria-hidden="true"> · </span>
          <a href="/terms">תנאי שימוש</a>
          <span aria-hidden="true"> · </span>
          <a href="/#/accessibility">הצהרת נגישות</a>
        </p>
        <p className="about-copy">© 2026 <Biz /></p>
      </main>
    </div>
  )
}
