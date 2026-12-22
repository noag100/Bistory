import { CustomerHeader, Footer } from './CustomerHeader'
import AdminLayout from './AdminHeader'
import { findScreen, orderSteps } from './screens'

const notes: Record<string, string> = {
  '#/checkout': 'שלב בתוך ההזמנה: ברכה, פרטי קשר, מועד איסוף ושליחה. מגיעים אליו מהרכבת המארז.',
  '#/order-confirmed': 'שלב בתוך ההזמנה: מוצג אחרי השליחה, עם מספר ההזמנה והנחיות התשלום.',
}

export function Steps({ hash }: { hash: string }) {
  return (
    <nav aria-label="שלבי ההזמנה">
      <ol className="steps">
        {orderSteps.map((h, i) => {
          const s = findScreen(h)!
          return (
            <li key={h} className={h === hash ? 'current' : i > orderSteps.indexOf(hash) ? 'later' : ''}>
              {i < orderSteps.indexOf(hash)
                ? <a href={h}><span className="step-num" aria-hidden="true">{i + 1}</span>{s.label}</a>
                : <span className="step-pill" aria-current={h === hash ? 'step' : undefined}><span className="step-num" aria-hidden="true">{i + 1}</span>{s.label}</span>}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export default function ComingSoon({ hash }: { hash: string }) {
  const s = findScreen(hash)!
  const admin = hash.startsWith('#/admin')
  const body = (
    <main id="main-content" tabIndex={-1} className="soon">
      {orderSteps.includes(hash) && <Steps hash={hash} />}
      <span className="pill">בקרוב</span>
      <h1>{s.label}</h1>
      <p>{notes[hash] ?? 'המסך הזה עוד בבנייה.'}</p>
      <a className="btn" href={admin ? '#/admin/catalog' : '#/'}>{admin ? 'לניהול קולקציה' : 'חזרה לדף הבית'}</a>
    </main>
  )
  if (admin) return <AdminLayout current={hash}>{body}</AdminLayout>
  return (
    <>
      <CustomerHeader current={hash} />
      {body}
      <Footer />
    </>
  )
}
