import { useEffect, useState } from 'react'
import HomeScreen from './HomeScreen'
import CollectionScreen from './CollectionScreen'
import ComingSoon from './ComingSoon'
import OrdersScreen from './OrdersScreen'
import AccessibilityStatement from './AccessibilityStatement'
import { findScreen } from './screens'
import AboutPage from './pages/AboutPage'
import PrivacyPage from './pages/PrivacyPage'
import TermsPage from './pages/TermsPage'
import CookieNotice from './components/CookieNotice'

// ניתוב פשוט לפי הכתובת (#/...), בלי ספרייה נוספת. רשימת המסכים: screens.ts
export const routes = {
  home: '#/',
  catalog: '#/admin/catalog',
  orders: '#/admin/orders',
  accessibility: '#/accessibility',
} as const

const current = () => (window.location.hash && window.location.hash !== '#' ? window.location.hash : routes.home)

// הדפים הפתוחים בכתובות קבועות (/about, /privacy, /terms), ברמה העליונה: לפני כל בדיקת כניסה ומחוץ לתפריטים של המערכת,
// כדי שייפתחו ישר מהכתובת גם אחרי שתתווסף כניסה עם גוגל.
const openPage = () => {
  const path = window.location.pathname.replace(/\/+$/, '')
  if (path === '/about') return <AboutPage />
  if (path === '/privacy') return <PrivacyPage />
  if (path === '/terms') return <TermsPage />
  return null
}

export default function App() {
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

  useEffect(() => {
    const title = hash === routes.home ? 'כל ביס אגדה' : hash === routes.accessibility ? 'הצהרת נגישות' : findScreen(hash)?.label ?? 'כל ביס אגדה'
    document.title = `BISTORY — ${title}`
  }, [hash])

  return screen(hash)
}

function screen(hash: string) {
  if (hash === routes.catalog) return <CollectionScreen />
  if (hash === routes.orders) return <OrdersScreen />
  if (hash === routes.accessibility) return <AccessibilityStatement />
  const s = findScreen(hash)
  if (s && !s.built) return <ComingSoon hash={hash} />
  return <HomeScreen />
}
