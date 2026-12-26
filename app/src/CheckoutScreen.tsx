import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { configError, supabase } from './supabase'
import { CustomerHeader, Footer } from './CustomerHeader'
import { Steps } from './ComingSoon'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { logEvent } from './lib/log-event'
import { useSession, userName } from './useSession'
import { BoxArt, money, type Box, type Item } from './BuildScreen'
import { finishOrder, loadDraft, requestKey, type BoxDraft } from './boxDraft'
import GreetingCard, { TEMPLATES, type Template } from './components/GreetingCard'

// ברכה וסיום הזמנה (#/checkout): פרק ד׳ בסיפור. כרטיס ברכה לבחירה (אחת משלוש תבניות, בלי תמונה אישית),
// פרטי איסוף ומועד, סיכום, ו"לתשלום". השליחה נעשית במסד בפעולה אחת (place_order), שבודקת שוב הכול:
// מלאי, מועד 48 שעות לפני, ומחיר. המסך רק עוזר למלא נכון, ולא קובע.

type Collection = { id: number; name: string; starts_on: string }
type Slot = { id: number; collection_id: number; pickup_at: string }

const MAX_MESSAGE = 300
const MAX_NAME = 40

const dayFmt = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' })
const slotText = (at: string) => `${dayFmt.format(new Date(at))} · ${timeFmt.format(new Date(at))}`

/** טלפון ישראלי: ספרות בלבד, 9 או 10, מתחיל ב־0 (או ב־972+) */
const cleanPhone = (p: string) => {
  let v = p.replace(/[\s\-()]/g, '')
  if (v.startsWith('+972')) v = '0' + v.slice(4)
  return v
}
const phoneOk = (p: string) => /^0[2-9]\d{7,8}$/.test(cleanPhone(p))

type Errors = Partial<Record<'name' | 'phone' | 'slot' | 'template', string>>

