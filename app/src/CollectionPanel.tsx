import { useState } from 'react'
import { supabase, type Collection } from './supabase'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { logEvent } from './lib/log-event'
import { israelDate } from './PickupSlots'

const plainDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return `${d}.${m}.${y}`
}
const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

type Form = { name: string; starts: string; ends: string; copyFrom: string }

function emptyForm(latest: Collection | undefined): Form {
  const today = israelDate(new Date())
  // ברירת מחדל: מהיום שאחרי סיום הקולקציה האחרונה (או מהיום), לשבוע, עם העתקת הקינוחים של הקולקציה האחרונה
  const starts = latest && latest.ends_on >= today ? addDays(latest.ends_on, 1) : today
  return { name: '', starts, ends: addDays(starts, 6), copyFrom: latest ? String(latest.id) : '' }
}
const formOf = (c: Collection): Form => ({
  name: c.name, starts: c.starts_on, ends: c.ends_on, copyFrom: '',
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
    const { data, error: err } = isNew
      ? await supabase.rpc('chef_create_collection', {
          p_name: f.name, p_starts_on: f.starts, p_ends_on: f.ends, p_copy_from: f.copyFrom ? Number(f.copyFrom) : null,
        })
      : await supabase.rpc('chef_update_collection', { p_id: editing!.id, p_name: f.name, p_starts_on: f.starts, p_ends_on: f.ends })
    setSaving(false)
    const id = Number(Array.isArray(data) ? data[0] : data)
    if (err || !id) { setError(err ? friendlyErrorText(err, { source: 'collection_panel', action: 'other', context: { op: isNew ? 'create' : 'update' } }) : 'לא נשמר.'); return }
    void logEvent(isNew ? 'record_created' : 'record_updated', {
      table: 'collections', record_id: id,
      what: isNew ? `קולקציה חדשה: ${f.name.trim()}` : `פרטי הקולקציה נשמרו: ${f.name.trim()}`,
      ...(isNew ? {} : { fields: ['name', 'starts_on', 'ends_on'] }),
    })
    const source = collections.find(c => String(c.id) === f.copyFrom)
    onDone(id, isNew
      ? `נפתחה קולקציה: ${f.name.trim()}${source ? `. הקינוחים הועתקו מ"${source.name}", והמלאי שלהם 0.` : '.'} היא עוד לא מפורסמת באתר.`
      : `נשמרו פרטי הקולקציה: ${f.name.trim()}`)
  }

  return (
    <form className="card add-card" noValidate onSubmit={e => { e.preventDefault(); void submit(e.currentTarget) }} aria-labelledby={`${p}-title`}>
      <h2 id={`${p}-title`}>{isNew ? 'קולקציה חדשה' : 'עריכת פרטי הקולקציה'}</h2>
      {field('name', `${p}-name`, 'שם הקולקציה', (
        <input id={`${p}-name`} type="text" value={f.name} placeholder="למשל: שבוע 27.12" onChange={e => set({ name: e.target.value })} {...aria('name', `${p}-name`)} />
      ))}
      <div className="two">
        {field('starts', `${p}-starts`, 'מתאריך', (
          <input id={`${p}-starts`} type="date" value={f.starts} onChange={e => set({ starts: e.target.value })} {...aria('starts', `${p}-starts`)} />
        ))}
        {field('ends', `${p}-ends`, 'עד תאריך', (
          <input id={`${p}-ends`} type="date" value={f.ends} min={f.starts} onChange={e => set({ ends: e.target.value })} {...aria('ends', `${p}-ends`)} />
        ))}
      </div>
      <p className="small">לקוחות מזמינות עד 48 שעות לפני מועד האיסוף. אין מועד סגירה נפרד.</p>
      {isNew && collections.length > 0 && (
        <>
          <label htmlFor={`${p}-copy`}>העתקת קינוחים</label>
          <select className="u-select" id={`${p}-copy`} value={f.copyFrom} onChange={e => set({ copyFrom: e.target.value })} aria-describedby={`${p}-copy-hint`}>
            <option value="">בלי העתקה: קולקציה ריקה</option>
            {collections.map(c => (
              <option key={c.id} value={c.id}>מ"{c.name}" ({plainDate(c.starts_on)}), {c.items} קינוחים</option>
            ))}
          </select>
          <p id={`${p}-copy-hint`} className="small">התפריט עובר לשבוע החדש: השם, המחיר, מוצג או מוסתר, והטעימה הסודית. המלאי מתחיל מ־0, ומועדי איסוף ומארזים לא מועתקים.</p>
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
    if (err) { setError(friendlyErrorText(err, { source: 'collection_panel', action: 'other', context: { op: 'publish' } })); return }
    void logEvent('record_updated', { table: 'collections', record_id: c.id, fields: ['is_published'], what: c.is_published ? `הקולקציה "${c.name}" הוסרה מהאתר` : `הקולקציה "${c.name}" פורסמה באתר` })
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
        <nav className="col-pick" aria-label="בחירת קולקציה">
          <ul>
            {collections.map(c => (
              <li key={c.id}>
                <button
                  type="button"
                  className={`col-choice${c.id === current.id ? ' current' : ''}`}
                  aria-current={c.id === current.id ? 'true' : undefined}
                  onClick={() => onSelect(c.id)}
                >
                  <span className="col-choice-name">{c.name}</span>
                  <span className="col-choice-meta">
                    <span>{plainDate(c.starts_on)} עד {plainDate(c.ends_on)}</span>
                    {c.is_published ? <span className="pill">מפורסמת</span> : c.ends_on < today ? <span className="pill sold">הסתיימה</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <h2 id="col-title" className="col-title">
        <span className="col-title-name">{current.name}</span>
        <span className={`pill${current.is_published ? '' : ' sold'}`}>{current.is_published ? 'מפורסמת באתר' : 'לא מפורסמת'}</span>
        {current.ends_on < today && <span className="pill sold">הסתיימה</span>}
      </h2>
      <p className="small">
        {plainDate(current.starts_on)} עד {plainDate(current.ends_on)} · קינוחים: {current.items} · הזמנות פעילות: {current.active_orders}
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
