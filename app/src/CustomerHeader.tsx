import AccessibilityMenu from './components/AccessibilityMenu'
import { adminScreens, customerScreens, type Screen } from './screens'
import { useDisclosure } from './useDisclosure'
import { signOut, userName, useRole, useSession } from './useSession'

const menu = customerScreens.filter(s => s.kind === 'menu' && s.hash !== '#/login')
const login = customerScreens.find(s => s.hash === '#/login')!

export function Soon() {
  return <span className="soon-tag">בקרוב</span>
}

/** תפריט עליון ללקוחות. ברוחב צר מתקפל לכפתור "תפריט". */
export function CustomerHeader({ current = '' }: { current?: string }) {
  const { open, setOpen, btnRef, panelRef } = useDisclosure()
  return (
    <header className="top cust-top">
      <a href="#/" aria-label="BISTORY — לדף הבית"><img src="/logo.svg" alt="BISTORY — כל ביס אגדה" className="logo" /></a>
      <button
        ref={btnRef}
        type="button"
        className="menu-btn"
        aria-expanded={open}
        aria-controls="cust-nav"
        onClick={() => setOpen(!open)}
      >
        <span aria-hidden="true">☰</span> תפריט
      </button>
      <nav id="cust-nav" ref={panelRef as React.RefObject<HTMLElement>} aria-label="תפריט ראשי" className={`cust-nav${open ? ' open' : ''}`}>
        <ul>
          {menu.map(s => (
            <li key={s.hash}>
              <a className={`nav-link${current === s.hash ? ' current' : ''}`} href={s.hash} aria-current={current === s.hash ? 'page' : undefined}>
                {s.label}{!s.built && <>{' '}<Soon /></>}
              </a>
            </li>
          ))}
          <li className="login-item">
            <UserItem current={current} />
          </li>
        </ul>
      </nav>
      <AccessibilityMenu />
    </header>
  )
}

/** בתפריט: מי שמחוברת, עם יציאה. בלי כניסה: קישור למסך הכניסה. */
export function UserItem({ current = '' }: { current?: string }) {
  const { session } = useSession()
  if (session) {
    return (
      <span className="user-item">
        <span className="user-name"><bdi>{userName(session)}</bdi></span>
        <button type="button" className="nav-link login" onClick={signOut}>יציאה</button>
      </span>
    )
  }
  return (
    <a className={`nav-link login${current === login.hash ? ' current' : ''}`} href={login.hash} aria-current={current === login.hash ? 'page' : undefined}>
      {login.label}
    </a>
  )
}

function ScreenList({ title, items }: { title: string; items: Screen[] }) {
  return (
    <div>
      <h2 className="demo-title">{title}</h2>
      <ul className="demo-list">
        {items.map(s => (
          <li key={s.hash}>
            <a href={s.hash}>{s.label}</a>
            {!s.built && <>{' '}<Soon /></>}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** מסך בלי תפריט ("אין לך גישה"): רק הלוגו, בלי קישור, ותפריט הנגישות */
export function BareHeader() {
  return (
    <header className="top cust-top">
      <img src="/logo.svg" alt="BISTORY — כל ביס אגדה" className="logo" />
      <AccessibilityMenu />
    </header>
  )
}

export function Footer({ admin = false, bare = false }: { admin?: boolean; bare?: boolean }) {
  const { isChef } = useRole()
  return (
    <footer className="foot">
      <div className="foot-row">
        <span><b dir="ltr">BISTORY</b> · כל ביס אגדה · איסוף עצמי בתיאום מראש</span>
        <span className="foot-links">
          <a href="/privacy">מדיניות פרטיות</a>
          <a href="/terms">תנאי שימוש</a>
          <a href="#/accessibility">הצהרת נגישות</a>
          {bare ? null : admin ? <a href="#/">לדף הבית</a> : isChef && <a href="#/admin/catalog">לניהול העסק</a>}
        </span>
      </div>
      {!bare && <nav className="demo-map" aria-label="כל המסכים (הדגמה)">
        <p className="demo-head">כל המסכים (הדגמה)</p>
        <ScreenList title="ללקוחה" items={customerScreens} />
        {isChef && <ScreenList title="לקונדיטורית" items={adminScreens} />}
      </nav>}
    </footer>
  )
}
