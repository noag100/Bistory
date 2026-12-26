import { useCallback, useEffect, useState } from 'react'
import { configError, supabase } from './supabase'
import AdminLayout from './AdminHeader'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { logEvent } from './lib/log-event'

type Status = 'approved' | 'preparing' | 'ready' | 'collected' | 'cancelled'
type Order = {
  id: number
  placed_at: string
  size: number
  status: Status
  payment_status: 'paid' | 'unpaid'
  total_price: number
  customer_name: string
  customer_email: string
  pickup_name: string
  pickup_phone: string | null
  pickup_at: string
  ready_box_name: string | null
  items: { name: string; quantity: number; unit_price: number }[]
  prepared_at: string | null
  cancelled_at: string | null
  inventory_returned: boolean
}
type Filter = 'active' | 'collected' | 'cancelled' | 'all'

const statusLabel: Record<Status, string> = {
  approved: 'אושרה',
  preparing: 'בהכנה',
  ready: 'מוכנה',
  collected: 'נאספה',
  cancelled: 'בוטלה',
}
const flow: Exclude<Status, 'cancelled'>[] = ['approved', 'preparing', 'ready', 'collected']
const filters: { key: Filter; label: string; test: (o: Order) => boolean }[] = [
  { key: 'active', label: 'פעילות', test: o => o.status !== 'collected' && o.status !== 'cancelled' },
  { key: 'collected', label: 'נאספו', test: o => o.status === 'collected' },
  { key: 'cancelled', label: 'בוטלו', test: o => o.status === 'cancelled' },
  { key: 'all', label: 'הכול', test: () => true },
]

const TZ = 'Asia/Jerusalem'
const money = (n: number) => `${Number(n).toLocaleString('he-IL')} ₪`
const when = (iso: string) => {
  const d = new Date(iso)
  return `${d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: TZ })} · ${d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: TZ })}`
}

