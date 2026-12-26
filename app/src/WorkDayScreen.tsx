import { useCallback, useEffect, useState } from 'react'
import { configError, supabase } from './supabase'
import AdminLayout from './AdminHeader'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { logEvent } from './lib/log-event'
import { israelDate } from './PickupSlots'

// יום העבודה: כמה להכין מכל קינוח, ורשימת האיסופים עם כרטיס אריזה לכל הזמנה.
// הכמויות "נותר להכין" רק מהזמנות שאושרו או בהכנה; "מוכן לאיסוף" בנפרד. שבוטלו או נאספו לא נכללות.
// משתמש בפעולות הקיימות chef_orders ו־chef_set_order_status. בלי שינוי במסד.

type Status = 'approved' | 'preparing' | 'ready' | 'collected' | 'cancelled'
type Order = {
  id: number
  size: number
  status: Status
  payment_status: 'paid' | 'unpaid'
  total_price: number
  pickup_name: string
  pickup_phone: string | null
  pickup_at: string
  ready_box_name: string | null
  items: { name: string; quantity: number; unit_price: number }[]
  prepared_at: string | null
}
type Period = 'today' | 'tomorrow' | 'week'

const TZ = 'Asia/Jerusalem'
const money = (n: number) => `${Number(n).toLocaleString('he-IL')} ₪`
const time = (iso: string) => new Date(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: TZ })
const dayTitle = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: TZ })
const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
const statusLabel: Record<Status, string> = { approved: 'אושרה', preparing: 'בהכנה', ready: 'מוכנה', collected: 'נאספה', cancelled: 'בוטלה' }
const periods: { key: Period; label: string; lead: string }[] = [
  { key: 'today', label: 'היום', lead: 'היום' },
  { key: 'tomorrow', label: 'מחר', lead: 'מחר' },
  { key: 'week', label: 'כל השבוע', lead: 'בשבוע הקרוב' },
]
const toPrepare = (o: Order) => o.status === 'approved' || o.status === 'preparing'

/** סיכום כמויות לפי שם הקינוח, מהגדול לקטן */
function totals(list: Order[]) {
  const m = new Map<string, number>()
  for (const o of list) for (const it of o.items) m.set(it.name, (m.get(it.name) ?? 0) + it.quantity)
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'he'))
}

function QtyTable({ id, title, rows, empty }: { id: string; title: string; rows: [string, number][]; empty: string }) {
  const sum = rows.reduce((a, [, n]) => a + n, 0)
  return (
    <section className="card wd-sum" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {rows.length === 0 ? <p className="small">{empty}</p> : (
        <table className="wd-table">
          <thead><tr><th scope="col">קינוח</th><th scope="col">יחידות</th></tr></thead>
          <tbody>{rows.map(([name, n]) => <tr key={name}><td>{name}</td><td>{n}</td></tr>)}</tbody>
          <tfoot><tr><th scope="row">סך הכול</th><td>{sum}</td></tr></tfoot>
        </table>
      )}
    </section>
  )
}

/** כרטיס אריזה: מה נכנס למארז, ולמי. משמש גם להדפסה */
function PackingCard({ o }: { o: Order }) {
  return (
    <div className="wd-pack">
      <p className="wd-pack-head">
        <strong>כרטיס אריזה <bdi dir="ltr">#{o.id}</bdi></strong> · <bdi>{o.pickup_name}</bdi> · {dayTitle(o.pickup_at)} {time(o.pickup_at)}
      </p>
      <p className="small">מארז {o.size}{o.ready_box_name ? ` · מארז מוכן: ${o.ready_box_name}` : ''}</p>
      <ul className="wd-items">
        {o.items.map(it => <li key={it.name}><strong dir="ltr">{it.quantity} ×</strong> {it.name}</li>)}
      </ul>
      <p className="small">
        {o.pickup_phone && <>טלפון: <bdi dir="ltr">{o.pickup_phone}</bdi> · </>}
        {money(o.total_price)} · {o.payment_status === 'paid' ? 'שולם' : 'לתשלום במזומן באיסוף'}
      </p>
    </div>
  )
}

