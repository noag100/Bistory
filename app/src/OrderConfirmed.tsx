import { useEffect, useRef, useState } from 'react'
import { CustomerHeader, Footer } from './CustomerHeader'
import { Steps } from './ComingSoon'
import { money } from './BuildScreen'
import { loadLastOrder } from './boxDraft'

// אישור הזמנה (#/order-confirmed): רגע הסיום מהתכנון, "הסיפור שלך נשמר" עם חותמת, מספר ההזמנה, ומתחת הנחיות התשלום.
// התשלום רק במזומן, באיסוף (החלטת המשתמשת, 22.12.2026). הפרטים באים מהשליחה (sessionStorage), ולא מהמסד:
// הקישור לכרטיס הברכה חוזר מהמסד רק פעם אחת, בשליחה, ובמסד נשמר רק הגיבוב שלו.

const dayFmt = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' })

export const cardLink = (token: string) => `${window.location.origin}/#/card/${token}`

export default function OrderConfirmed() {
  const [order] = useState(loadLastOrder)
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)
  const linkRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(null), 4000)
    return () => window.clearTimeout(t)
  }, [copied])

  const copy = async () => {
    if (!order?.greetingToken) return
    try {
      await navigator.clipboard.writeText(cardLink(order.greetingToken))
      setCopied('ok')
    } catch {
      // בלי הרשאה להעתקה: מסמנים את הקישור, ואפשר להעתיק ידנית
      linkRef.current?.select()
      setCopied('fail')
    }
  }

  return (
    <>
      <CustomerHeader current="#/order-confirmed" />
      <main id="main-content" tabIndex={-1} className="build confirmed">
        <Steps hash="#/order-confirmed" />

        {!order ? (
          <>
            <h1>אישור הזמנה</h1>
            <div className="card">
              <p>לא מצאנו כאן הזמנה שנשלחה עכשיו. כל ההזמנות שלך נמצאות ב"ההזמנות שלי".</p>
              <a className="btn" href="#/my-orders">להזמנות שלי</a>
            </div>
          </>
        ) : (
          <div className="ok-wrap">
            <div className="ok-stamp" aria-hidden="true">
              <span className="ok-stars">★ ★ ★</span>
              <span className="ok-stamp-text">נשמר</span>
            </div>
            <h1>הסיפור שלך נשמר</h1>
            <p className="ok-num">הזמנה מספר <bdi>{order.id}</bdi></p>
            <p className="sub">ההזמנה אושרה, והקינוחים שמורים בשבילך.</p>

            <dl className="card ok-facts">
              <div><dt>איסוף</dt><dd>{dayFmt.format(new Date(order.pickupAt))} · {timeFmt.format(new Date(order.pickupAt))}</dd></div>
              <div><dt>לתשלום</dt><dd>{money(order.total)}</dd></div>
            </dl>

            <section className="card ok-pay" aria-labelledby="ok-pay-title">
              <h2 id="ok-pay-title">איך משלמים?</h2>
              <p>במזומן, באיסוף. אין תשלום באתר.</p>
              <p className="small">כדאי להביא סכום מדויק: {money(order.total)}.</p>
            </section>

            {order.greetingToken && (
              <section className="card ok-card" aria-labelledby="ok-card-title">
                <h2 id="ok-card-title">הקישור לכרטיס הברכה</h2>
                <p className="small">שלחי אותו למי שתרצי. בכרטיס אין מחיר, טלפון או פרטי איסוף. כדאי להעתיק אותו עכשיו ולשמור.</p>
                <label htmlFor="ok-link" className="sr-only">הקישור לכרטיס הברכה</label>
                <div className="ok-link-row">
                  <input id="ok-link" ref={linkRef} type="text" dir="ltr" readOnly value={cardLink(order.greetingToken)} onFocus={e => e.target.select()} />
                  <button type="button" onClick={() => void copy()}>העתקת הקישור</button>
                </div>
                <p className="small" role="status" aria-live="polite">
                  {copied === 'ok' ? 'הקישור הועתק.' : copied === 'fail' ? 'סימנו את הקישור. אפשר להעתיק אותו עם Ctrl+C.' : ''}
                </p>
              </section>
            )}

            <p className="small ok-note">אחרי השליחה אי אפשר לשנות או לבטל בעצמך. צריך שינוי? פני לקונדיטורית.</p>
            <div className="ok-actions">
              <a className="btn" href="#/my-orders">להזמנות שלי</a>
              <a className="btn secondary-btn" href="#/">לדף הבית</a>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </>
  )
}