export default function OrdersScreen() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(configError)
  const [filter, setFilter] = useState<Filter>('active')
  const [open, setOpen] = useState<number | null>(null)
  const [statusDraft, setStatusDraft] = useState<Record<number, Status>>({})
  const [busy, setBusy] = useState<number | null>(null)
  const [confirmCancel, setConfirmCancel] = useState<number | null>(null)
  const [msg, setMsg] = useState<Record<number, { ok: boolean; text: string }>>({})
  const [flash, setFlash] = useState('')

  // אחרי שינוי במסך, הפוקוס עובר למקום הגיוני ולא חוזר לראש הדף
  const focusLater = (selector: string) => window.setTimeout(() => document.querySelector<HTMLElement>(selector)?.focus(), 0)

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setLoadError(null)
    const { data, error } = await supabase.rpc('chef_orders')
    if (error) setLoadError(friendlyErrorText(error, { source: 'orders_screen', action: 'load', what: 'את ההזמנות' }))
    else setOrders((data ?? []) as Order[])
    setLoading(false)
  }, [])
  useEffect(() => { if (supabase) void load(); else setLoading(false) }, [load])

  const run = async (o: Order, fn: string, args: Record<string, unknown>, okText: (row: Order) => string) => {
    if (!supabase) return
    setBusy(o.id)
    setMsg(m => ({ ...m, [o.id]: { ok: true, text: '' } }))
    const { data, error } = await supabase.rpc(fn, args)
    const row = (Array.isArray(data) ? data[0] : data) as Order | undefined
    setBusy(null)
    if (error || !row) {
      setMsg(m => ({ ...m, [o.id]: { ok: false, text: `לא נשמר. ${error ? friendlyErrorText(error, { source: 'orders_screen', action: 'other', context: { op: fn, order: o.id } }) : 'נסי שוב בעוד רגע.'}` } }))
      return
    }
    void logEvent('record_updated', {
      table: 'orders', record_id: row.id,
      fields: fn === 'chef_set_order_paid' ? ['payment_status'] : ['status'],
      what: `הזמנה ${row.id}: ${okText(row)}`,
    })
    setOrders(list => list.map(x => (x.id === row.id ? row : x)))
    setStatusDraft(d => { const n = { ...d }; delete n[row.id]; return n })
    setConfirmCancel(null)
    setOpen(null)
    setMsg(m => ({ ...m, [o.id]: { ok: true, text: okText(row) } }))
    // הודעה קבועה מעל הרשימה: נשארת גם כשההזמנה עוברת לרשימה אחרת (למשל נאספה או בוטלה)
    const stillShown = current.test(row)
    const moved = filters.find(f => f.key !== 'all' && f.test(row))
    setFlash(`הזמנה #${row.id} (${row.pickup_name}): ${okText(row)}${stillShown || !moved ? '' : ` ההזמנה עברה לרשימה "${moved.label}".`}`)
    focusLater(stillShown ? `[data-details="${row.id}"]` : '#orders-flash')
  }

  const current = filters.find(f => f.key === filter)!
  const shown = orders.filter(current.test)
  const unpaid = orders.filter(o => o.status !== 'cancelled' && o.payment_status === 'unpaid').length

  return (
    <>
      <AdminLayout current="#/admin/orders">
      <main id="main-content" tabIndex={-1}>
        <h1>ניהול הזמנות</h1>
        <p className="small">
          כל ההזמנות מאושרות אוטומטית בשליחה. כאן מעדכנים מצב עד האיסוף, מסמנים תשלום ומבטלים לאחר פנייה של לקוחה.
          הזמנות לא נמחקות: הזמנה שבוטלה נשארת בהיסטוריה.
        </p>

        <div className="tabs" role="group" aria-label="סינון הזמנות">
          {filters.map(f => (
            <button
              key={f.key}
              className={filter === f.key ? '' : 'secondary'}
              aria-pressed={filter === f.key}
              onClick={() => { setFilter(f.key); setOpen(null); setFlash('') }}
            >
              {f.label} ({orders.filter(f.test).length})
            </button>
          ))}
        </div>
        {!loading && !loadError && <p className="small">לא שולמו: {unpaid}</p>}
        <div role="status" aria-live="polite">
          {flash && <p id="orders-flash" tabIndex={-1} className="notice-ok">{flash}</p>}
        </div>

        {loading && <p role="status">טוענת את ההזמנות מהמסד…</p>}
        {loadError && (
          <div className="card error" role="alert">
            <p>{loadError}</p>
            {supabase && <button onClick={() => void load()}>לנסות שוב</button>}
          </div>
        )}
        {!loading && !loadError && shown.length === 0 && <p className="card">אין הזמנות ברשימה הזו.</p>}

        <ul className="olist">
          {shown.map(o => {
            const isOpen = open === o.id
            const draft = statusDraft[o.id] ?? (o.status === 'cancelled' ? 'approved' : o.status)
            const m = msg[o.id]
            const closed = o.status === 'cancelled'
            return (
              <li key={o.id} className={`card order${closed ? ' hidden-item' : ''}`}>
                <div className="d-head">
                  <div className="d-main">
                    <h2>
                      <span><bdi dir="ltr">#{o.id}</bdi> · {o.pickup_name}</span>
                      <span className={`pill st-${o.status}`}>{statusLabel[o.status]}</span>
                      {!closed && <span className={`pill${o.payment_status === 'paid' ? ' paid' : ' sold'}`}>{o.payment_status === 'paid' ? 'שולם' : 'לא שולם'}</span>}
                    </h2>
                    <p className="d-meta">
                      איסוף: {when(o.pickup_at)}
                      <span aria-hidden="true"> · </span>
                      {o.ready_box_name ? `${o.ready_box_name} (${o.size})` : `${o.size} יחידות`}
                      <span aria-hidden="true"> · </span>
                      {money(o.total_price)}
                    </p>
                  </div>
                  <button
                    className="secondary"
                    aria-expanded={isOpen}
                    aria-controls={`order-${o.id}`}
                    aria-label={`${isOpen ? 'סגירת' : 'פרטי'} הזמנה ${o.id}`}
                    data-details={o.id}
                    onClick={() => { setOpen(isOpen ? null : o.id); setConfirmCancel(null); setMsg(x => { const n = { ...x }; delete n[o.id]; return n }) }}
                  >
                    {isOpen ? 'סגירה' : 'פרטים'}
                  </button>
                </div>

                {!isOpen && m?.ok && m.text && <p className="notice-ok row-msg">{m.text}</p>}
                {isOpen && (
                  <div className="d-body" id={`order-${o.id}`}>
                    <ul className="items">
                      {o.items.map(i => (
                        <li key={i.name}>{i.quantity} × {i.name} <span className="small">({money(i.unit_price)} ליחידה)</span></li>
                      ))}
                    </ul>
                    <p className="small">
                      לקוחה: {o.customer_name} · <span dir="ltr">{o.customer_email}</span>
                      {o.pickup_phone && <> · טלפון לאיסוף: <span dir="ltr">{o.pickup_phone}</span></>}
                      <br />נשלחה: {when(o.placed_at)}
                    </p>

                    {closed ? (
                      <p className="warn-box">
                        בוטלה {o.cancelled_at ? `ב${when(o.cancelled_at)}` : ''}.{' '}
                        {o.inventory_returned ? 'הכמויות חזרו למלאי.' : 'המלאי לא הוחזר אוטומטית, כי המארז כבר הוכן.'}
                      </p>
                    ) : (
                      <>
                        <label htmlFor={`st-${o.id}`}>מצב הזמנה</label>
                        <div className="row">
                          <select id={`st-${o.id}`} value={draft} onChange={e => setStatusDraft(d => ({ ...d, [o.id]: e.target.value as Status }))}>
                            {flow.map(s => <option key={s} value={s}>{statusLabel[s]}</option>)}
                          </select>
                          <button
                            onClick={() => void run(o, 'chef_set_order_status', { p_id: o.id, p_status: draft }, r => `המצב עודכן: ${statusLabel[r.status]}`)}
                            disabled={busy === o.id || draft === o.status}
                          >
                            {busy === o.id ? 'שומרת…' : 'עדכון מצב'}
                          </button>
                        </div>

                        <div className="actions">
                          <button
                            className="secondary"
                            disabled={busy === o.id}
                            onClick={() => void run(o, 'chef_set_order_paid', { p_id: o.id, p_paid: o.payment_status !== 'paid' }, r => (r.payment_status === 'paid' ? 'סומן: שולם' : 'סומן: לא שולם'))}
                          >
                            {o.payment_status === 'paid' ? 'סימון לא שולם' : 'סימון שולם'}
                          </button>
                          {o.status !== 'collected' && confirmCancel !== o.id && (
                            <button className="secondary danger" data-cancel={o.id} disabled={busy === o.id} onClick={() => { setConfirmCancel(o.id); focusLater(`[data-confirm="${o.id}"]`) }}>ביטול הזמנה</button>
                          )}
                        </div>

                        {confirmCancel === o.id && (
                          <div className="warn-box confirm" role="alertdialog" aria-labelledby={`cc-${o.id}`}>
                            <p id={`cc-${o.id}`}>
                              <strong>לבטל את ההזמנה של {o.pickup_name} (<bdi dir="ltr">#{o.id}</bdi>)?</strong>{' '}
                              {o.prepared_at
                                ? 'המארז כבר הוכן, ולכן המלאי לא יחזור אוטומטית. אפשר להחזיר כמויות ידנית בניהול קולקציה.'
                                : 'הכמויות שבהזמנה יחזרו למלאי.'}{' '}
                              ההזמנה תישאר בהיסטוריה, וכרטיס הברכה שלה ייסגר.
                            </p>
                            <div className="actions">
                              <button
                                className="danger-solid"
                                data-confirm={o.id}
                                disabled={busy === o.id}
                                onClick={() => void run(o, 'chef_cancel_order', { p_id: o.id }, r => (r.inventory_returned ? 'ההזמנה בוטלה והכמויות חזרו למלאי.' : 'ההזמנה בוטלה. המלאי לא הוחזר.'))}
                              >
                                {busy === o.id ? 'מבטלת…' : 'כן, לבטל'}
                              </button>
                              <button className="secondary" onClick={() => { setConfirmCancel(null); focusLater(`[data-cancel="${o.id}"]`) }}>חזרה</button>
                            </div>
                          </div>
                        )}
                        {o.status === 'collected' && <p className="small">הזמנה שנאספה לא מבוטלת.</p>}
                        <p className="small">עריכת הזמנה לאחר פנייה (החלפת קינוחים): בקרוב.</p>
                      </>
                    )}
                    <p className="save-status" role="status">
                      {m?.text && <span className={m.ok ? '' : 'field-error'}>{m.text}</span>}
                    </p>
                  </div>
                )}
              </li>
            )
          })}
        </ul>

        {!loading && !loadError && (
          <p className="small">רוצה לוודא שזה באמת במסד? משנים, ומרעננים את הדף (F5). הנתונים נטענים מחדש מ־Supabase.</p>
        )}
      </main>
      </AdminLayout>
    </>
  )
}
