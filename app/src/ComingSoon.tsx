import { CustomerHeader, Footer } from './CustomerHeader'
import AdminHeader from './AdminHeader'

export default function ComingSoon({ title, admin }: { title: string; admin: boolean }) {
  return (
    <>
      {admin ? (
        <AdminHeader />
      ) : <CustomerHeader />}
      <main id="main-content" tabIndex={-1} className="soon">
        <span className="pill">בקרוב</span>
        <h1>{title}</h1>
        <p>המסך הזה עוד בבנייה.</p>
        <a className="btn" href="#/">חזרה לדף הבית</a>
      </main>
      <Footer admin={admin} />
    </>
  )
}
