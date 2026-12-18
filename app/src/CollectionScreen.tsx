import { useCallback, useEffect, useState } from 'react'
import { configError, supabase, type CollectionItem } from './supabase'
import PickupSlots from './PickupSlots'
import ReadyBoxes from './ReadyBoxes'
import { AddDessert, EditDessert, stripContains, type Details } from './DessertForms'

type Draft = { price: string; listed: boolean }
type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'error'; message: string }
type StockState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; delta: number } | { kind: 'error'; message: string }
type Movement = { created_at: string; quantity_delta: number; reason: string }

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
const when = (iso: string) => new Date(iso).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })

function stockError(value: string): string | null {
  if (value.trim() === '') return 'צריך למלא כמות.'
  const n = Number(value)
  if (!Number.isInteger(n)) return 'הכמות צריכה להיות מספר שלם.'
  if (n < 0) return 'הכמות לא יכולה להיות שלילית.'
  if (n > 999) return 'הכמות גבוהה מדי (עד 999).'
  return null
}

const money = (n: number) => `${Number(n).toLocaleString('he-IL')} ₪`

function priceError(value: string): string | null {
  if (value.trim() === '') return 'צריך למלא מחיר.'
  const n = Number(value)
  if (!Number.isFinite(n)) return 'המחיר צריך להיות מספר.'
  if (n < 0) return 'המחיר לא יכול להיות שלילי.'
  if (n > 1000) return 'המחיר גבוה מדי (עד 1,000 ₪).'
  if (Math.round(n * 100) !== n * 100) return 'עד שתי ספרות אחרי הנקודה.'
  return null
}

