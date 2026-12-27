import { useEffect, useState, type ReactNode } from 'react'
import HomeScreen from './HomeScreen'
import BuildScreen from './BuildScreen'
import CheckoutScreen from './CheckoutScreen'
import OrderConfirmed from './OrderConfirmed'
import CardScreen from './CardScreen'
import MyOrders from './MyOrders'
import CollectionScreen from './CollectionScreen'
import ComingSoon from './ComingSoon'
import OrdersScreen from './OrdersScreen'
import WorkDayScreen from './WorkDayScreen'
import UsersScreen from './UsersScreen'
import NoAccess from './NoAccess'
import AccessibilityStatement from './AccessibilityStatement'
import { findScreen, needsLogin } from './screens'
import LoginScreen, { returnAfterLogin } from './LoginScreen'
import { loadRole, useRole, useSession } from './useSession'
import ChefOnly from './ChefOnly'
import { findPublicPage } from './public-pages'
import CookieNotice from './components/CookieNotice'
import ActivityLogScreen from './ActivityLogScreen'
import ErrorLogScreen from './ErrorLogScreen'
import { HelpButton } from './components/help/HelpButton'
import AdminLayout from './AdminHeader'
import { CustomerHeader, Footer } from './CustomerHeader'
import { ErrorBoundary } from './lib/error-logging/error-boundary'
import { installGlobalErrorHandlers } from './lib/error-logging/install-global-handlers'

// ניתוב פשוט לפי הכתובת (#/...), בלי ספרייה נוספת. רשימת המסכים: screens.ts
export const routes = {
  home: '#/',
  catalog: '#/admin/catalog',
  orders: '#/admin/orders',
  work: '#/admin/work',
  users: '#/admin/users',
  logs: '#/admin/logs',
  errors: '#/admin/errors',
  accessibility: '#/accessibility',
  login: '#/login',
  build: '#/build',
  checkout: '#/checkout',
  confirmed: '#/order-confirmed',
  myOrders: '#/my-orders',
} as const

const current = () => (window.location.hash && window.location.hash !== '#' ? window.location.hash : routes.home)

// הדפים הציבוריים (/about, /privacy, /terms) מהרשימה ב־public-pages.tsx, ברמה העליונה: לפני כל בדיקת כניסה
// ומחוץ לתפריטים של המערכת, כדי שייפתחו ישר מהכתובת גם אחרי שתתווסף כניסה עם גוגל.
// השם בלשונית והתיאור שלהם מגיעים מהקובץ המוכן מראש (scripts/prerender.mjs).
const openPage = () => findPublicPage(window.location.pathname)?.element ?? null

export default function App() {
  // יומן השגיאות: שגיאות שאף מסך לא תפס (הסקיל logs-and-errors)
  useEffect(() => { installGlobalErrorHandlers() }, [])
  return (
    <>
      <a
        className="skip-link"
        href="#main-content"
        onClick={e => {
          e.preventDefault()
          const main = document.getElementById('main-content')
          main?.focus({ preventScroll: true })
          main?.scrollIntoView()
        }}
      >
        דילוג לתוכן
      </a>
      {openPage() ?? <Screens />}
      <CookieNotice />
    </>
  )
}

function Screens() {
  const [hash, setHash] = useState(current)
  useEffect(() => {
    const on = () => {
      setHash(current())
      window.scrollTo(0, 0)
      // אחרי מעבר מסך, הפוקוס עובר לתוכן החדש (קוראי מסך יודעים שהמסך התחלף)
      window.setTimeout(() => document.getElementById('main-content')?.focus({ preventScroll: true }), 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const { loading, session } = useSession()
  const role = useRole()

  // אחרי הכניסה: חוזרים למסך שממנו נכנסו. ממסך הכניסה עצמו: לדף הבית
  useEffect(() => {
    if (!session) return
    const back = returnAfterLogin()
    if (back) window.location.hash = back
    else if (hash === routes.login) window.location.hash = routes.home
  }, [session, hash])

  useEffect(() => {
    const title = hash === routes.home ? 'כל ביס אגדה' : hash.startsWith('#/card') ? 'כרטיס ברכה' : hash === routes.accessibility ? 'הצהרת נגישות' : hash === routes.errors ? 'יומן שגיאות' : findScreen(hash)?.label ?? 'כל ביס אגדה'
    document.title = `BISTORY — ${title}`
  }, [hash])

  // עד שהבדיקה הראשונה של הכניסה מסתיימת, מסך שדורש כניסה מראה טעינה, ולא את מסך הכניסה
  if (needsLogin(hash) || hash === routes.login) {
    if (loading) return <main id="main-content" tabIndex={-1} className="soon" aria-busy="true"><p>טוען…</p></main>
    if (!session) return <LoginScreen hash={hash} />
  }
  // מי שהורדה לה הגישה (מסך "משתמשות"): "אין לך גישה" בכל מסך פנימי
  if (session && role.role === 'blocked' && hash !== routes.accessibility && !hash.startsWith('#/card')) return <NoAccess />
  // מסכי הניהול: רק לקונדיטורית, לפי התפקיד מהמסד
  if (hash.startsWith('#/admin')) {
    if (role.loading) return <main id="main-content" tabIndex={-1} className="soon" aria-busy="true"><p>טוען…</p></main>
    if (role.error) {
      return (
        <main id="main-content" tabIndex={-1} className="soon">
          <p role="alert">לא הצלחנו לבדוק את ההרשאה. בדקי את החיבור לאינטרנט.</p>
          <button type="button" className="btn" onClick={() => void loadRole(session?.user.id ?? null)}>לנסות שוב</button>
        </main>
      )
    }
    if (!role.isChef) return <ChefOnly />
  }
  // רשת ביטחון: מסך שנתקע מוחלף בהודעה, עם אותו פס עליון ותפריט. key לפי הכתובת: מעבר מסך מחזיר מסך רגיל
  const frame = (content: ReactNode) => hash.startsWith('#/admin')
    ? <AdminLayout current={hash}>{content}</AdminLayout>
    : <><CustomerHeader current={hash} />{content}<Footer /></>
  // כפתור העזרה: כאן, אחרי כל הבדיקות, ולכן לא במסך הכניסה, ב"אין לך גישה" ובדפים הציבוריים. ההסברים: help/help-texts.ts
  return (
    <>
      <ErrorBoundary key={hash} source="app_shell" frame={frame}>{screen(hash)}</ErrorBoundary>
      <HelpButton />
    </>
  )
}

function screen(hash: string) {
  // כרטיס ברכה מקישור: פתוח בלי כניסה
  if (hash === '#/card' || hash.startsWith('#/card/')) return <CardScreen hash={hash} />
  if (hash === routes.build) return <BuildScreen />
  if (hash === routes.checkout) return <CheckoutScreen />
  if (hash === routes.confirmed) return <OrderConfirmed />
  if (hash === routes.myOrders) return <MyOrders />
  if (hash === routes.catalog) return <CollectionScreen />
  if (hash === routes.orders) return <OrdersScreen />
  if (hash === routes.work) return <WorkDayScreen />
  if (hash === routes.users) return <UsersScreen />
  if (hash === routes.logs) return <ActivityLogScreen />
  if (hash === routes.errors) return <ErrorLogScreen />
  if (hash === routes.accessibility) return <AccessibilityStatement />
  const s = findScreen(hash)
  if (s && !s.built) return <ComingSoon hash={hash} />
  return <HomeScreen />
}
