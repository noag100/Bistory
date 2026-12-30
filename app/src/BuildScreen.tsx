import { useCallback, useEffect, useRef, useState } from 'react'
import { configError, supabase } from './supabase'
import { CustomerHeader, Footer } from './CustomerHeader'
import { Steps } from './ComingSoon'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import CatalogImage from './components/CatalogImage'
import { emptyDraft, loadDraft, saveDraft, type BoxDraft } from './boxDraft'

type Collection = { id: number; name: string; starts_on: string; ends_on: string; closes_at: string }
export type Item = { id: number; collection_id: number; name: string; description: string | null; ingredients: string | null; image_path: string | null; price: number; available_quantity: number; is_secret: boolean }
export type Box = { id: number; collection_id: number; name: string; description: string | null; image_path: string | null; size: number; box_price: number; items: { collection_item_id: number; quantity: number; name: string }[] | null }

export const money = (n: number) => `${Number(n).toLocaleString('he-IL')} ₪`
const FILL_MS = 130
const FULL = 'המארז מלא. אפשר להחליף קינוחים, או להמשיך לברכה וסיום הזמנה.'

// תנועה רק כשמותר: לא כש"עצירת אנימציות" ברכיב הנגישות פועלת, ולא כשהמחשב מבקש פחות תנועה
const motionOff = () =>
  document.documentElement.classList.contains('a11y-motion') || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** שם קצר לתא במארז: המילה הראשונה */
const short = (it: Item | undefined) => (!it ? '' : it.is_secret ? '★' : it.name.split(' ')[0])

/** ציור המארז מלמעלה: תא לכל יחידה, והקינוחים נכנסים לפי סדר הבחירה */
export function BoxArt({ size, order, byId, mini = false }: { size: number; order: number[]; byId: Map<number, Item>; mini?: boolean }) {
  return (
    <div className={`bx-art s${size}${mini ? ' mini' : ''}`} aria-hidden="true">
      {Array.from({ length: size }, (_, i) => {
        const id = order[i]
        const it = id != null ? byId.get(id) : undefined
        return (
          <span key={id != null ? `${i}-${id}` : `e${i}`} className={`bx-cell${it ? ' full land' : ''}${it?.is_secret ? ' secret' : ''}`}>
            {!mini && short(it)}
          </span>
        )
      })}
    </div>
  )
}