export default function CollectionScreen() {
  const [items, setItems] = useState<CollectionItem[]>([])
  const [drafts, setDrafts] = useState<Record<number, Draft>>({})
  const [saves, setSaves] = useState<Record<number, SaveState>>({})
  const [stockDrafts, setStockDrafts] = useState<Record<number, string>>({})
  const [stockKeys, setStockKeys] = useState<Record<number, string>>({})
  const [stockStates, setStockStates] = useState<Record<number, StockState>>({})
  const [details, setDetails] = useState<Record<number, Details>>({})
  const [editing, setEditing] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [history, setHistory] = useState<Record<number, Movement[] | 'loading' | 'error'>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(configError)

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setLoadError(null)
    const [{ data, error }, det] = await Promise.all([supabase.rpc('demo_collection_items'), supabase.rpc('demo_dessert_details')])
    if (!det.error) {
      setDetails(Object.fromEntries(((det.data ?? []) as ({ id: number } & Details)[]).map(d => [d.id, { description: d.description, ingredients: d.ingredients }])))
    }
    if (error) {
      setLoadError(`לא הצלחנו לקרוא את הקינוחים מהמסד: ${error.message}`)
    } else {
      const rows = (data ?? []) as CollectionItem[]
      setItems(rows)
      setDrafts(Object.fromEntries(rows.map(r => [r.id, { price: String(r.weekly_price), listed: r.is_listed }])))
      setSaves({})
      setStockDrafts(Object.fromEntries(rows.map(r => [r.id, String(r.available_quantity)])))
      setStockStates({})
      setHistory({})
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    if (supabase) void load()
    else setLoading(false)
  }, [load])

  const update = (id: number, patch: Partial<Draft>) => {
    setDrafts(d => ({ ...d, [id]: { ...d[id], ...patch } }))
    setSaves(s => ({ ...s, [id]: { kind: 'idle' } }))
  }

  const save = async (item: CollectionItem) => {
    const draft = drafts[item.id]
    const invalid = priceError(draft.price)
    if (invalid || !supabase) return
    setSaves(s => ({ ...s, [item.id]: { kind: 'saving' } }))
    const { data, error } = await supabase.rpc('demo_update_collection_item', {
      p_id: item.id,
      p_weekly_price: Number(draft.price),
      p_is_listed: draft.listed,
    })
    const row = (Array.isArray(data) ? data[0] : data) as CollectionItem | undefined
    if (error || !row) {
      setSaves(s => ({ ...s, [item.id]: { kind: 'error', message: error?.message ?? 'השינוי לא נשמר.' } }))
      return
    }
    setItems(list => list.map(i => (i.id === row.id ? row : i)))
    setDrafts(d => ({ ...d, [row.id]: { price: String(row.weekly_price), listed: row.is_listed } }))
    setSaves(s => ({ ...s, [row.id]: { kind: 'saved' } }))
  }

  const loadHistory = async (id: number) => {
    if (!supabase) return
    setHistory(h => ({ ...h, [id]: 'loading' }))
    const { data, error } = await supabase.rpc('demo_stock_history', { p_id: id })
    setHistory(h => ({ ...h, [id]: error ? 'error' : ((data ?? []) as Movement[]) }))
  }

  const updateStockDraft = (id: number, value: string) => {
    setStockDrafts(d => ({ ...d, [id]: value }))
    setStockKeys(k => ({ ...k, [id]: newKey() }))
    setStockStates(s => ({ ...s, [id]: { kind: 'idle' } }))
  }

  const saveStock = async (item: CollectionItem) => {
    const value = stockDrafts[item.id]
    if (stockError(value) || !supabase) return
    const key = stockKeys[item.id] ?? newKey()
    setStockKeys(k => ({ ...k, [item.id]: key }))
    setStockStates(s => ({ ...s, [item.id]: { kind: 'saving' } }))
    const { data, error } = await supabase.rpc('demo_set_stock', {
      p_id: item.id,
      p_new_quantity: Number(value),
      p_operation_key: key,
    })
    const row = (Array.isArray(data) ? data[0] : data) as CollectionItem | undefined
    if (error || !row) {
      // אותו מספר פעולה נשאר, כך שניסיון חוזר לא יירשם פעמיים.
      setStockStates(s => ({ ...s, [item.id]: { kind: 'error', message: error?.message ?? 'המלאי לא עודכן.' } }))
      return
    }
    const delta = row.available_quantity - item.available_quantity
    setItems(list => list.map(i => (i.id === row.id ? { ...i, available_quantity: row.available_quantity } : i)))
    setStockDrafts(d => ({ ...d, [row.id]: String(row.available_quantity) }))
    setStockKeys(k => ({ ...k, [row.id]: newKey() }))
    setStockStates(s => ({ ...s, [row.id]: { kind: 'saved', delta } }))
    if (history[row.id]) void loadHistory(row.id)
  }

  return (
    <>
      <header className="top">
        <img src="/logo.svg" alt="BISTORY — כל ביס אגדה" className="logo" />
        <nav aria-label="ניהול העסק">
          <span className="nav-item current" aria-current="page">ניהול קולקציה</span>
          <span className="nav-item" title="ייבנה בהמשך">ניהול הזמנות</span>
          <span className="nav-item" title="ייבנה בהמשך">יום העבודה</span>
        </nav>
      </header>

      <main>
        <h1>ניהול קולקציה</h1>
        <p className="notice" role="note">
          גישה זמנית בלי כניסה: המסך עובד על נתוני הדמה בלבד, ושינויים נשמרים במסד. כשתהיה כניסה עם גוגל,
          המסך יהיה פתוח רק לקונדיטורית.
        </p>

        {items[0] && <p className="sub">{items[0].collection_name}</p>}
        <p className="small">כאן מוסיפים ועורכים קינוחים, משנים מחיר שבועי, מסתירים או מציגים קינוח, מעדכנים מלאי, ומנהלים מארזים מוכנים ומועדי איסוף. כל שינוי במלאי נרשם ביומן תנועות המלאי.</p>

        {!loading && !loadError && !adding && (
          <button className="add-btn" onClick={() => { setAdding(true); setNotice(null) }}>+ הוספת קינוח</button>
        )}
        {adding && (
          <AddDessert
            onCancel={() => setAdding(false)}
            onAdded={(row, d) => {
              setItems(list => [...list, row])
              setDetails(x => ({ ...x, [row.id]: d }))
              setDrafts(x => ({ ...x, [row.id]: { price: String(row.weekly_price), listed: row.is_listed } }))
              setStockDrafts(x => ({ ...x, [row.id]: String(row.available_quantity) }))
              setAdding(false)
              setNotice(`נוסף לקולקציה: ${row.display_name}`)
            }}
          />
        )}
        {notice && <p className="notice-ok" role="status">{notice}</p>}

        {loading && <p role="status">טוענת את הקינוחים מהמסד…</p>}

        {loadError && (
          <div className="card error" role="alert">
            <p>{loadError}</p>
            {supabase && <button onClick={() => void load()}>לנסות שוב</button>}
          </div>
        )}

        {!loading && !loadError && items.length === 0 && (
          <p className="card">אין קינוחים בקולקציה. צריך לבדוק שנתוני הדמה קיימים במסד.</p>
        )}

        <div className="dlist">
          {items.map(item => {
            const draft = drafts[item.id]
            if (!draft) return null
            const err = priceError(draft.price)
            const dirty = draft.price !== String(item.weekly_price) || draft.listed !== item.is_listed
            const state = saves[item.id] ?? { kind: 'idle' }
            const priceId = `price-${item.id}`
            return (
              <article key={item.id} className={`card dessert${item.is_listed ? '' : ' hidden-item'}${open === item.id ? ' open' : ''}`}>
                <div className="d-head">
                  <div className="d-main">
                    <h2>
                      {item.display_name}
                      {item.is_secret && <span className="pill">סודי</span>}
                    </h2>
                    <p className="d-meta">
                      {money(item.weekly_price)} ליחידה
                      <span aria-hidden="true"> · </span>
                      {item.available_quantity === 0 ? <span className="pill sold">אזל</span> : `מלאי ${item.available_quantity}`}
                      <span aria-hidden="true"> · </span>
                      {item.is_listed ? 'מוצג' : 'מוסתר'}
                    </p>
                  </div>
                  <button
                    className="secondary"
                    aria-expanded={open === item.id}
                    aria-controls={`body-${item.id}`}
                    onClick={() => { setOpen(open === item.id ? null : item.id); setEditing(null) }}
                    aria-label={`${open === item.id ? 'סגירת' : 'עריכת'} ${item.display_name}`}
                  >
                    {open === item.id ? 'סגירה' : 'עריכה'}
                  </button>
                </div>
                {open === item.id && <div className="d-body" id={`body-${item.id}`}>
                {item.is_secret && <p className="small">בפועל: {item.dessert_name}. ללקוחות מוצג רק "טעימה סודית".</p>}
                {editing === item.id ? (
                  <EditDessert
                    item={item}
                    details={details[item.id] ?? { description: '', ingredients: '' }}
                    onCancel={() => setEditing(null)}
                    onSaved={(row, d) => {
                      setItems(list => list.map(i => (i.id === row.id ? { ...i, display_name: row.display_name, dessert_name: row.dessert_name } : i)))
                      setDetails(x => ({ ...x, [row.id]: d }))
                      setEditing(null)
                    }}
                  />
                ) : (
                  <div className="details">
                    {details[item.id]?.description && <p className="small">{details[item.id].description}</p>}
                    {details[item.id]?.ingredients && <p className="small"><strong>מידע לאלרגנים:</strong> מכיל: {stripContains(details[item.id].ingredients)}</p>}
                    <button className="link-btn" onClick={() => setEditing(item.id)} aria-label={`עריכת פרטים: ${item.display_name}`}>עריכת פרטים</button>
                  </div>
                )}

                <label htmlFor={priceId}>מחיר שבועי ליחידה (₪)</label>
                <input
                  id={priceId}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={1000}
                  step="0.5"
                  value={draft.price}
                  aria-invalid={err ? true : undefined}
                  aria-describedby={err ? `${priceId}-err` : undefined}
                  onChange={e => update(item.id, { price: e.target.value })}
                />
                {err && <p id={`${priceId}-err`} className="field-error">{err}</p>}


                <label className="check">
                  <input type="checkbox" checked={draft.listed} onChange={e => update(item.id, { listed: e.target.checked })} />
                  מוצג בתפריט ללקוחות
                </label>

                <div className="actions">
                  <button onClick={() => void save(item)} disabled={!dirty || !!err || state.kind === 'saving'}>
                    {state.kind === 'saving' ? 'שומרת…' : 'שמירה'}
                  </button>
                  {dirty && state.kind !== 'saving' && (
                    <button className="secondary" onClick={() => update(item.id, { price: String(item.weekly_price), listed: item.is_listed })}>
                      ביטול השינוי
                    </button>
                  )}
                </div>
                <p className="save-status" role="status">
                  {state.kind === 'saved' && `נשמר במסד · ${money(item.weekly_price)} · ${item.is_listed ? 'מוצג' : 'מוסתר'}`}
                  {state.kind === 'error' && <span className="field-error">לא נשמר: {state.message}</span>}
                </p>

                <section className="stock-box" aria-labelledby={`stock-title-${item.id}`}>
                  <h3 id={`stock-title-${item.id}`}>
                    מלאי
                    {item.available_quantity === 0 && <span className="pill sold">אזל</span>}
                  </h3>
                  {(() => {
                    const sDraft = stockDrafts[item.id] ?? String(item.available_quantity)
                    const sErr = stockError(sDraft)
                    const sDirty = sDraft !== String(item.available_quantity)
                    const sState = stockStates[item.id] ?? { kind: 'idle' }
                    const stockId = `stock-${item.id}`
                    const h = history[item.id]
                    return (
                      <>
                        <label htmlFor={stockId}>מלאי זמין (יחידות)</label>
                        <div className="row">
                          <input
                            id={stockId}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={999}
                            step={1}
                            value={sDraft}
                            aria-invalid={sErr ? true : undefined}
                            aria-describedby={sErr ? `${stockId}-err` : undefined}
                            onChange={e => updateStockDraft(item.id, e.target.value)}
                          />
                          <button onClick={() => void saveStock(item)} disabled={!sDirty || !!sErr || sState.kind === 'saving'}>
                            {sState.kind === 'saving' ? 'מעדכנת…' : 'עדכון מלאי'}
                          </button>
                        </div>
                        {sErr && <p id={`${stockId}-err`} className="field-error">{sErr}</p>}
                        {sDirty && !sErr && (
                          <p className="small">ייכתב ביומן: {signed(Number(sDraft) - item.available_quantity)} יחידות</p>
                        )}
                        <p className="save-status" role="status">
                          {sState.kind === 'saved' &&
                            (sState.delta === 0 ? 'אין שינוי במלאי.' : `נשמר במסד ונרשם ביומן: ${signed(sState.delta)} · מלאי זמין ${item.available_quantity}`)}
                          {sState.kind === 'error' && <span className="field-error">המלאי לא עודכן: {sState.message}</span>}
                        </p>
                        <details onToggle={e => { if ((e.target as HTMLDetailsElement).open && !h) void loadHistory(item.id) }}>
                          <summary>שינויים אחרונים ביומן</summary>
                          {h === 'loading' && <p className="small">טוענת…</p>}
                          {h === 'error' && <p className="field-error">לא הצלחנו לטעון את היומן.</p>}
                          {Array.isArray(h) && h.length === 0 && <p className="small">אין עדיין תנועות.</p>}
                          {Array.isArray(h) && h.length > 0 && (
                            <ul className="history">
                              {h.map((m, i) => (
                                <li key={i}>
                                  <strong dir="ltr">{signed(m.quantity_delta)}</strong> · {m.reason}
                                  <span className="small"> · {when(m.created_at)}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </details>
                      </>
                    )
                  })()}
                </section>
                </div>}
              </article>
            )
          })}
        </div>

        {!loading && !loadError && items.length > 0 && <ReadyBoxes items={items} />}
        {!loading && !loadError && items.length > 0 && <PickupSlots />}

        {!loading && !loadError && items.length > 0 && (
          <p className="small">
            רוצה לוודא שזה באמת במסד? משנים, שומרים ומרעננים את הדף (F5). הנתונים נטענים מחדש מ־Supabase.
          </p>
        )}
      </main>
    </>
  )
}
