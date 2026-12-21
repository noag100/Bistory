import type { ReactNode } from 'react'
import AccessibilityMenu from './components/AccessibilityMenu'
import { Footer, Soon, UserItem } from './CustomerHeader'
import { adminScreens } from './screens'
import { useDisclosure } from './useDisclosure'

/** מסכי הקונדיטורית: תפריט צד בימין. ברוחב צר מתקפל לכפתור "תפריט", שפותח מגירה מימין. */
export default function AdminLayout({ current = '', children }: { current?: string; children: ReactNode }) {
  const { open, setOpen, btnRef, panelRef } = useDisclosure()
  return (
    <div className="admin-shell">
      <aside
        id="admin-nav"
        ref={panelRef as React.RefObject<HTMLElement>}
        className={`side${open ? ' open' : ''}`}
        aria-label="ניהול העסק"
      >
        <a href="#/" className="side-logo" aria-label="BISTORY — לדף הבית"><img src="/logo.svg" alt="BISTORY — כל ביס אגדה" /></a>
        <p className="side-label">ניהול העסק</p>
        <ul>
          {adminScreens.map(s => (
            <li key={s.hash}>
              <a className={`side-link${current === s.hash ? ' current' : ''}`} href={s.hash} aria-current={current === s.hash ? 'page' : undefined}>
                {s.label}{!s.built && <>{' '}<Soon /></>}
              </a>
            </li>
          ))}
        </ul>
        <a className="side-link side-out" href="#/">לאתר ללקוחות</a>
        <div className="side-user"><UserItem /></div>
      </aside>
      {open && <div className="side-backdrop" aria-hidden="true" />}
      <div className="admin-body">
        <header className="top admin-top">
          <a href="#/" className="admin-top-logo" aria-label="BISTORY — לדף הבית"><img src="/logo.svg" alt="BISTORY — כל ביס אגדה" className="logo" /></a>
          <button
            ref={btnRef}
            type="button"
            className="menu-btn"
            aria-expanded={open}
            aria-controls="admin-nav"
            onClick={() => setOpen(!open)}
          >
            <span aria-hidden="true">☰</span> תפריט
          </button>
          <AccessibilityMenu />
        </header>
        {children}
        <Footer admin />
      </div>
    </div>
  )
}