export default function WorkDayScreen() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(configError)
  const [period, setPeriod] = useState<Period>('today')
  const [open, setOpen] = useState<number | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const [msg, setMsg] = useState<Record<number, { ok: boolean; text: string }>>({})

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setLoadError(null)
    const { data, error } = await supabase.rpc('chef_orders')
    if (error) setLoadError(friendlyErrorText(error, { source: 'work_day', action: 'load', what: 'את ההזמנות' }))
    else setOrders((data ?? []) as Order[])
    setLoading(false)
  }, [])
  useEffect(() => { if (supabase) void load(); else setLoading(false) }, [load])

  const markReady = async (o: Order) => {
    if (!supabase) return
    setBusy(o.id)
    setMsg(m => ({ ...m, [o.id]: { ok: true, text: '' } }))
    const { data, error } = await supabase.rpc('chef_set_order_status', { p_id: o.id, p_status: 'ready' })
    const row = (Array.isArray(data) ? data[0] : data) as Order | undefined
    setBusy(null)
    if (error || !row) { setMsg(m => ({ ...m, [o.id]: { ok: false, text: `לא נשמר. ${error ? friendlyErrorText(error, { source: 'work_day', action: 'other', context: { op: 'mark_ready', order: o.id } }) : 'נסי שוב בעוד רגע.'}` } })); return }
    void logEvent('record_updated', { table: 'orders', record_id: row.id, fields: ['status'], what: `הזמנה ${row.id} סומנה כמוכנה (יום העבודה)` })
    setOrders(list => list.map(x => (x.id === row.id ? row : x)))
    setMsg(m => ({ ...m, [o.id]: { ok: true, text: 'סומנה כמוכנה. הכמויות עברו ל"מוכן לאיסוף".' } }))
    window.setTimeout(() => document.querySelector<HTMLElement>(`[data-pack="${o.id}"]`)?.focus(), 0)
  }

  const today = israelDate(new Date())
  const range: Record<Period, [string, string]> = { today: [today, today], tomorrow: [addDays(today, 1), addDays(today, 1)], week: [today, addDays(today, 6)] }
  const [from, to] = range[period]
  const live = orders.filter(o => o.status !== 'cancelled' && o.status !== 'collected')
  const shown = live.filter(o => { const d = israelDate(new Date(o.pickup_at)); return d >= from && d <= to })
  const overdue = live.filter(o => israelDate(new Date(o.pickup_at)) < today)
  const prep = shown.filter(toPrepare)
  const ready = shown.filter(o => o.status === 'ready')
  const prepUnits = prep.reduce((a, o) => a + o.items.reduce((s, it) => s + it.quantity, 0), 0)
  const unpaid = shown.filter(o => o.payment_status === 'unpaid').length
  const lead = periods.find(p => p.key === period)!.lead

  // קיבוץ לפי יום (בתצוגת השבוע) ולפי מועד האיסוף
  const days = new Map<string, Order[]>()
  for (const o of [...shown].sort((a, b) => a.pickup_at.localeCompare(b.pickup_at) || a.id - b.id)) {
    const d = israelDate(new Date(o.pickup_at))
    days.set(d, [...(days.get(d) ?? []), o])
  }

  return (
    <AdminLayout current="#/admin/work">
      <main id="main-content" tabIndex={-1}>
        <div className="wd-screen">
          <h1>יום העבודה</h1>

          <div className="wd-filter" role="group" aria-label="תקופה">
            {periods.map(p => (
              <button key={p.key} type="button" className={period === p.key ? '' : 'secondary'} aria-pressed={period === p.key} onClick={() => { setPeriod(p.key); setOpen(null) }}>
                {p.label}
              </button>
            ))}
            {shown.length > 0 && <button type="button" className="secondary wd-print-btn" onClick={() => window.print()}>הדפסת כרטיסי אריזה</button>}
          </div>

          {loading && <p role="status">טוענת את ההזמנות…</p>}
          {loadError && (
            <div className="card error" role="alert">
              <p>{loadError}</p>
              {supabase && <button onClick={() => void load()}>לנסות שוב</button>}
            </div>
          )}

          {!loading && !loadError && (
            <>
              <p className="wd-lead" aria-live="polite">
                <strong>{lead}:</strong> {shown.length === 0 ? 'אין איסופים.' : <>
                  {shown.length === 1 ? 'איסוף אחד' : `${shown.length} איסופים`} · {unpaid === 0 ? 'הכול שולם' : `${unpaid} לא שולמו`} · {prepUnits === 0 ? 'אין מה להכין' : `להכין ${prepUnits} יחידות`}
                </>}
              </p>
              {overdue.length > 0 && (
                <p className="card wd-warn">
                  {overdue.length === 1 ? 'הזמנה אחת' : `${overdue.length} הזמנות`} ממועד שכבר עבר עדיין לא סומנו כנאספו. <a href="#/admin/orders">לניהול הזמנות</a>
                </p>
              )}

              <div className="wd-grid">
                <div className="wd-side">
                  <QtyTable id="wd-prep" title="נותר להכין" rows={totals(prep)} empty="אין מה להכין בתקופה הזו." />
                  <QtyTable id="wd-ready" title="מוכן וממתין לאיסוף" rows={totals(ready)} empty="אין הזמנות מוכנות." />
                </div>

                <section className="wd-list" aria-labelledby="wd-list-title">
                  <h2 id="wd-list-title">איסופים</h2>
                  {shown.length === 0 && <p className="card">אין איסופים {lead}.</p>}
                  {[...days.entries()].map(([day, list]) => (
                    <div key={day} className="wd-day">
                      {period === 'week' && <h3>{dayTitle(list[0].pickup_at)}</h3>}
                      <ul className="wd-orders">
                        {list.map(o => {
                          const m = msg[o.id]
                          const units = o.items.reduce((s, it) => s + it.quantity, 0)
                          return (
                            <li key={o.id} className={`card wd-order${open === o.id ? ' open' : ''}`}>
                              <div className="wd-row">
                                <span className="wd-time">{time(o.pickup_at)}</span>
                                <span className="wd-who"><strong><bdi>{o.pickup_name}</bdi></strong> <bdi dir="ltr">#{o.id}</bdi> · {units} יחידות</span>
                                <span className="wd-pills">
                                  <span className={`pill st-${o.status}`}>{statusLabel[o.status]}</span>
                                  {o.payment_status === 'paid' ? <span className="pill paid">שולם</span> : <span className="pill sold">לא שולם</span>}
                                </span>
                                <button
                                  type="button"
                                  className="secondary"
                                  data-pack={o.id}
                                  aria-expanded={open === o.id}
                                  aria-controls={`pack-${o.id}`}
                                  aria-label={`כרטיס אריזה: ${o.pickup_name} #${o.id}`}
                                  onClick={() => setOpen(open === o.id ? null : o.id)}
                                >
                                  {open === o.id ? 'סגירה' : 'כרטיס אריזה'}
                                </button>
                              </div>
                              {open === o.id && (
                                <div id={`pack-${o.id}`} className="wd-body">
                                  <PackingCard o={o} />
                                  <div className="actions">
                                    {toPrepare(o) && (
                                      <button type="button" onClick={() => void markReady(o)} disabled={busy === o.id}>
                                        {busy === o.id ? 'שומרת…' : 'סימון כמוכנה'}
                                      </button>
                                    )}
                                    <a className="link-btn" href="#/admin/orders">לניהול ההזמנה</a>
                                  </div>
                                </div>
                              )}
                              <p className="save-status" role="status">{m?.text && <span className={m.ok ? '' : 'field-error'}>{m.text}</span>}</p>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  ))}
                </section>
              </div>
            </>
          )}
        </div>

        {/* להדפסה בלבד: כל כרטיסי האריזה של התקופה שנבחרה */}
        {shown.length > 0 && (
          <div className="wd-print" aria-hidden="true">
            {[...shown].sort((a, b) => a.pickup_at.localeCompare(b.pickup_at) || a.id - b.id).map(o => <PackingCard key={o.id} o={o} />)}
          </div>
        )}
      </main>
    </AdminLayout>
  )
}