export default function CheckoutScreen() {
  const { session } = useSession()
  const [draft] = useState<BoxDraft>(loadDraft)
  const [collection, setCollection] = useState<Collection | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [boxes, setBoxes] = useState<Box[]>([])
  const [slots, setSlots] = useState<Slot[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(configError)

  const [withCard, setWithCard] = useState(false)
  const [template, setTemplate] = useState<Template | null>(null)
  const [sender, setSender] = useState('')
  const [recipient, setRecipient] = useState('')
  const [message, setMessage] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [slotId, setSlotId] = useState<number | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const errorBox = useRef<HTMLDivElement>(null)
  const [errorTick, setErrorTick] = useState(0)
  // שגיאה מהמסד: הפוקוס עובר להודעה, כדי שקוראת מסך תשמע אותה מיד (גם כשאותה הודעה חוזרת)
  useEffect(() => { if (errorTick) errorBox.current?.focus() }, [errorTick])

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setLoadError(null)
    const [c, i, b, p, me] = await Promise.all([
      supabase.rpc('catalog_collections'), supabase.rpc('catalog_items'), supabase.rpc('catalog_boxes'),
      supabase.rpc('catalog_pickups'), supabase.rpc('my_profile'),
    ])
    const failed = [c, i, b, p].find(r => r.error)
    if (failed?.error) { setLoadError(friendlyErrorText(failed.error, { source: 'checkout_screen', action: 'load', what: 'את פרטי ההזמנה' })); setLoading(false); return }
    const col = ((c.data ?? []) as Collection[]).sort((a, z) => z.starts_on.localeCompare(a.starts_on))[0] ?? null
    setCollection(col)
    setItems(((i.data ?? []) as Item[]).filter(x => x.collection_id === col?.id))
    setBoxes(((b.data ?? []) as Box[]).filter(x => x.collection_id === col?.id))
    const open = ((p.data ?? []) as Slot[]).filter(x => x.collection_id === col?.id).sort((a, z) => a.pickup_at.localeCompare(z.pickup_at))
    setSlots(open)
    if (open.length === 1) setSlotId(open[0].id)
    // מילוי מראש: מההזמנה הקודמת (פרופיל), ואם אין, השם מגוגל
    const prof = ((me.data ?? []) as { name: string; phone: string | null }[])[0]
    setName(n => n || prof?.name || (session ? userName(session) : ''))
    setPhone(ph => ph || prof?.phone || '')
    setLoading(false)
  }, [session])
  useEffect(() => { if (supabase) void load(); else setLoading(false) }, [load])

  const byId = new Map(items.map(i => [i.id, i]))
  const counts = new Map<number, number>()
  draft.order.forEach(id => counts.set(id, (counts.get(id) ?? 0) + 1))
  const readyBox = draft.readyBoxId ? boxes.find(b => b.id === draft.readyBoxId) ?? null : null
  const price = readyBox ? Number(readyBox.box_price) : draft.order.reduce((s, id) => s + Number(byId.get(id)?.price ?? 0), 0)
  // המארז מוכן לשליחה רק אם הוא מלא, מהקולקציה הפעילה, וכל הקינוחים בו עוד בתפריט
  const boxOk = !!collection && draft.collectionId === collection.id && draft.order.length === draft.size
    && draft.order.every(id => byId.has(id))

  const validate = (): Errors => {
    const e: Errors = {}
    if (name.trim().length < 2) e.name = 'כתבי שם לאיסוף.'
    if (!phoneOk(phone)) e.phone = 'מספר הטלפון לא נראה תקין. למשל: 050-1234567'
    if (!slotId) e.slot = 'בחרי מועד איסוף.'
    if (withCard && !template) e.template = 'בחרי תבנית לכרטיס.'
    return e
  }

  const focusFirst = (e: Errors) => {
    const first = (['template', 'name', 'phone', 'slot'] as const).find(k => e[k])
    const el = first === 'slot' ? document.querySelector<HTMLInputElement>('input[name="slot"]')
      : first === 'template' ? document.querySelector<HTMLInputElement>('input[name="template"]')
      : first ? document.getElementById(`co-${first}`) : null
    el?.focus()
  }

  // לחיצה כפולה לא שולחת פעמיים (בודקים מיד, עוד לפני שהמסך מתעדכן)
  const busy = useRef(false)

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!supabase || busy.current || !collection) return
    const e = validate()
    setErrors(e)
    setSendError(null)
    if (Object.keys(e).length) { focusFirst(e); return }
    busy.current = true
    setSending(true)
    const args = {
      p_request_key: requestKey(),
      p_collection_id: collection.id,
      p_size: draft.size,
      p_items: [...counts].map(([id, quantity]) => ({ id, quantity })),
      p_ready_box_id: readyBox?.id ?? null,
      p_pickup_slot_id: slotId,
      p_pickup_name: name.trim(),
      p_pickup_phone: cleanPhone(phone),
      p_greeting: withCard && template
        ? { template, sender_name: sender.trim(), recipient_name: recipient.trim(), message: message.trim() }
        : null,
    }
    type Row = { order_id: number; total_price: number; pickup_at: string; greeting_token: string | null }
    const send = async () => {
      const { data, error } = await supabase!.rpc('place_order', args)
      return { row: ((data ?? []) as Row[])[0], error }
    }
    let { row, error } = await send()
    // תשובה שלא הגיעה או נקטעה בדרך (הודעה לא בעברית, כלומר לא בדיקה של המסד): ייתכן שההזמנה כבר נשמרה.
    // שולחות שוב עם אותו מזהה, והמסד מחזיר את ההזמנה שנשמרה, בלי ליצור שנייה
    // חיבור לחשבון שפג (האישור מגוגל תקף לשעה, ולפעמים החידוש ברקע לא קורה): מחדשות אותו לפני השליחה החוזרת
    const expired = (e: typeof error) => !!e && (/^PGRST30[123]$/.test(e.code ?? '') || /jwt|token is expired/i.test(e.message ?? ''))
    for (let attempt = 0; attempt < 2 && (!row || error) && !/[\u0590-\u05FF]/.test(error?.message ?? ''); attempt++) {
      if (expired(error)) await supabase!.auth.refreshSession()
      else await new Promise(r => window.setTimeout(r, 800 * (attempt + 1)))
      ;({ row, error } = await send())
    }
    busy.current = false
    setSending(false)
    if (error || !row) {
      // הודעה ברורה במסך, והפרטים הטכניים ביומן השגיאות (בלי פרטים אישיים)
      setSendError(friendlyErrorText(error ?? 'place_order: לא חזרה הזמנה מהמסד', { source: 'checkout_screen', action: 'other', context: { op: 'place_order' } }))
      setErrorTick(t => t + 1)
      return
    }
    void logEvent('record_created', { table: 'orders', record_id: row.order_id, what: `הזמנה חדשה ${row.order_id}: מארז ${draft.size} יחידות, ${Number(row.total_price)} ₪${withCard && template ? ', עם כרטיס ברכה' : ''}` })
    finishOrder({ id: row.order_id, total: Number(row.total_price), pickupAt: row.pickup_at, greetingToken: row.greeting_token })
    window.location.hash = '#/order-confirmed'
  }

  const fieldError = (k: keyof Errors) => errors[k] && <p id={`co-${k}-err`} className="field-error">{errors[k]}</p>

  return (
    <>
      <CustomerHeader current="#/checkout" />
      <main id="main-content" tabIndex={-1} className="build checkout">
        <Steps hash="#/checkout" />
        <h1>עוד רגע, המארז שלך</h1>

        {loading && <p role="status">טוענת…</p>}
        {loadError && (
          <div className="card error" role="alert">
            <p>לא הצלחנו לטעון. {loadError}</p>
            {supabase && <button onClick={() => void load()}>לנסות שוב</button>}
          </div>
        )}
        {!loading && !loadError && !boxOk && (
          <div className="card">
            <p>{draft.order.length === 0 ? 'עוד לא הרכבת מארז.' : 'המארז עוד לא מוכן לשליחה. אולי משהו השתנה בתפריט.'}</p>
            <a className="btn" href="#/build">להרכבת המארז</a>
          </div>
        )}

        {!loading && !loadError && boxOk && collection && (
          <form className="bx-layout" onSubmit={submit} noValidate>
            <div className="bx-main">
              <p className="sub">{collection.name}</p>

              <section aria-labelledby="co-ch4" className="bx-block">
                <h2 id="co-ch4"><span className="bx-ch">פרק ד׳</span> ברכה ואיסוף</h2>

                <fieldset className="co-set">
                  <legend>כרטיס ברכה</legend>
                  <p className="small">לא חובה. מקבלים קישור לכרטיס דיגיטלי שאפשר לשלוח למי שתרצי, בלי מחיר ובלי פרטי איסוף.</p>
                  <label className="check">
                    <input type="checkbox" checked={withCard} onChange={e => { setWithCard(e.target.checked); setErrors(x => ({ ...x, template: undefined })) }} />
                    להוסיף כרטיס ברכה
                  </label>

                  {withCard && (
                    <div className="co-card">
                      <div role="radiogroup" aria-label="תבנית הכרטיס" aria-describedby={errors.template ? 'co-template-err' : undefined} className="co-tpls">
                        {TEMPLATES.map(t => (
                          <label key={t.id} className={`co-tpl gc-${t.id}${template === t.id ? ' on' : ''}`}>
                            <input type="radio" name="template" value={t.id} checked={template === t.id}
                              onChange={() => { setTemplate(t.id); setErrors(x => ({ ...x, template: undefined })) }} />
                            <span className="co-tpl-mark" aria-hidden="true">{t.mark}</span>
                            <span>{t.name}</span>
                          </label>
                        ))}
                      </div>
                      {fieldError('template')}

                      <div className="two">
                        <div>
                          <label htmlFor="co-recipient">אל <span className="small">(לא חובה)</span></label>
                          <input id="co-recipient" type="text" value={recipient} maxLength={MAX_NAME} onChange={e => setRecipient(e.target.value)} autoComplete="off" />
                        </div>
                        <div>
                          <label htmlFor="co-sender">מאת <span className="small">(לא חובה)</span></label>
                          <input id="co-sender" type="text" value={sender} maxLength={MAX_NAME} onChange={e => setSender(e.target.value)} autoComplete="off" />
                        </div>
                      </div>
                      <label htmlFor="co-message">הברכה <span className="small">(אפשר להשאיר ריק)</span></label>
                      <textarea id="co-message" rows={4} value={message} maxLength={MAX_MESSAGE} aria-describedby="co-message-count"
                        onChange={e => setMessage(e.target.value)} />
                      <p id="co-message-count" className="small">{message.length} מתוך {MAX_MESSAGE} תווים</p>

                      <GreetingCard template={template} recipient={recipient} sender={sender} message={message}
                        placeholder={template ? 'הברכה שלך תופיע כאן' : 'בחרי תבנית'} label="תצוגה מקדימה של הכרטיס" />
                    </div>
                  )}
                </fieldset>

                <fieldset className="co-set">
                  <legend>פרטי איסוף</legend>
                  <p className="small">איסוף עצמי. הטלפון רק לקונדיטורית, אם יהיה צורך לתאם.</p>
                  <div className="two">
                    <div>
                      <label htmlFor="co-name">שם לאיסוף</label>
                      <input id="co-name" type="text" value={name} maxLength={60} autoComplete="name"
                        aria-invalid={!!errors.name} aria-describedby={errors.name ? 'co-name-err' : undefined}
                        onChange={e => { setName(e.target.value); setErrors(x => ({ ...x, name: undefined })) }} />
                      {fieldError('name')}
                    </div>
                    <div>
                      <label htmlFor="co-phone">טלפון</label>
                      <input id="co-phone" type="tel" dir="ltr" inputMode="tel" value={phone} maxLength={16} autoComplete="tel"
                        aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'co-phone-err' : undefined}
                        onChange={e => { setPhone(e.target.value); setErrors(x => ({ ...x, phone: undefined })) }} />
                      {fieldError('phone')}
                    </div>
                  </div>
                </fieldset>

                <fieldset className="co-set" aria-describedby={errors.slot ? 'co-slot-err' : 'co-slot-note'}>
                  <legend>מועד איסוף</legend>
                  <p id="co-slot-note" className="small">אפשר להזמין עד 48 שעות לפני מועד האיסוף.</p>
                  {slots.length === 0
                    ? <p className="notice">אין כרגע מועדי איסוף פתוחים. כדאי לחזור מאוחר יותר.</p>
                    : (
                      <ul className="co-slots">
                        {slots.map(s => (
                          <li key={s.id}>
                            <label className={`check co-slot${slotId === s.id ? ' on' : ''}`}>
                              <input type="radio" name="slot" value={s.id} checked={slotId === s.id}
                                onChange={() => { setSlotId(s.id); setErrors(x => ({ ...x, slot: undefined })) }} />
                              {slotText(s.pickup_at)}
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}
                  {fieldError('slot')}
                </fieldset>
              </section>
              {/* "לתשלום" גם בסוף הטופס, בכל רוחב: לא תלוי רק בפס הצף או בעמודה שבצד */}
              <div className="co-end">
                <p className="co-end-total"><strong>{readyBox ? readyBox.name : `מארז ${draft.size}`}</strong> · {money(price)}</p>
                <p className="small">התשלום במזומן, באיסוף. ההזמנה מאושרת מיד, ואחריה אפשר לשנות או לבטל רק בפנייה לקונדיטורית.</p>
                <button type="submit" className="co-end-btn" disabled={sending || slots.length === 0} aria-busy={sending}>
                  {sending ? 'שולחת…' : 'לתשלום'}
                </button>
              </div>
            </div>

            <aside className="bx-aside" aria-label="סיכום ההזמנה">
              <div className="card bx-panel co-panel">
                <h2 className="bx-panel-title">המארז שלך</h2>
                <BoxArt size={draft.size} order={draft.order} byId={byId} />
                <BoxArt size={draft.size} order={draft.order} byId={byId} mini />
                <ul className="co-lines">
                  {[...counts].map(([id, n]) => (
                    <li key={id}><span>{n} × {byId.get(id)?.name}</span></li>
                  ))}
                </ul>
                <p className="bx-status">
                  <strong>{readyBox ? readyBox.name : `מארז ${draft.size}`}</strong>
                  <span aria-hidden="true"> · </span>{money(price)}
                </p>
                <p className="small co-pay">התשלום במזומן, באיסוף. ההזמנה מאושרת מיד, ואחריה אפשר לשנות או לבטל רק בפנייה לקונדיטורית.</p>
                <button type="submit" className="bx-next" disabled={sending || slots.length === 0} aria-busy={sending}>
                  {sending ? 'שולחת…' : 'לתשלום'}
                </button>
                <a className="link-btn co-back" href="#/build">לשינוי המארז</a>
                {sendError && (
                  <div ref={errorBox} tabIndex={-1} className="co-send-error" role="alert">
                    <p>{sendError}</p>
                    {/חזרי להרכבת המארז/.test(sendError) && <a href="#/build">להרכבת המארז</a>}
                  </div>
                )}
              </div>
            </aside>
          </form>
        )}
      </main>
      <Footer />
    </>
  )
}
