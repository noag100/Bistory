import { CustomerHeader, Footer } from './CustomerHeader'

export default function ComingSoon({ title, admin }: { title: string; admin: boolean }) {
  return (
    <>
      {admin ? (
        <header className="top">
          <a href="#/" aria-label="BISTORY — לדף הבית"><img src="/logo.svg" alt="BISTORY — כל ביס אגדה" className="logo" /></a>
          <nav aria-label="ניהול העסק">
            <a className="nav-link" href="#/admin/catalog">ניהול קולקציה</a>
          </nav>
        </header>
      ) : <CustomerHeader />}
      <main className="soon">
        <span className="pill">בקרוב</span>
        <h1>{title}</h1>
        <p>המסך הזה עוד בבנייה.</p>
        <a className="btn" href="#/">חזרה לדף הבית</a>
      </main>
      <Footer />
    </>
  )
}
