import AccessibilityMenu from './components/AccessibilityMenu'

export function CustomerHeader({ current }: { current?: 'home' }) {
  return (
    <header className="top">
      <a href="#/" aria-label="BISTORY — לדף הבית"><img src="/logo.svg" alt="BISTORY — כל ביס אגדה" className="logo" /></a>
      <nav aria-label="תפריט ראשי">
        <a className={`nav-link${current === 'home' ? ' current' : ''}`} href="#/" aria-current={current === 'home' ? 'page' : undefined}>דף הבית</a>
        <a className="nav-link" href="#/build">להרכבת מארז</a>
        <a className="nav-link" href="#/login">כניסה</a>
      </nav>
      <AccessibilityMenu />
    </header>
  )
}

export function Footer({ admin = false }: { admin?: boolean }) {
  return (
    <footer className="foot">
      <span><b dir="ltr">BISTORY</b> · כל ביס אגדה · איסוף עצמי בתיאום מראש</span>
      <span className="foot-links">
        <a href="#/accessibility">הצהרת נגישות</a>
        {admin ? <a href="#/">לדף הבית</a> : <a href="#/admin/catalog">לניהול העסק (הדגמה)</a>}
      </span>
    </footer>
  )
}