export default function BuildScreen() {
  const [collection, setCollection] = useState<Collection | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [boxes, setBoxes] = useState<Box[]>([])
  // כמה מועדי איסוף פתוחים. null: עוד לא ידוע, או שהטעינה נכשלה, ואז לא מציגים הודעה
  const [slotCount, setSlotCount] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(configError)
  const [draft, setDraft] = useState<BoxDraft>(loadDraft)
  const [open, setOpen] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [filling, setFilling] = useState(false)
  const timers = useRef<number[]>([])

  const stopFill = () => { timers.current.forEach(t => window.clearTimeout(t)); timers.current = []; setFilling(false) }
  useEffect(() => stopFill, [])

  // בלי מעבר אוטומטי (30.12.2026): גם כשהמארז מלא נשארים במסך, כדי שאפשר יהיה להחליף קינוח. עוברים רק בלחיצה על הכפתור.
  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    const [c, i, b, p] = await Promise.all([supabase.rpc('catalog_collections'), supabase.rpc('catalog_items'), supabase.rpc('catalog_boxes'), supabase.rpc('catalog_pickups')])
    const failed = [c, i, b].find(r => r.error)
    if (failed?.error) { setError(friendlyErrorText(failed.error, { source: 'build_screen', action: 'load', what: 'את התפריט' })); setLoading(false); return }
    // הקולקציה הפעילה: האחרונה שפורסמה, כמו בדף הבית
    const col = ((c.data ?? []) as Collection[]).sort((a, z) => z.starts_on.localeCompare(a.starts_on))[0] ?? null
    const its = ((i.data ?? []) as Item[]).filter(x => x.collection_id === col?.id)
    setCollection(col)
    setItems(its)
    setBoxes(((b.data ?? []) as Box[]).filter(x => x.collection_id === col?.id))
    if (p.error) friendlyErrorText(p.error, { source: 'build_screen', action: 'load', context: { op: 'pickups' } }) // רק ליומן השגיאות: ההרכבה עובדת גם בלי זה
    setSlotCount(p.error ? null : ((p.data ?? []) as { collection_id: number }[]).filter(x => x.collection_id === col?.id).length)
    // מארז שנשמר מקולקציה אחרת, או עם יותר מהמלאי: מתאימים אותו למה שיש עכשיו
    setDraft(d => {
      if (!col) return d
      if (d.collectionId !== col.id) return { ...emptyDraft(d.size), collectionId: col.id }
      const stock = new Map(its.map(x => [x.id, x]))
      const used = new Map<number, number>()
      const order = d.order.filter(id => {
        const it = stock.get(id)
        const n = (used.get(id) ?? 0) + 1
        if (!it || n > it.available_quantity || (it.is_secret && n > 1)) return false
        used.set(id, n)
        return true
      }).slice(0, d.size)
      return order.length === d.order.length ? d : { ...d, order, readyBoxId: null }
    })
    setLoading(false)
  }, [])
  useEffect(() => { if (supabase) void load(); else setLoading(false) }, [load])
  useEffect(() => { saveDraft(draft) }, [draft])

  const byId = new Map(items.map(i => [i.id, i]))
  const count = (id: number) => draft.order.filter(x => x === id).length
  const total = draft.order.length
  const left = draft.size - total
  const readyBox = draft.readyBoxId ? boxes.find(b => b.id === draft.readyBoxId) ?? null : null
  const price = readyBox ? Number(readyBox.box_price) : draft.order.reduce((s, id) => s + Number(byId.get(id)?.price ?? 0), 0)
  const regular = items.filter(i => !i.is_secret)
  const secret = items.find(i => i.is_secret) ?? null

  const canAdd = (it: Item) => !filling && left > 0 && count(it.id) < it.available_quantity && !(it.is_secret && count(it.id) >= 1)

  const change = (order: number[], text: string) => {
    if (readyBox) text = `${text} המארז שונה מ"${readyBox.name}", ולכן המחיר מחושב עכשיו לפי הקינוחים.`
    setDraft(d => ({ ...d, order, readyBoxId: null }))
    setNote(text)
  }
  const add = (it: Item) => {
    if (!canAdd(it)) return
    change([...draft.order, it.id], `נוסף: ${it.name}.${draft.order.length + 1 === draft.size ? ` ${FULL}` : ''}`)
  }
  const remove = (it: Item) => {
    const i = draft.order.lastIndexOf(it.id)
    if (i < 0 || filling) return
    change(draft.order.filter((_, k) => k !== i), `הוסר: ${it.name}.`)
  }

  const pickSize = (size: 6 | 12) => {
    if (size === draft.size || filling) return
    const extra = Math.max(0, total - size)
    setDraft(d => ({ ...d, size, order: d.order.slice(0, size), readyBoxId: null }))
    setNote(extra > 0 ? `עברת למארז של ${size}. הורדנו את ${extra} הקינוחים האחרונים.` : `מארז של ${size} יחידות.`)
  }

  const boxAvailable = (b: Box) => (b.items ?? []).every(x => (byId.get(x.collection_item_id)?.available_quantity ?? 0) >= x.quantity)

  // מארז מוכן: הקינוחים נוחתים בתאים אחד אחרי השני
  const pickBox = (b: Box) => {
    if (!boxAvailable(b)) return
    stopFill()
    const seq = (b.items ?? []).flatMap(x => Array<number>(x.quantity).fill(x.collection_item_id))
    const size = b.size === 12 ? 12 : 6
    setNote(`נבחר המארז "${b.name}": ${b.size} יחידות, ${money(b.box_price)}.`)
    if (motionOff()) { setDraft(d => ({ ...d, size, order: seq, readyBoxId: b.id })); return }
    setDraft(d => ({ ...d, size, order: [], readyBoxId: b.id }))
    setFilling(true)
    seq.forEach((id, k) => {
      timers.current.push(window.setTimeout(() => {
        setDraft(d => ({ ...d, order: [...d.order, id] }))
        if (k === seq.length - 1) setFilling(false)
      }, FILL_MS * (k + 1)))
    })
  }

  const clearBox = () => { stopFill(); setDraft(d => ({ ...d, order: [], readyBoxId: null })); setNote('המארז רוקן.') }

  const status = left === 0 ? 'המארז מלא' : `נבחרו ${total} מתוך ${draft.size}`
  const ready = left === 0 && !filling
  const next = (
    <button type="button" className="bx-next" disabled={!ready} onClick={() => { window.location.hash = '#/checkout' }}>
      לברכה וסיום הזמנה
    </button>
  )

  const card = (it: Item) => {
    const n = count(it.id)
    const out = it.available_quantity === 0
    const detailsId = `bx-d-${it.id}`
    return (
      <li key={it.id} className={`card bx-item${out ? ' out' : ''}${n ? ' chosen' : ''}${it.is_secret ? ' bx-secret' : ''}`}>
        {it.is_secret && <span className="bx-seal" aria-hidden="true">★★★</span>}
        <CatalogImage path={it.image_path} name={it.name} />
        <div className="menu-head">
          <h3>{it.name}</h3>
          <strong className="price">{money(it.price)} <span className="small">ליחידה</span></strong>
        </div>
        {it.description && open !== it.id && <p className="bx-line">{it.description}</p>}
        <p className="small bx-stock">
          {out ? <span className="pill sold">אזל מהמלאי</span>
            : it.is_secret ? 'יחידה אחת לכל היותר. מה מסתתר בה? תגלי כשתטעמי.'
            : it.available_quantity <= 5 ? <span className="pill">נשארו {it.available_quantity}</span> : null}
        </p>
        <div className="bx-row">
          {!it.is_secret && it.description && (
            <button type="button" className="link-btn" aria-expanded={open === it.id} aria-controls={detailsId}
              onClick={() => setOpen(open === it.id ? null : it.id)}>
              {open === it.id ? 'פחות פרטים' : 'פרטים'}
            </button>
          )}
          <div className="stepper" role="group" aria-label={`כמות ${it.name}`}>
            <button type="button" className="secondary" onClick={() => remove(it)} disabled={n === 0 || filling} aria-label={`פחות ${it.name}`}>−</button>
            <output>{n}</output>
            <button type="button" className="secondary" onClick={() => add(it)} disabled={!canAdd(it)} aria-label={`עוד ${it.name}`}>+</button>
          </div>
        </div>
        {open === it.id && (
          <div id={detailsId} className="bx-details">
            {it.description && <p>{it.description}</p>}
          </div>
        )}
      </li>
    )
  }

  return (
    <>
      <CustomerHeader current="#/build" />
      <main id="main-content" tabIndex={-1} className="build">
        <Steps hash="#/build" />
        <h1>הביסים שלך</h1>

        {loading && <p role="status">טוענת את הקולקציה…</p>}
        {error && (
          <div className="card error" role="alert">
            <p>לא הצלחנו לטעון את הקולקציה. {error}</p>
            {supabase && <button onClick={() => void load()}>לנסות שוב</button>}
          </div>
        )}
        {!loading && !error && (!collection || items.length === 0) && (
          <div className="card">
            <p>הקולקציה של השבוע תעלה בקרוב. אז אפשר יהיה להרכיב כאן מארז.</p>
            <a className="btn" href="#/">לדף הבית</a>
          </div>
        )}

        {!loading && !error && collection && items.length > 0 && (
          <div className="bx-layout">
            <div className="bx-main">
              <p className="sub">{collection.name}</p>
              {slotCount === 0 && (
                <p className="notice" role="status">
                  <strong>אין כרגע מועדי איסוף פתוחים,</strong> ולכן אי אפשר לשלוח הזמנה. אפשר להתרשם מהקינוחים, ולחזור כשייפתח מועד חדש.
                </p>
              )}

              {boxes.length > 0 && (
                <section aria-labelledby="bx-ready" className="bx-block">
                  <h2 id="bx-ready">רוצה שנבחר בשבילך?</h2>
                  <p className="small">מארז מוכן בהרכב קבוע ובמחיר אחד. אפשר לשנות אותו אחרי שבוחרים, ואז המחיר מחושב לפי הקינוחים.</p>
                  <ul className="bx-ready">
                    {boxes.map(b => {
                      const ok = boxAvailable(b)
                      const on = draft.readyBoxId === b.id
                      return (
                        <li key={b.id} className={`card bx-rb${on ? ' on' : ''}${ok ? '' : ' out'}`}>
                          <CatalogImage path={b.image_path} name={b.name} />
                          <div className="menu-head">
                            <h3>{b.name} <span className="pill">{b.size} יחידות</span></h3>
                            <strong className="price">{money(b.box_price)}</strong>
                          </div>
                          {b.description && <p className="bx-line">{b.description}</p>}
                          <p className="small">{(b.items ?? []).map(x => `${x.quantity} ${x.name}`).join(' · ')}</p>
                          {ok
                            ? <button type="button" className={on ? '' : 'secondary'} onClick={() => pickBox(b)} aria-pressed={on} disabled={filling}>
                                {on ? 'נבחר' : 'בחירת המארז'}
                              </button>
                            : <span className="pill sold">לא זמין כרגע</span>}
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}

              <section aria-labelledby="bx-ch1" className="bx-block">
                <h2 id="bx-ch1"><span className="bx-ch">פרק א׳</span> בוחרות גודל</h2>
                <div className="bx-sizes" role="radiogroup" aria-label="גודל המארז">
                  {([6, 12] as const).map(s => (
                    <button key={s} type="button" role="radio" aria-checked={draft.size === s}
                      className={`bx-size${draft.size === s ? ' on' : ''}`} onClick={() => pickSize(s)} disabled={filling}>
                      <strong>{s}</strong> יחידות
                    </button>
                  ))}
                </div>
              </section>

              <section aria-labelledby="bx-ch2" className="bx-block">
                <h2 id="bx-ch2"><span className="bx-ch">פרק ב׳</span> ממלאות את המארז</h2>
                <p className="small">אפשר לשלב סוגים, או לבחור כמה מאותו קינוח.</p>
                <ul className="menu bx-list">{regular.map(card)}</ul>
              </section>

              {secret && (
                <section aria-labelledby="bx-ch3" className="bx-block">
                  <h2 id="bx-ch3"><span className="bx-ch">פרק ג׳</span> טעימה סודית</h2>
                  <p className="small">לא חובה. היא תופסת מקום אחד במארז.</p>
                  <ul className="menu bx-list">{card(secret)}</ul>
                </section>
              )}
            </div>

            {/* במחשב: בצד, צמוד בגלילה. בטלפון: צמוד לתחתית, עם מארז קטן, "נבחרו X מתוך Y" והכפתור */}
            <aside className="bx-aside" aria-label="המארז שלך">
              <div className="card bx-panel">
                <h2 className="bx-panel-title">המארז שלך</h2>
                <BoxArt size={draft.size} order={draft.order} byId={byId} />
                <BoxArt size={draft.size} order={draft.order} byId={byId} mini />
                <p className="bx-status" role="status" aria-live="polite">
                  <strong>{status}</strong>
                  <span aria-hidden="true"> · </span>
                  {readyBox ? `${readyBox.name} · ` : ''}{money(price)}
                </p>
                {ready && <p className="small">אפשר עוד להחליף קינוחים, או להמשיך.</p>}
                {left > 0 && !filling && <p className="small">{left === 1 ? 'נשאר מקום אחד.' : `נשארו ${left} מקומות.`}</p>}
                {next}
                {total > 0 && <button type="button" className="link-btn" onClick={clearBox} disabled={filling}>לרוקן את המארז</button>}
                <p className="sr-only" aria-live="polite">{note}</p>
              </div>
            </aside>

          </div>
        )}
      </main>
      <Footer />
    </>
  )
}
