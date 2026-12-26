import { useCallback, useEffect, useState } from 'react'
import { configError, supabase } from './supabase'
import { CustomerHeader, Footer } from './CustomerHeader'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { money } from './BuildScreen'
import { cardLink } from './OrderConfirmed'
import { TEMPLATES, type Template } from './components/GreetingCard'

// ההזמנות שלי (#/my-orders): רק ההזמנות של מי שמחוברת (my_orders במסד), מהחדשה לישנה.
// מצב כשרשרת נקודות, תשלום, פירוט, וקישור קבוע לכרטיס הברכה. בלי עריכה ובלי ביטול: רק בפנייה לקונדיטורית.

type Status = 'approved' | 'preparing' | 'ready' | 'collected' | 'cancelled'
type Order = {
  id: number
  placed_at: string
  size: number
  status: Status
  payment_status: 'unpaid' | 'paid'
  total_price: number
  pickup_name: string
  pickup_phone: string
  pickup_at: string
  ready_box_name: string | null
  items: { name: string; quantity: number; unit_price: number; line_total: number }[] | null
  greeting: { template: Template; recipient_name: string | null; sender_name: string | null; message: string | null; token: string | null } | null
}

const statusLabel: Record<Status, string> = { approved: 'אושרה', preparing: 'בהכנה', ready: 'מוכנה לאיסוף', collected: 'נאספה', cancelled: 'בוטלה' }
const flow: Exclude<Status, 'cancelled'>[] = ['approved', 'preparing', 'ready', 'collected']
const dayFmt = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' })
const when = (at: string) => `${dayFmt.format(new Date(at))} · ${timeFmt.format(new Date(at))}`

/** שרשרת המצב: אושרה • בהכנה • מוכנה • נאספה */
function StatusChain({ status }: { status: Status }) {
  if (status === 'cancelled') return <p className="mo-cancelled"><span className="pill st-cancelled">בוטלה</span></p>
  const at = flow.indexOf(status)
  return (
    <ol className="mo-chain" aria-label={`מצב ההזמנה: ${statusLabel[status]}`}>
      {flow.map((s, i) => (
        <li key={s} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>
          <span className="mo-dot" aria-hidden="true" />
          <span className="mo-step">{statusLabel[s]}</span>
        </li>
      ))}
    </ol>
  )
}

function OrderCard({ o }: { o: Order }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const detailsId = `mo-d-${o.id}`
  const g = o.greeting
  const tpl = g ? TEMPLATES.find(t => t.id === g.template) : null

  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(false), 4000)
    return () => window.clearTimeout(t)
  }, [copied])

  const copy = async () => {
    if (!g?.token) return
    try { await navigator.clipboard.writeText(cardLink(g.token)); setCopied(true) } catch { window.prompt('העתיקי את הקישור:', cardLink(g.token)) }
  }

  return (
    <li className={`card mo-order${o.status === 'cancelled' ? ' off' : ''}`}>
      <div className="mo-head">
        <h3>הזמנה <bdi>{o.id}</bdi></h3>
        <strong className="price">{money(o.total_price)}</strong>
      </div>
      <p className="mo-when">איסוף: {when(o.pickup_at)}</p>
      <StatusChain status={o.status} />
      {o.status !== 'cancelled' && (
        <p className="small mo-pay">
          {o.payment_status === 'paid'
            ? <span className="pill paid">שולם</span>
            : <>לתשלום במזומן באיסוף: <strong>{money(o.total_price)}</strong></>}
        </p>
      )}

      {g && (
        <div className="mo-greet">
          <p className="small">
            <span aria-hidden="true">{tpl?.mark} </span>כרטיס ברכה{tpl ? ` · ${tpl.name}` : ''}{g.recipient_name ? ` · ל${g.recipient_name}` : ''}
          </p>
          {g.token
            ? (
              <div className="mo-greet-actions">
                <button type="button" className="secondary" onClick={() => void copy()}>העתקת הקישור לכרטיס</button>
                <a className="link-btn" href={`#/card/${g.token}`}>לצפייה בכרטיס</a>
                <span className="small" role="status" aria-live="polite">{copied ? 'הקישור הועתק.' : ''}</span>
              </div>
            )
            : <p className="small">הקישור לכרטיס כבר לא פעיל.</p>}
        </div>
      )}

      <button type="button" className="link-btn" aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen(!open)}>
        {open ? 'פחות פרטים' : 'פרטי ההזמנה'}
      </button>
      {open && (
        <div id={detailsId} className="mo-details">
          <p className="small">{o.ready_box_name ? `${o.ready_box_name} · ` : ''}מארז {o.size} יחידות · נשלחה ב־{dayFmt.format(new Date(o.placed_at))}</p>
          <ul className="mo-lines">
            {(o.items ?? []).map((it, i) => (
              <li key={i}><span>{it.quantity} × {it.name}</span></li>
            ))}
          </ul>
          <p className="small">איסוף על שם <bdi>{o.pickup_name}</bdi> · טלפון <bdi dir="ltr">{o.pickup_phone}</bdi></p>
        </div>
      )}
    </li>
  )
}

export default function MyOrders() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(configError)

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    const { data, error: e } = await supabase.rpc('my_orders')
    if (e) { setError(friendlyErrorText(e, { source: 'my_orders', action: 'load', what: 'את ההזמנות שלך' })); setLoading(false); return }
    setOrders((data ?? []) as Order[])
    setLoading(false)
  }, [])
  useEffect(() => { if (supabase) void load(); else setLoading(false) }, [load])

  // קרובות: עוד לא נאספו ולא בוטלו. השאר בהיסטוריה
  const active = orders.filter(o => o.status !== 'collected' && o.status !== 'cancelled')
    .sort((a, z) => a.pickup_at.localeCompare(z.pickup_at))
  const past = orders.filter(o => o.status === 'collected' || o.status === 'cancelled')

  return (
    <>
      <CustomerHeader current="#/my-orders" />
      <main id="main-content" tabIndex={-1} className="build my-orders">
        <h1>ההזמנות שלי</h1>
        {loading && <p role="status">טוענת את ההזמנות…</p>}
        {error && (
          <div className="card error" role="alert">
            <p>לא הצלחנו לטעון את ההזמנות. {error}</p>
            {supabase && <button onClick={() => void load()}>לנסות שוב</button>}
          </div>
        )}
        {!loading && !error && orders.length === 0 && (
          <div className="card mo-empty">
            <p>עוד אין לך הזמנות. כל סיפור מתחיל בביס אחד.</p>
            <a className="btn" href="#/build">להרכבת מארז</a>
          </div>
        )}
        {!loading && !error && orders.length > 0 && (
          <>
            <p className="sub mo-sub">אחרי השליחה אי אפשר לשנות או לבטל בעצמך. צריך שינוי? פני לקונדיטורית.</p>
            {active.length > 0 && (
              <section aria-labelledby="mo-active">
                <h2 id="mo-active">בדרך אלייך</h2>
                <ul className="mo-list">{active.map(o => <OrderCard key={o.id} o={o} />)}</ul>
              </section>
            )}
            {past.length > 0 && (
              <section aria-labelledby="mo-past">
                <h2 id="mo-past">הזמנות קודמות</h2>
                <ul className="mo-list">{past.map(o => <OrderCard key={o.id} o={o} />)}</ul>
              </section>
            )}
          </>
        )}
      </main>
      <Footer />
    </>
  )
}
