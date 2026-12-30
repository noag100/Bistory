import { useCallback, useEffect, useState } from 'react'
import { configError, supabase } from './supabase'
import { CustomerHeader, Footer } from './CustomerHeader'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { startBox } from './boxDraft'
import CatalogImage from './components/CatalogImage'

type Collection = { id: number; name: string; starts_on: string; ends_on: string; closes_at: string }
type Item = { id: number; collection_id: number; name: string; description: string | null; ingredients: string | null; image_path: string | null; price: number; available_quantity: number }
type Box = { id: number; collection_id: number; name: string; description: string | null; image_path: string | null; size: number; box_price: number; items: { collection_item_id: number; quantity: number; name: string }[] | null }
type Pickup = { id: number; collection_id: number; pickup_at: string }

const TZ = 'Asia/Jerusalem'
const money = (n: number) => `${Number(n).toLocaleString('he-IL')} ₪`
const dayDate = (d: Date) =>
  `${d.toLocaleDateString('he-IL', { weekday: 'long', timeZone: TZ })}, ${d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', timeZone: TZ })}`
const hour = (d: Date) => d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: TZ })
const plainDate = (s: string) => {
  const [, m, d] = s.split('-').map(Number)
  return `${d}.${m}`
}

export default function HomeScreen() {
  const [collection, setCollection] = useState<Collection | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [boxes, setBoxes] = useState<Box[]>([])
  const [pickups, setPickups] = useState<Pickup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(configError)

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    const [c, i, b, p] = await Promise.all([
      supabase.rpc('catalog_collections'),
      supabase.rpc('catalog_items'),
      supabase.rpc('catalog_boxes'),
      supabase.rpc('catalog_pickups'),
    ])
    const failed = [c, i, b, p].find(r => r.error)
    if (failed?.error) {
      setError(friendlyErrorText(failed.error, { source: 'home_screen', action: 'load', what: 'את התפריט' }))
      setLoading(false)
      return
    }
    // הקולקציה הפעילה: האחרונה שפורסמה.
    const cols = ((c.data ?? []) as Collection[]).sort((a, z) => z.starts_on.localeCompare(a.starts_on))
    const col = cols[0] ?? null
    setCollection(col)
    setItems(((i.data ?? []) as Item[]).filter(x => x.collection_id === col?.id))
    setBoxes(((b.data ?? []) as Box[]).filter(x => x.collection_id === col?.id))
    setPickups(((p.data ?? []) as Pickup[]).filter(x => x.collection_id === col?.id).sort((a, z) => a.pickup_at.localeCompare(z.pickup_at)))
    setLoading(false)
  }, [])

  useEffect(() => { if (supabase) void load(); else setLoading(false) }, [load])

  const stock = new Map(items.map(i => [i.id, i.available_quantity]))
  const open = !!collection && new Date(collection.closes_at) > new Date()

  return (
    <>
      <CustomerHeader current="#/" />
      <main id="main-content" tabIndex={-1} className="home">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-text">
            <span className="pill">הקולקציה השבועית</span>
            <h1 id="hero-title">לכל מארז יש סיפור.</h1>
            <p>בחרי את הביסים שלך, הוסיפי ברכה וצרי מארז אישי.</p>
            <a className="btn" href="#/build">להרכבת מארז</a>
            {collection && !open && (
              <p className="hero-note">הקולקציה של השבוע הסתיימה. הקולקציה הבאה תעלה בקרוב.</p>
            )}
            {collection && open && pickups.length === 0 && (
              <p className="hero-note">אין כרגע מועדי איסוף פתוחים. מועדים חדשים יפורסמו בקרוב.</p>
            )}
          </div>
          <img src="/hero.jpg" alt="מקרונים בצבעי פסטל" className="hero-img" width={900} height={600} />
        </section>

        <div className="size-grid">
          <article className="card size-card">
            <div className="art" aria-hidden="true"><span>6</span></div>
            <h2>6 ביסים של שמחה</h2>
            <p>מארז אישי בהרכב שלך. המחיר לפי הבחירה.</p>
            <a className="btn" href="#/build" onClick={() => startBox(6)}>לבחירת קינוחים</a>
          </article>
          <article className="card size-card">
            <div className="art" aria-hidden="true"><span>12</span></div>
            <h2>12 רגעים מתוקים</h2>
            <p>אפשר לשלב סוגים או לבחור מאותו קינוח.</p>
            <a className="btn" href="#/build" onClick={() => startBox(12)}>להרכבת מארז 12</a>
          </article>
        </div>

        {loading && <p role="status">טוענת את הקולקציה…</p>}
        {error && (
          <div className="card error" role="alert">
            <p>לא הצלחנו לטעון את הקולקציה. {error}</p>
            {supabase && <button onClick={() => void load()}>לנסות שוב</button>}
          </div>
        )}

        {!loading && !error && !collection && (
          <p className="card">הקולקציה של השבוע תעלה בקרוב.</p>
        )}

        {!loading && !error && collection && (
          <>
            <section aria-labelledby="menu-title" className="block">
              <h2 id="menu-title">הקינוחים של השבוע</h2>
              <p className="sub">{collection.name} · מ־{plainDate(collection.starts_on)} עד {plainDate(collection.ends_on)}</p>
              {items.length === 0 ? <p>הקינוחים של השבוע יעלו בקרוב.</p> : (
                <ul className="menu">
                  {items.map(it => (
                    <li key={it.id} className={`card menu-item${it.available_quantity === 0 ? ' out' : ''}`}>
                      <CatalogImage path={it.image_path} name={it.name} />
                      <div className="menu-head">
                        <h3>{it.name}</h3>
                        <strong className="price">{money(it.price)} <span className="small">ליחידה</span></strong>
                      </div>
                      {it.description && <p>{it.description}</p>}
                      {it.available_quantity === 0 && <span className="pill sold">אזל השבוע</span>}
                      {it.available_quantity > 0 && it.available_quantity <= 5 && <span className="pill">נשארו {it.available_quantity}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {boxes.length > 0 && (
              <section aria-labelledby="boxes-title" className="block">
                <h2 id="boxes-title">מארזים מוכנים</h2>
                <p className="sub">הרכב קבוע שבחרנו בשבילך, במחיר אחד.</p>
                <ul className="menu">
                  {boxes.map(b => {
                    const short = (b.items ?? []).some(x => (stock.get(x.collection_item_id) ?? 0) < x.quantity)
                    return (
                      <li key={b.id} className={`card menu-item${short ? ' out' : ''}`}>
                        <CatalogImage path={b.image_path} name={b.name} />
                        <div className="menu-head">
                          <h3>{b.name} <span className="pill">{b.size} יחידות</span></h3>
                          <strong className="price">{money(b.box_price)}</strong>
                        </div>
                        {b.description && <p>{b.description}</p>}
                        <p className="small">{(b.items ?? []).map(x => `${x.quantity} ${x.name}`).join(' · ')}</p>
                        {short && <span className="pill sold">לא זמין כרגע</span>}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            <section aria-labelledby="pickup-title" className="block">
              <h2 id="pickup-title">מועדי איסוף</h2>
              <p className="sub">איסוף עצמי · הזמנה לפחות 48 שעות מראש · התשלום במזומן, באיסוף</p>
              {!open || pickups.length === 0 ? (
                <p>מועדי האיסוף הקרובים יפורסמו בקרוב.</p>
              ) : (
                <ul className="pickups">
                  {pickups.map(p => {
                    const d = new Date(p.pickup_at)
                    return <li key={p.id}><strong>{dayDate(d)}</strong> · {hour(d)}</li>
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
      <Footer />
    </>
  )
}
