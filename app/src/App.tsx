import { useEffect, useState } from 'react'
import HomeScreen from './HomeScreen'
import CollectionScreen from './CollectionScreen'
import ComingSoon from './ComingSoon'
import OrdersScreen from './OrdersScreen'

// ניתוב פשוט לפי הכתובת (#/...), בלי ספרייה נוספת.
export const routes = {
  home: '#/',
  build: '#/build',
  login: '#/login',
  mine: '#/my-orders',
  catalog: '#/admin/catalog',
  orders: '#/admin/orders',
  work: '#/admin/work',
} as const

const comingSoon: Record<string, string> = {
  [routes.build]: 'הרכבת מארז',
  [routes.login]: 'כניסה',
  [routes.mine]: 'ההזמנות שלי',
  [routes.work]: 'יום העבודה',
}

const current = () => (window.location.hash && window.location.hash !== '#' ? window.location.hash : routes.home)

export default function App() {
  const [hash, setHash] = useState(current)
  useEffect(() => {
    const on = () => { setHash(current()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  useEffect(() => {
    const title = hash === routes.catalog ? 'ניהול קולקציה' : hash === routes.orders ? 'ניהול הזמנות' : comingSoon[hash] ?? 'כל ביס אגדה'
    document.title = `BISTORY — ${title}`
  }, [hash])

  if (hash === routes.catalog) return <CollectionScreen />
  if (hash === routes.orders) return <OrdersScreen />
  if (comingSoon[hash]) return <ComingSoon title={comingSoon[hash]} admin={hash.startsWith('#/admin')} />
  return <HomeScreen />
}
