import { useState } from 'react'
import { supabase, type Collection } from './supabase'
import { friendlyError } from './errors'
import { israelDate, israelTime } from './PickupSlots'

const TZ = 'Asia/Jerusalem'
const plainDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return `${d}.${m}.${y}`
}
const closesText = (iso: string) =>
  new Date(iso).toLocaleString('he-IL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
const israelClock = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))
const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

type Form = { name: string; starts: string; ends: string; closeDay: string; closeTime: string; copyFrom: string }

function emptyForm(latest: Collection | undefined): Form {
  const today = israelDate(new Date())
  // ברירת מחדל: מהיום שאחרי סיום הקולקציה האחרונה (או מהיום), לשבוע, וסגירת הזמנות שלושה ימים לפני הסוף ב־20:00
  const starts = latest && latest.ends_on >= today ? addDays(latest.ends_on, 1) : today
  const ends = addDays(starts, 6)
  return { name: '', starts, ends, closeDay: addDays(ends, -3), closeTime: '20:00', copyFrom: latest ? String(latest.id) : '' }
}
const formOf = (c: Collection): Form => ({
  name: c.name, starts: c.starts_on, ends: c.ends_on, closeDay: israelDate(new Date(c.closes_at)), closeTime: israelClock(c.closes_at), copyFrom: '',
})

function formErrors(f: Form, isNew: boolean): Record<string, string | null> {
  const today = israelDate(new Date())
  const n = f.name.trim().length
  return {
    name: n < 2 ? 'צריך שם לקולקציה (לפחות 2 תווים).' : n > 60 ? 'השם ארוך מדי (עד 60 תווים).' : null,
    starts: !f.starts ? 'צריך תאריך התחלה.' : null,
    ends: !f.ends ? 'צריך תאריך סיום.'
      : f.starts && f.ends < f.starts ? 'תאריך הסיום לפני תאריך ההתחלה.'
      : f.starts && f.ends > addDays(f.starts, 13) ? 'קולקציה יכולה להימשך עד שבועיים.'
      : isNew && f.ends < today ? 'תאריך הסיום כבר עבר.' : null,
    close: !f.closeDay || !f.closeTime ? 'צריך יום ושעה לסגירת ההזמנות.'
      : f.ends && f.closeDay > f.ends ? 'סגירת ההזמנות צריכה להיות עד תאריך הסיום.' : null,
  }
}

/** טופס קולקציה: חדשה (עם העתקת קינוחים) או עריכת פרטים */
function CollectionForm({ collections, editing, onDone, onCancel }: {
  collections: Collection[]; editing: Collection | null; onDone: (id: number, text: string) => void; onCancel: () => void
}) {
  const isNew = !editing
  const [f, setF] = useState<Form>(() => (editing ? formOf(editing) : emptyForm(collections[0])))
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const errs = formErrors(f, isNew)
  const invalid = Object.values(errs).some(Boolean)
  const show = (k: string) => (touched ? errs[k] : null)
  const p = isNew ? 'col-new' : `col-${editing!.id}`
  const set = (patch: Partial<Form>) => setF(x => ({ ...x, ...patch }))

  const field = (key: string, id: string, label: string, input: React.ReactNode) => (
    <div>
      <label htmlFor={id}>{label} <span aria-hidden="true">*</span></label>
      {input}
      {show(key) && <p id={`${id}-err`} className="field-error">{show(key)}</p>}
    </div>
  )
  const aria = (key: string, id: string) => ({ 'aria-invalid': show(key) ? true : undefined, 'aria-describedby': show(key) ? `${id}-err` : undefined })

  const submit = async (form: HTMLFormElement) => {
    setTouched(true)
    if (invalid) { window.setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0); return }
    if (!supabase) return
    setSaving(true)
    setError(null)
    const closes = israelTime(f.closeDay, f.closeTime).toISOString()
    const { data, error: err } = isNew
      ? await supabase.rpc('chef_create_collection', {
          p_name: f.name, p_starts_on: f.starts, p_ends_on: f.ends, p_closes_at: closes, p_copy_from: f.copyFrom ? Number(f.copyFrom) : null,
        })
      : await supabase.rpc('chef_update_collection', { p_id: editing!.id, p_name: f.name, p_starts_on: f.starts, p_ends_on: f.ends, p_closes_at: closes })
    setSaving(false)
    const id = Number(Array.isArray(data) ? data[0] : data)
    if (err || !id) { setError(err ? friendlyError(err.message) : 'לא נשמר.'); return }
    const source = collections.find(c => String(c.id) === f.copyFrom)
    onDone(id, isNew
      ? `נפתחה קולקציה: ${f.name.trim()}${source ? `. הקינוחים הועתקו מ"${source.name}", והמלאי שלהם 0.` : '.'} היא עוד לא מפורסמת באתר.`
      : `נשמרו פרטי הקולקציה: ${f.name.trim()}`)
  }

  return (
    <form className="card add-card" noValidate onSubmit={e => { e.preventDefault(); void submit(e.currentTarget) }} aria-labelledby={`${p}-title`}>
      <h2 id={`${p}-title`}>{isNew ? 'קולקציה חדשה' : 'עריכת פרטי הקולקציה'}</h2>
      {field('name', `${p}-name`, 'שם הקולקציה', (
        <input id={`${p}-name`} type="text" value={f.name} placeholder="למשל: קולקציית חנוכה" onChange={e => set({ name: e.target.value })} {...aria('name', `${p}-name`)} />
      ))}
      <div className="two">
        {field('starts', `${p}-starts`, 'מתאריך', (
          <input id={`${p}-starts`} type="date" value={f.starts} onChange={e => set({ starts: e.target.value })} {...aria('starts', `${p}-starts`)} />
        ))}
        {field('ends', `${p}-ends`, 'עד תאריך', (
          <input id={`${p}-ends`} type="date" value={f.ends} min={f.starts} onChange={e => set({ ends: e.target.value })} {...aria('ends', `${p}-ends`)} />
        ))}
      </div>
      <div className="two">
        {field('close', `${p}-closeday`, 'סגירת הזמנות: יום', (
          <input id={`${p}-closeday`} type="date" value={f.closeDay} max={f.ends} onChange={e => set({ closeDay: e.target.value })} {...aria('close', `${p}-closeday`)} />
        ))}
        <div>
          <label htmlFor={`${p}-closetime`}>סגירת הזמנות: שעה <span aria-hidden="true">*</span></label>
          <input id={`${p}-closetime`} type="time" value={f.closeTime} onChange={e => set({ closeTime: e.target.value })} />
        </div>
      </div>
      {isNew && collections.length > 0 && (
        <>
          <label htmlFor={`${p}-copy`}>העתקת קינוחים</label>
          <select id={`${p}-copy`} value={f.copyFrom} onChange={e => set({ copyFrom: e.target.value })} aria-describedby={`${p}-copy-hint`}>
            <option value="">בלי העתקה: קולקציה ריקה</option>
            {collections.map(c => (
              <option key={c.id} value={c.id}>מ"{c.name}" ({plainDate(c.starts_on)}), {c.items} קינוחים</option>
            ))}
          </select>
          <p id={`${p}-copy-hint`} className="small">מועתקים השם, המחיר, מוצג או מוסתר, והטעימה הסודית. המלאי מתחיל מ־0, ומועדי איסוף ומארזים לא מועתקים.</p>
        </>
      )}
      <div className="actions">
        <button type="submit" disabled={saving}>{saving ? 'שומרת…' : isNew ? 'פתיחת הקולקציה' : 'שמירת פרטים'}</button>
        <button type="button" className="secondary" onClick={onCancel} disabled={saving}>ביטול</button>
      </div>
      <p className="save-status" role="status">{error && <span className="field-error">לא נשמר: {error}</span>}</p>
    </form>
  )
}

