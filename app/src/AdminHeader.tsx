import AccessibilityMenu from './components/AccessibilityMenu'

type Page = 'catalog' | 'orders' | 'work'
const pages: { key: Page; href: string; label: string }[] = [
  { key: 'catalog', href: '#/admin/catalog', label: 'ניהול קולקציה' },
  { key: 'orders', href: '#/admin/orders', label: 'ניהול הזמנות' },
  { key: 'work', href: '#/admin/work', label: 'יום העבודה' },
]

export default function AdminHeader({ current }: { current?: Page }) {
  return (
    <header className="top">
      <a href="#/" aria-label="BISTORY — לדף הבית"><img src="/logo.svg" alt="BISTORY — כל ביס אגדה" className="logo" /></a>
      <nav aria-label="ניהול העסק">
        {pages.map(p => (
          <a key={p.key} className={`nav-link${current === p.key ? ' current' : ''}`} href={p.href} aria-current={current === p.key ? 'page' : undefined}>
            {p.label}
          </a>
        ))}
      </nav>
      <AccessibilityMenu />
    </header>
  )
}
