import { useCallback, useEffect, useState } from 'react'
import { configError, supabase, type CollectionItem } from './supabase'

type Draft = { price: string; listed: boolean }
type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'error'; message: string }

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
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(configError)

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setLoadError(null)
    const { data, error } = await supabase.rpc('demo_collection_items')
    if (error) {
      setLoadError(`לא הצלחנו לקרוא את הקינוחים מהמסד: ${error.message}`)
    } else {
      const rows = (data ?? []) as CollectionItem[]
      setItems(rows)
      setDrafts(Object.fromEntries(rows.map(r => [r.id, { price: String(r.weekly_price), listed: r.is_listed }])))
      setSaves({})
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
        <p className="small">כאן משנים מחיר שבועי ומסתירים או מציגים קינוח. עדכון המלאי ייבנה בצעד הבא, כדי שיירשם גם ביומן תנועות המלאי.</p>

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

        <div className="grid">
          {items.map(item => {
            const draft = drafts[item.id]
            if (!draft) return null
            const err = priceError(draft.price)
            const dirty = draft.price !== String(item.weekly_price) || draft.listed !== item.is_listed
            const state = saves[item.id] ?? { kind: 'idle' }
            const priceId = `price-${item.id}`
            return (
              <article key={item.id} className={`card${item.is_listed ? '' : ' hidden-item'}`}>
                <h2>
                  {item.display_name}
                  {item.is_secret && <span className="pill">סודי</span>}
                </h2>
                {item.is_secret && <p className="small">בפועל: {item.dessert_name}. ללקוחות מוצג רק "טעימה סודית".</p>}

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

                <p className="stock">
                  מלאי זמין: <strong>{item.available_quantity}</strong>
                  {item.available_quantity === 0 && <span className="pill sold">אזל</span>}
                </p>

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
              </article>
            )
          })}
        </div>

        {!loading && !loadError && items.length > 0 && (
          <p className="small">
            רוצה לוודא שזה באמת במסד? משנים, שומרים ומרעננים את הדף (F5). הנתונים נטענים מחדש מ־Supabase.
          </p>
        )}
      </main>
    </>
  )
}