/** בראש מסך ניהול הקולקציה: בחירת קולקציה, הפרטים שלה, פרסום, וקולקציה חדשה */
export default function CollectionPanel({ collections, current, onSelect, onChanged }: {
  collections: Collection[]; current: Collection | null; onSelect: (id: number) => void; onChanged: (id: number, text: string) => void
}) {
  const [mode, setMode] = useState<'view' | 'new' | 'edit'>(collections.length === 0 ? 'new' : 'view')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const publish = async (c: Collection) => {
    if (!supabase) return
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.rpc('chef_set_collection_published', { p_id: c.id, p_published: !c.is_published })
    setBusy(false)
    if (err) { setError(friendlyError(err.message)); return }
    onChanged(c.id, c.is_published ? `"${c.name}" הוסרה מהאתר.` : `"${c.name}" מפורסמת באתר.`)
  }

  if (mode !== 'view') {
    return (
      <CollectionForm
        collections={collections}
        editing={mode === 'edit' ? current : null}
        onCancel={() => setMode('view')}
        onDone={(id, text) => { setMode('view'); onChanged(id, text) }}
      />
    )
  }

  if (!current) {
    return (
      <div className="card">
        <p>עוד אין קולקציה. פותחים את הראשונה, ואחר כך מוסיפים לה קינוחים, מועדי איסוף ומארזים.</p>
        <button onClick={() => setMode('new')}>+ קולקציה חדשה</button>
      </div>
    )
  }

  const today = israelDate(new Date())
  return (
    <section className="card col-panel" aria-labelledby="col-title">
      {collections.length > 1 && (
        <>
          <label htmlFor="col-pick">קולקציה</label>
          <select id="col-pick" value={current.id} onChange={e => onSelect(Number(e.target.value))}>
            {collections.map(c => (
              <option key={c.id} value={c.id}>{c.name} · {plainDate(c.starts_on)}–{plainDate(c.ends_on)}{c.is_published ? ' · מפורסמת' : ''}</option>
            ))}
          </select>
        </>
      )}
      <h2 id="col-title">
        {current.name}{' '}
        <span className={`pill${current.is_published ? '' : ' sold'}`}>{current.is_published ? 'מפורסמת באתר' : 'לא מפורסמת'}</span>
        {current.ends_on < today && <>{' '}<span className="pill sold">הסתיימה</span></>}
      </h2>
      <p className="small">
        {plainDate(current.starts_on)} עד {plainDate(current.ends_on)} · סגירת הזמנות: {closesText(current.closes_at)} · קינוחים: {current.items} · הזמנות פעילות: {current.active_orders}
      </p>
      {!current.is_published && (
        <p className="small">לקוחות לא רואות את הקולקציה עד שמפרסמים אותה. כדאי קודם להוסיף קינוחים, מלאי ומועדי איסוף.</p>
      )}
      <div className="actions">
        <button onClick={() => void publish(current)} disabled={busy}>
          {busy ? 'שומרת…' : current.is_published ? 'הסרה מהאתר' : 'פרסום באתר'}
        </button>
        <button className="secondary" onClick={() => setMode('edit')} disabled={busy}>עריכת פרטים</button>
        <button className="secondary" onClick={() => setMode('new')} disabled={busy}>+ קולקציה חדשה</button>
      </div>
      <p className="save-status" role="status">{error && <span className="field-error">לא נשמר: {error}</span>}</p>
    </section>
  )
}
